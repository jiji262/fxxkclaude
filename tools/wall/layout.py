"""求解撞色墙的第二步：读 .cache/measure.json，给每档宽度排版，写进 .cache/layout.json。约 10 秒。

整面墙从上到下切成若干带。一带要么是一行，要么是一块跨两行的大块，旁边摞两行小块。
先求出每种带的最小代价，再用动态规划选出总代价最小的切法。
"""
import json
from collections.abc import Iterator
from dataclasses import astuple
from itertools import chain
from multiprocessing import Pool
from typing import NamedTuple

import numpy as np

from costs import BlockCosts
from metrics import CACHE, LAYOUT_FILE, LEAD, Cell, Measurements, load_breakpoints
from rows import Placed, RowFiller, Span, Stack

WORKERS = 5

MIN_BIG_SHARE = 0.25  # 跨两行的大块至少、至多占几成宽
MAX_BIG_SHARE = 0.72
MAX_BIG_COST = 3  # 大块自己已经很难看，就不必再试旁边怎么摞
MAX_BESIDE_BIG = 8  # 大块在右边时，左边最多几块
BIG_BONUS = 0.05  # 代价相同时偏向有大块的带，版面更有起伏


class RowBand(NamedTuple):
    span: Span
    height: int  # 行高档位


class BigBand(NamedTuple):
    span: Span
    height: int  # 大块的高度档位
    columns: int  # 大块占几列
    on_left: bool
    stack: Stack

    @property
    def big(self) -> int:
        return self.span.first if self.on_left else self.span.last

    @property
    def small(self) -> Span:
        first, last = self.span
        return Span(first + 1, last) if self.on_left else Span(first, last - 1)


Band = RowBand | BigBand


