"""求解撞色墙的第三步：给每块选一种撞色，和版面一起写回 src/styles/wall/layouts.json。约 10 秒。

每块有三种撞色可选。要让相邻的底色拉得开，前后两句尽量正反交替，第三色少用。用模拟退火求解。
"""
import math
import random
from typing import NamedTuple

import numpy as np

from export import write_layouts
from metrics import LEAD, Cell, Measurements, load_breakpoints, load_layouts

SEED = 3  # 固定下来，同样的版面总得到同样的配色
ROUNDS = 36
STEPS = 24000
START_TEMPERATURE = 15.0
COOLING = 0.99976

DARK, BRIGHT, SPARE = range(3)  # 顺序同 palette.mjs 的 TONES
TONE_COUNT = 3
BIGGEST_TIER = 5

CLEAR_DISTANCE = 0.2  # OKLab 里隔这么远就算分得开
CONTACT_UNIT = 22  # 接触边每这么长算一份代价，px
EDGE_TOLERANCE = 0.1  # 左右两块的边对得这么齐就算贴着，px
MIN_CONTACT = 1  # 上下两块至少重叠这么长才算接触，px
SAME_TONE_COST = 0.35  # 同主题的前后两句用了同一种撞色
SPARE_COST = 0.7
BIG_SPARE_COST = 5  # 最大的块用第三色太抢眼
FIRST_ITEM_COST = 2  # 第一句固定用深底，开头最有力
TITLE_WEIGHT = 4  # 首行贴着标题，颜色也要拉开
REPORT_ABOVE = 0.8  # 接触代价超过这个数就列出来，供人工看


class Rect(NamedTuple):
    """左右单位是列，上下单位是 px。"""

    left: int
    top: int
    right: int
    bottom: int


