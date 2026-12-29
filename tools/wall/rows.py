"""把连续几块铺满一行，或者摞成两行。宽度按列、高度按档离散后，用背包式的动态规划求最优。"""
from typing import NamedTuple

import numpy as np

from costs import MIN_ROW_HEIGHT, ROW_HEIGHT_STEP, BlockCosts

MAX_BLOCKS_PER_ROW = 8


class Span(NamedTuple):
    """连续几块，首尾都算在内。"""

    first: int
    last: int


class Stack(NamedTuple):
    """摞起来的两行。upper、lower 是两行行高的档位。"""

    cost: float
    upper_last: int  # 上面一行放到第几块
    upper: int
    lower: int


class Placed(NamedTuple):
    """一行里的一块。start 是左边已占的列数。"""

    kind: str
    id: int
    start: int
    columns: int
    variant: int


class RowFiller:
    def __init__(self, costs: BlockCosts, topic_starts: dict[int, int]) -> None:
        self.costs = costs
        self.topic_starts = topic_starts
        self.filled: dict[int, dict[int, np.ndarray]] = {}

    def spine_columns(self, i: int) -> int:
        """第 i 块前面的书脊占几列；不是主题的第一句就没有书脊。"""
        return self.costs.screen["spineColumns"] if i in self.topic_starts else 0

    def fill(self, first: int) -> dict[int, np.ndarray]:
        """从 first 起放进一行：{最后一块: 代价[占用列数, 行高档位]}。"""
        if first in self.filled:
            return self.filled[first]
        total = self.costs.columns
        current = np.full((total + 1, len(self.costs.heights)), np.inf)
        current[0] = 0
        result = self.filled[first] = {}
        for i in range(first, min(first + MAX_BLOCKS_PER_ROW, self.costs.count)):
            current = self.append_block(current, i)
            result[i] = current
            if not np.isfinite(current).any():
                break
        return result

    def append_block(self, current: np.ndarray, i: int) -> np.ndarray:
        """在已经铺好的一行右边再接上第 i 块，试遍所有宽度。"""
        total = self.costs.columns
        spine = self.spine_columns(i)
        extended = np.full_like(current, np.inf)
        for columns in range(1, total + 1 - spine):
            cost = self.costs.cost[i, columns]
            if not np.isfinite(cost).any():
                continue
            taken = columns + spine
            extended[taken:] = np.minimum(extended[taken:], current[: total + 1 - taken] + cost)
        return extended

    def trace(self, span: Span, columns: int, height: int) -> list[Placed]:
        """倒推出占满 columns 列、行高为第 height 档时，每块各在哪里。"""
        filled = self.fill(span.first)
        empty_row = np.where(np.arange(self.costs.columns + 1) == 0, 0, np.inf)
        placed = []
        end = columns
        for i in range(span.last, span.first - 1, -1):
            spine = self.spine_columns(i)
            before = filled[i - 1][:, height] if i > span.first else empty_row
            cost = self.costs.cost[i, :, height]
            widths = range(1, end - spine + 1)
            totals = [before[end - spine - width] + cost[width] for width in widths]
            width = widths[int(np.argmin(totals))]
            end -= width + spine
            if spine:
                placed.append(Placed("spine", i, start=end, columns=spine, variant=0))
            variant = int(self.costs.variant[i, width, height])
            placed.append(Placed("item", i, start=end + spine, columns=width, variant=variant))
        return placed

    def split_height(self, height: int) -> tuple[list[int], list[int]]:
        """把一个高度拆成上下两行，返回所有拆法里上、下两行各自的档位。"""
        heights = self.costs.heights
        total = heights[height]
        uppers = [k for k in range(len(heights)) if total - heights[k] >= MIN_ROW_HEIGHT]
        lowers = [int((total - heights[k] - MIN_ROW_HEIGHT) // ROW_HEIGHT_STEP) for k in uppers]
        return uppers, lowers

    def stack(self, first: int, columns: int, height: int) -> dict[int, Stack]:
        """在 columns 列宽、总高为第 height 档的地方摞两行：{最后一块: 最省的摞法}。"""
        uppers, lowers = self.split_height(height)
        best: dict[int, Stack] = {}
        if not uppers:
            return best
        for upper_last, upper_costs in self.fill(first).items():
            upper = upper_costs[columns, uppers]
            if not np.isfinite(upper).any() or upper_last + 1 >= self.costs.count:
                continue
            for last, lower_costs in self.fill(upper_last + 1).items():
                cost = upper + lower_costs[columns, lowers]
                k = int(np.argmin(cost))
                if cost[k] < (best[last].cost if last in best else np.inf):
                    best[last] = Stack(cost[k], upper_last, uppers[k], lowers[k])
        return best
