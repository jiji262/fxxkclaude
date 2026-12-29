"""取出切换条三个标签的字形轮廓，写进 src/switcher/outlines.json

python3 tools/fonts/outline.py <黄油体> <资源圆体 Heavy> <思源宋可变字体>
"""
import json
import sys
from pathlib import Path

from fontTools import subset
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

OUTPUT = Path(__file__).parents[2] / "src" / "switcher" / "outlines.json"
LABELS = [("mark", "大问号", None), ("capsules", "胶囊", None), ("wall", "撞色墙", 900)]
FLIP_Y = (1, 0, 0, -1, 0, 0)  # 字体坐标向上为正，SVG 向下为正


def load(path: str, text: str, weight: int | None) -> TTFont:
    font = TTFont(path)
    subsetter = subset.Subsetter(subset.Options(notdef_outline=True, layout_features=[]))
    subsetter.populate(text=text)
    subsetter.subset(font)
    return instancer.instantiateVariableFont(font, {"wght": weight}) if weight else font


def outline(font: TTFont, char: str) -> dict:
    glyphs = font.getGlyphSet()
    glyph = glyphs[font.getBestCmap()[ord(char)]]
    path = SVGPathPen(glyphs, ntos=lambda v: str(round(v)))
    glyph.draw(TransformPen(path, FLIP_Y))
    # ch 只是给人看的；页面用步进宽度 adv 和路径 d
    return {"ch": char, "adv": glyph.width, "d": path.getCommands()}


def main() -> None:
    result = {}
    for (style, text, weight), path in zip(LABELS, sys.argv[1:4], strict=True):
        font = load(path, text, weight)
        result[style] = [outline(font, char) for char in text]
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