def oklab(color: str) -> np.ndarray:
    channels = [int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    r, g, b = (c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels)
    # 三种视锥细胞的响应
    long = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    medium = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    short = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return np.array([
        0.2104542553 * long + 0.793617785 * medium - 0.0040720468 * short,
        1.9779984951 * long - 2.428592205 * medium + 0.4505937099 * short,
        0.0259040371 * long + 0.7827717662 * medium - 0.808675766 * short,
    ])


def similarity(a: np.ndarray, b: np.ndarray) -> float:
    """1 是同色，0 是分得开。"""
    return max(0, 1 - np.linalg.norm(a - b) / CLEAR_DISTANCE)


def block_rects(cells: list[Cell]) -> dict[int, Rect]:
    row_heights = {cell.row: cell.height for cell in cells if cell.row_span == 1}
    tops = {1: 0}
    for row in range(1, max(row_heights) + 1):
        tops[row + 1] = tops[row] + row_heights.get(row, 0)
    return {
        cell.id: Rect(cell.column, tops[cell.row], cell.column + cell.column_span, tops[cell.row + cell.row_span])
        for cell in cells
        if cell.kind == "item"
    }


def contact_length(a: Rect, b: Rect, column_width: float) -> float:
    """两块共用的边有多长，px；不挨着为 0。"""
    overlap_x = (min(a.right, b.right) - max(a.left, b.left)) * column_width
    overlap_y = min(a.bottom, b.bottom) - max(a.top, b.top)
    if abs(overlap_x) < EDGE_TOLERANCE and overlap_y > 0:
        return overlap_y
    if overlap_y == 0 and overlap_x > MIN_CONTACT:
        return overlap_x
    return 0


class ColorSolver:
    def __init__(self, cells: list[Cell], column_width: float, measured: Measurements) -> None:
        self.items = {item.id: item for item in measured.items}
        self.rects = block_rects(cells)
        self.column_width = column_width
        self.title = oklab(measured.grounds["title"])
        lead = oklab(measured.grounds["lead"])
        topics = [[oklab(color) for color in tones] for tones in measured.grounds["topics"]]
        self.colors = {i: topics[self.items[i].topic - 1] if i != LEAD else [lead] * TONE_COUNT for i in self.rects}
        self.own = {i: [self.own_cost(i, tone) for tone in range(TONE_COUNT)] for i in self.rects}
        self.neighbors: dict[int, list[int]] = {i: [] for i in self.rects}
        self.pairs = self.find_pairs()

    def own_cost(self, i: int, tone: int) -> float:
        """一块自己用某种撞色的代价，和邻居无关。"""
        if i == LEAD:
            return 0
        cost = 0.0
        if tone == SPARE:
            cost += BIG_SPARE_COST if self.items[i].tier == BIGGEST_TIER else SPARE_COST
        if i == 1 and tone != DARK:
            cost += FIRST_ITEM_COST
        if self.rects[i].top == 0:
            cost += similarity(self.colors[i][tone], self.title) * TITLE_WEIGHT
        return cost

    def find_pairs(self) -> dict[tuple[int, int], np.ndarray]:
        """互相影响的两块，和它们各种搭配的代价 [前一块的撞色, 后一块的撞色]。"""
        pairs = {}
        for i in self.rects:
            for j in self.rects:
                contact = contact_length(self.rects[i], self.rects[j], self.column_width) if j > i else 0
                if contact > 0 or j == i + 1:
                    self.neighbors[i].append(j)
                    self.neighbors[j].append(i)
                    pairs[i, j] = self.pair_costs(i, j, contact)
        return pairs

    def pair_costs(self, i: int, j: int, contact: float) -> np.ndarray:
        costs = np.array([[contact * similarity(a, b) / CONTACT_UNIT for b in self.colors[j]] for a in self.colors[i]])
        if i != LEAD and j == i + 1 and self.items[i].topic == self.items[j].topic:
            costs += SAME_TONE_COST * np.eye(TONE_COUNT)
        return costs

    def costs_beside(self, i: int, j: int, other: int) -> np.ndarray:
        """邻居 j 用 other 这种撞色时，第 i 块用各种撞色的代价。"""
        return self.pairs[i, j][:, other] if i < j else self.pairs[j, i][other]

    def change_cost(self, i: int, tone: int, state: dict[int, int]) -> float:
        """把第 i 块换成 tone，总代价变多少。

        逐个邻居算差再相加，不能改成两个总和相减：末位的舍入误差会让本该为 0 的变化时正时负，求出另一组配色。
        """
        change = 0
        for j in self.neighbors[i]:
            costs = self.costs_beside(i, j, state[j])
            change += costs[tone] - costs[state[i]]
        return self.own[i][tone] - self.own[i][state[i]] + change

    def total_cost(self, state: dict[int, int]) -> float:
        own = sum(self.own[i][tone] for i, tone in state.items())
        return own + sum(costs[state[i], state[j]] for (i, j), costs in self.pairs.items())

    def anneal(self, rng: random.Random) -> dict[int, int]:
        """从正反交替开始随机改，越往后越不接受变差。"""
        state = {i: (i + 1) % 2 for i in self.rects}
        temperature = START_TEMPERATURE
        last = max(self.rects)
        for _ in range(STEPS):
            i = rng.randint(1, last)
            tone = rng.randint(0, TONE_COUNT - 1)
            temperature *= COOLING
            change = self.change_cost(i, tone, state)
            if change <= 0 or rng.random() < math.exp(-change / temperature):
                state[i] = tone
        return state

    def solve(self) -> dict[int, int]:
        rng = random.Random(SEED)
        return min((self.anneal(rng) for _ in range(ROUNDS)), key=self.total_cost)

    def summary(self, state: dict[int, int]) -> str:
        close = [pair for pair, costs in self.pairs.items() if costs[state[pair[0]], state[pair[1]]] > REPORT_ABOVE]
        spare = sum(tone == SPARE for tone in state.values())
        return f"代价 {self.total_cost(state):.1f}，第三色 {spare} 块，颜色仍偏近的相邻块 {close}"


def main() -> None:
    measured = Measurements()
    layouts = load_layouts()
    breakpoints = load_breakpoints()
    tones = {}
    for screen in breakpoints:
        name = screen["name"]
        solver = ColorSolver(layouts[name], screen["designWidth"] / screen["columns"], measured)
        state = solver.solve()
        tones[name] = {i: measured.tones[tone] for i, tone in state.items()}
        print(f"{name}: {solver.summary(state)}")
    write_layouts(measured, layouts, tones)


if __name__ == "__main__":
    main()