class WallSolver:
    def __init__(self, screen: dict, measured: Measurements) -> None:
        self.costs = BlockCosts(screen, measured)
        self.rows = RowFiller(self.costs, measured.topic_starts)
        self.break_before: list[int] = screen["breakBefore"]
        self.columns = self.costs.columns

    def solve(self) -> tuple[float, list[Band]]:
        """返回总代价和从上到下的各带。"""
        count = self.costs.count
        best = [np.inf] * (count + 1)
        best[0] = 0
        chosen: list[Band | None] = [None] * (count + 1)
        for first in range(count):
            if not np.isfinite(best[first]):
                continue
            for cost, band in chain(self.row_bands(first), self.big_bands(first)):
                end = band.span.last + 1
                if not self.crosses_break(band.span) and best[first] + cost < best[end]:
                    best[end] = best[first] + cost
                    chosen[end] = band
        return best[count], self.trace_bands(chosen)

    @staticmethod
    def trace_bands(chosen: list[Band | None]) -> list[Band]:
        bands = []
        end = len(chosen) - 1
        while end:
            band = chosen[end]
            bands.append(band)
            end = band.span.first
        return bands[::-1]

    def crosses_break(self, span: Span) -> bool:
        return any(span.first < item <= span.last for item in self.break_before)

    def row_bands(self, first: int) -> Iterator[tuple[float, RowBand]]:
        for last, costs in self.rows.fill(first).items():
            height = int(np.argmin(costs[self.columns]))
            yield costs[self.columns, height], RowBand(Span(first, last), height)

    def big_bands(self, first: int) -> Iterator[tuple[float, BigBand]]:
        """引语不参与，它总在普通的一行里。"""
        if first == LEAD:
            return
        widths = range(int(self.columns * MIN_BIG_SHARE), int(self.columns * MAX_BIG_SHARE))
        for find in (self.big_on_left, self.big_on_right):
            for columns in widths:
                for height in range(len(self.costs.heights)):
                    yield from find(first, columns, height)

    def big_on_left(self, big: int, columns: int, height: int) -> Iterator[tuple[float, BigBand]]:
        own_cost = self.costs.cost[big, columns, height]
        if not self.costs.is_big(big) or own_cost > MAX_BIG_COST or big + 1 >= self.costs.count:
            return
        rest = self.columns - columns - self.rows.spine_columns(big)
        for last, stack in self.rows.stack(big + 1, rest, height).items():
            band = BigBand(Span(big, last), height, columns=columns, on_left=True, stack=stack)
            yield own_cost + stack.cost - BIG_BONUS, band

    def big_on_right(self, first: int, columns: int, height: int) -> Iterator[tuple[float, BigBand]]:
        stacks: dict[int, dict[int, Stack]] = {}
        # 左边摞两行，至少要两块
        for big in range(first + 2, min(first + MAX_BESIDE_BIG + 1, self.costs.count)):
            own_cost = self.costs.cost[big, columns, height]
            if not self.costs.is_big(big) or own_cost >= MAX_BIG_COST:
                continue
            rest = self.columns - columns - self.rows.spine_columns(big)
            if rest not in stacks:
                stacks[rest] = self.rows.stack(first, rest, height)
            stack = stacks[rest].get(big - 1)
            if stack:
                band = BigBand(Span(first, big), height, columns=columns, on_left=False, stack=stack)
                yield own_cost + stack.cost - BIG_BONUS, band

    def place(self, bands: list[Band]) -> list[Cell]:
        """把各带落到网格上，按句子顺序排好；书脊在它那一句前面。"""
        cells = []
        row = 1
        for band in bands:
            if isinstance(band, RowBand):
                cells += self.place_row(self.rows.trace(band.span, self.columns, band.height), row, height=band.height)
                row += 1
            else:
                cells += self.place_big(band, row)
                row += 2
        return sorted(cells, key=lambda cell: (cell.id, cell.kind == "item"))

    def place_row(self, blocks: list[Placed], row: int, *, height: int, offset: int = 0) -> list[Cell]:
        shared = {"row": row, "row_span": 1, "height": int(self.costs.heights[height])}
        return [
            Cell(b.kind, b.id, column=offset + b.start + 1, column_span=b.columns, variant=b.variant, **shared)
            for b in blocks
        ]

    def place_big(self, band: BigBand, row: int) -> list[Cell]:
        spine = self.rows.spine_columns(band.big)
        rest = self.columns - band.columns - spine
        big_offset, small_offset = (0, band.columns + spine) if band.on_left else (rest, 0)
        shared = {"row": row, "row_span": 2, "height": int(self.costs.heights[band.height])}
        variant = int(self.costs.variant[band.big, band.columns, band.height])
        column = big_offset + spine + 1
        cells = [Cell("item", band.big, column=column, column_span=band.columns, variant=variant, **shared)]
        if spine:
            cells.append(Cell("spine", band.big, column=big_offset + 1, column_span=spine, variant=0, **shared))
        first, last = band.small
        _, upper_last, upper, lower = band.stack
        upper_row = self.rows.trace(Span(first, upper_last), rest, upper)
        lower_row = self.rows.trace(Span(upper_last + 1, last), rest, lower)
        cells += self.place_row(upper_row, row, height=upper, offset=small_offset)
        cells += self.place_row(lower_row, row + 1, height=lower, offset=small_offset)
        return cells


def solve_screen(screen: dict) -> tuple[str, list[Cell], str]:
    solver = WallSolver(screen, Measurements())
    cost, bands = solver.solve()
    cells = solver.place(bands)
    used = wasted = 0.0
    for cell in cells:
        if cell.kind == "item" and cell.id != LEAD:
            natural_height, _ = solver.costs.natural_sizes(cell.id, cell.column_span)[cell.variant]
            used += cell.height * cell.column_span
            wasted += (cell.height - natural_height) * cell.column_span
    return screen["name"], cells, f"{screen['name']}: 代价 {cost:.2f}，{len(bands)} 带，块内留白 {wasted / used:.1%}"


def main() -> None:
    breakpoints = load_breakpoints()
    layouts = {}
    with Pool(min(WORKERS, len(breakpoints))) as pool:
        for name, cells, summary in pool.imap(solve_screen, breakpoints):
            layouts[name] = [astuple(cell) for cell in cells]
            print(summary)
    CACHE.mkdir(exist_ok=True)
    LAYOUT_FILE.write_text(json.dumps(layouts), "utf-8")


if __name__ == "__main__":
    main()
