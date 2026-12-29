"""每一块在各种宽度和高度下有多难看：词的大小偏离目标、块里留白多，代价就高。"""
import math

import numpy as np

from metrics import FONT_SAFETY, LEAD, Item, Measurements

MIN_ROW_HEIGHT = 120  # px
ROW_HEIGHT_STEP = 10  # 行高只取这个步长的整数倍，px

WORD_MARGIN = 14  # 词的上下外边距之和，px，同 style.css 的 .word
FOOT_MARGIN = 10  # 状态行的上外边距，px，同 style.css 的 .foot

LEAD_LINE_HEIGHT = 1.08
LEAD_EXTRA_HEIGHT = 58  # 引语下面那段说明的高度，px
LEAD_VISUAL_SIZE = 4  # 引语看上去有多大，按字号的倍数估
LEAD_MIN_WIDTH = 200  # 引语块除去内边距的最小宽度，px
LEAD_TIER = 3
LEAD_WEIGHT = 0.15  # 引语的大小不必太计较

BIG_TIER = 4  # 这一档起算大块，可以占满整行，也可以跨两行

SIZE_WEIGHT = 9
EXTREME_TIERS = (1, 5)  # 最小和最大两档偏了最显眼
EXTREME_WEIGHT = 1.6
WRONG_SIDE_WEIGHT = 2  # 小档偏大、大档偏小会打乱大小次序，加倍计
GAP_WEIGHT = 26
GAP_LINEAR_WEIGHT = 0.5
GAP_FREE = 6  # 这么多留白看不出来，px
OVERFLOW_TOLERANCE = 0.5  # px


class BlockCosts:
    """cost[i, u, k] 是第 i 块占 u 列、行高取 heights[k] 时的代价，放不下为无穷大；variant 是对应的断行。"""

    def __init__(self, screen: dict, measured: Measurements) -> None:
        self.screen = screen
        self.measured = measured
        self.items = measured.items
        self.count = len(measured.items) + 1
        self.columns: int = screen["columns"]
        self.column_width = screen["designWidth"] / self.columns
        self.heights = np.arange(MIN_ROW_HEIGHT, screen["maxRowHeight"] + 1, ROW_HEIGHT_STEP)
        shape = (self.count, self.columns + 1, len(self.heights))
        self.cost = np.full(shape, np.inf)
        self.variant = np.zeros(shape, int)
        self.lines = [measured.variants(item) for item in measured.items]
        for i in range(self.count):
            for columns in self.allowed_columns(i):
                self.score(i, columns)

    def item(self, i: int) -> Item:
        return self.items[i - 1]

    def tier(self, i: int) -> int:
        return LEAD_TIER if i == LEAD else self.item(i).tier

    def is_big(self, i: int) -> bool:
        return self.tier(i) >= BIG_TIER

    def allowed_columns(self, i: int) -> range:
        lead_width = LEAD_MIN_WIDTH + 2 * self.screen["padX"]
        narrowest = lead_width if i == LEAD else self.screen["minBlockWidth"]
        max_share = 1 if i == LEAD or self.is_big(i) else self.screen["maxSmallShare"]
        widest = int(self.columns * max_share)
        return range(math.ceil(narrowest / self.column_width), widest + 1)

    def natural_sizes(self, i: int, columns: int) -> list[tuple[float, float]]:
        """占 columns 列时，各种断行的 (不留白的高度, 词看上去的边长)，px。"""
        content = columns * self.column_width - 2 * self.screen["padX"]
        padding = 2 * self.screen["padY"]
        if i == LEAD:
            font_size = content * FONT_SAFETY * self.screen["leadScale"] / self.measured.lead_width
            lines = len(self.measured.headings["leadLines"])
            return [(padding + font_size * LEAD_LINE_HEIGHT * lines + LEAD_EXTRA_HEIGHT, font_size * LEAD_VISUAL_SIZE)]
        before, after, foot = self.measured.text_heights[self.screen["name"]][columns][i - 1]
        sizes = []
        for lines in self.lines[i - 1]:
            word_height = sum(content * FONT_SAFETY / line.width * line.height for line in lines)
            height = padding + before + after + foot + FOOT_MARGIN + WORD_MARGIN + word_height
            sizes.append((height, math.sqrt(content * word_height)))
        return sizes

    def size_cost(self, i: int, size: float) -> float:
        tier = self.tier(i)
        target = self.screen["wordSizeTargets"][tier - 1] * self.screen["designWidth"]
        off = math.log(size / target)
        cost = SIZE_WEIGHT * off * off
        if tier in EXTREME_TIERS:
            cost *= EXTREME_WEIGHT
        wrong_side = off < 0 if tier >= BIG_TIER else off > 0
        if wrong_side:
            cost *= WRONG_SIDE_WEIGHT
        return cost * LEAD_WEIGHT if i == LEAD else cost

    def score(self, i: int, columns: int) -> None:
        for v, (height, size) in enumerate(self.natural_sizes(i, columns)):
            gap = self.heights - height
            wasted = (np.maximum(gap - GAP_FREE, 0) / self.heights) ** 2
            cost = self.size_cost(i, size) + GAP_WEIGHT * wasted + GAP_LINEAR_WEIGHT * np.maximum(gap, 0) / self.heights
            cost = np.where(gap >= -OVERFLOW_TOLERANCE, cost, np.inf)
            better = cost < self.cost[i, columns]
            self.cost[i, columns][better] = cost[better]
            self.variant[i, columns][better] = v
