"""后两步共用的部分：文件位置、测量结果、一个词的各种断行。

长度单位有两种：px 是设计宽度下的像素；em 是相对字号的倍数。
"""
import json
from dataclasses import dataclass
from pathlib import Path

HERE = Path(__file__).resolve().parent
CACHE = HERE / ".cache"
MEASURE_FILE = CACHE / "measure.json"
LAYOUT_FILE = CACHE / "layout.json"
BREAKPOINTS_FILE = HERE / "breakpoints.json"
RESULT_FILE = HERE.parent.parent / "src" / "styles" / "wall" / "layouts.json"

FONT_SAFETY = 0.994  # 字号按撑满块宽算出后再缩一点，免得取整后顶出边
LEAD = 0  # 引语块的编号；句子从 1 开始

LINE_GAP = 0.035  # 行高比墨迹高出的部分，em
INK_TOP_GAP = 0.012  # 墨迹顶端离行顶的距离，em
BASELINE_OFFSET = 0.4325  # 这款字体在行盒里，基线比行中线低多少，em
MIN_LINE_WIDTH = 1.1  # 单字不独占一行，em
MAX_LINE_RATIO = 2.3  # 同一个词里最宽行与最窄行的比，太悬殊字号会差得离谱


@dataclass(frozen=True)
class Ink:
    """一段文字的墨迹边界，em。"""

    left: float
    right: float
    ascent: float
    descent: float

    @property
    def width(self) -> float:
        return self.right - self.left


@dataclass(frozen=True)
class Line:
    """词的一行。width、height、shift、indent 单位都是 em。"""

    segments: int  # 含几段
    width: float
    height: float
    shift: float  # 往下挪多少，墨迹才正好落在行内
    indent: float  # 往左缩多少，墨迹才贴齐左边


@dataclass(frozen=True)
class Item:
    id: int
    topic: int
    tier: int  # 字号档，5 最大
    segments: list[str]


class Measurements:
    """measure.mjs 的输出。"""

    def __init__(self) -> None:
        raw = json.loads(MEASURE_FILE.read_text("utf-8"))
        self.items = [Item(**item) for item in raw["items"]]
        self.topic_starts = {topic["firstItem"]: topic["id"] for topic in raw["topics"]}
        self.headings = raw["headings"]
        self.tones: list[str] = raw["tones"]
        self.grounds = raw["grounds"]
        self.text_heights = raw["textHeights"]
        self.ink = {text: Ink(**box) for text, box in raw["ink"].items()}

    @property
    def lead_width(self) -> float:
        """引语最宽一行的墨迹宽，em。"""
        return max(self.ink[line].width for line in self.headings["leadLines"])

    def line(self, segments: list[str]) -> Line:
        ink = self.ink["".join(segments)]
        height = ink.ascent + ink.descent + LINE_GAP
        shift = ink.ascent + INK_TOP_GAP - height / 2 - BASELINE_OFFSET
        return Line(segments=len(segments), width=ink.width, height=height, shift=shift, indent=-ink.left)

    def variants(self, item: Item) -> list[list[Line]]:
        """词的所有可用断行，每种是若干行。"""
        gaps = len(item.segments) - 1
        candidates = [[self.line(group) for group in split_groups(item.segments, mask)] for mask in range(1 << gaps)]
        return [lines for lines in candidates if is_balanced(lines)]


def split_groups(segments: list[str], mask: int) -> list[list[str]]:
    """mask 的第 i 位为 1，表示在第 i 段之后换行。"""
    groups = [[segments[0]]]
    for i, segment in enumerate(segments[1:]):
        if mask >> i & 1:
            groups.append([segment])
        else:
            groups[-1].append(segment)
    return groups


def is_balanced(lines: list[Line]) -> bool:
    widths = [line.width for line in lines]
    return min(widths) >= MIN_LINE_WIDTH and max(widths) / min(widths) <= MAX_LINE_RATIO


@dataclass(frozen=True)
class Cell:
    """网格里的一块。行列从 1 开始，height 是求解时的高度，px。"""

    kind: str  # item 是句子或引语，spine 是主题开头的书脊
    id: int  # 句子编号；书脊记它后面那一句的编号
    row: int
    row_span: int
    column: int
    column_span: int
    variant: int
    height: int


def load_breakpoints() -> list[dict]:
    return json.loads(BREAKPOINTS_FILE.read_text("utf-8"))


def load_layouts() -> dict[str, list[Cell]]:
    raw = json.loads(LAYOUT_FILE.read_text("utf-8"))
    return {name: [Cell(*cell) for cell in cells] for name, cells in raw.items()}
