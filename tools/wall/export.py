"""把求解结果写成 src/styles/wall/layouts.json。一行一条，方便看 diff。

顶层字段：
  fontSafety   字号安全系数
  headings     标题和引语各行的墨迹宽，em
  words        每个词的各种断行；一种断行是若干行，字段见 metrics.Line
  breakpoints  五档宽度。area 是 [行, 列, 跨几行, 跨几列]，variant 是用第几种断行，tone 是哪种撞色
"""
import json
from dataclasses import asdict

from metrics import FONT_SAFETY, LEAD, RESULT_FILE, Cell, Line, Measurements, load_breakpoints

PRECISION = 3  # 小数位数
PAGE_FIELDS = ("name", "minWidth", "designWidth", "columns", "padX", "padY", "footSize", "leadScale", "textSizes")


def compact(value: object) -> str:
    return json.dumps(value, ensure_ascii=False)


def indent(text: str) -> str:
    return "\n".join(f"  {line}" for line in text.split("\n"))


def block(entries: list[str], brackets: str = "{}") -> str:
    """每条占一行（条目自己可以有多行），外面套一层括号。"""
    inner = indent(",\n".join(entries))
    return f"{brackets[0]}\n{inner}\n{brackets[1]}"


def entry(key: object, value: str) -> str:
    return f"{compact(str(key))}: {value}"


def rounded(line: Line) -> dict:
    return {key: round(value, PRECISION) for key, value in asdict(line).items()}


def words_json(measured: Measurements) -> str:
    entries = []
    for item in measured.items:
        variants = [compact([rounded(line) for line in lines]) for lines in measured.variants(item)]
        entries.append(entry("|".join(item.segments), block(variants, "[]")))
    return block(entries)


def headings_json(measured: Measurements) -> str:
    widths = {key: measured.ink[measured.headings[key]].width for key in ("title", "titleTop", "titleBottom")}
    widths["lead"] = measured.lead_width
    return compact({key: round(width, PRECISION) for key, width in widths.items()})


def area(cell: Cell) -> list[int]:
    return [cell.row, cell.column, cell.row_span, cell.column_span]


def screen_json(screen: dict, cells: list[Cell], *, tones: dict[int, str], topics: dict[int, int]) -> str:
    items = {cell.id: cell for cell in cells if cell.kind == "item"}
    lead = items.pop(LEAD)
    spines = {topics[cell.id]: area(cell) for cell in cells if cell.kind == "spine"}
    blocks = [
        entry(i, compact({"area": area(cell), "variant": cell.variant, "tone": tones[i]})) for i, cell in items.items()
    ]
    fields = [entry(key, compact(screen[key])) for key in PAGE_FIELDS]
    return block([*fields, entry("lead", compact(area(lead))), entry("spines", compact(spines)), entry("blocks", block(blocks))])


def write_layouts(measured: Measurements, layouts: dict[str, list[Cell]], tones: dict[str, dict[int, str]]) -> None:
    breakpoints = [
        screen_json(bp, layouts[bp["name"]], tones=tones[bp["name"]], topics=measured.topic_starts)
        for bp in load_breakpoints()
    ]
    text = block([
        entry("fontSafety", compact(FONT_SAFETY)),
        entry("headings", headings_json(measured)),
        entry("words", words_json(measured)),
        entry("breakpoints", block(breakpoints, "[]")),
    ])
    RESULT_FILE.write_text(text + "\n", "utf-8")
