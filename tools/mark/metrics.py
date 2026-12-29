"""量出排版要用的每个字的宽度和墨迹边界，写到同目录的 metrics.json。

用法：python3 tools/mark/metrics.py（需要 fonttools 和 brotli）
换了字体，或者改了 data/questions.json 里的词之后要重新运行。
"""
import json
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
FONT = ROOT / "src/fonts/HuangYou.woff2"
QUESTIONS = ROOT / "data/questions.json"
OUTPUT = Path(__file__).with_name("metrics.json")

TAG = "未证实"
EMPTY = (0, 0, 0, 0)


def used_characters():
    """页面上用这个字体写的所有字：标题、主题名、每个词和标签。"""
    data = json.loads(QUESTIONS.read_text(encoding="utf-8"))
    texts = [data["title"], TAG]
    for topic in data["topics"]:
        texts.append(topic["name"])
        # 「|」只标记可以换行的地方，不是词的一部分
        texts += [question["word"].replace("|", "") for question in topic["questions"]]
    return sorted(set("".join(texts)))


def measure(font, characters):
    """每个字：[字宽, 左, 下, 右, 上]，单位 em。"""
    glyphs = font.getGlyphSet()
    names = font.getBestCmap()
    units = font["head"].unitsPerEm
    missing = [ch for ch in characters if ord(ch) not in names]
    if missing:
        raise SystemExit(f"字体里没有这些字：{''.join(missing)}")
    metrics = {}
    for ch in characters:
        glyph = glyphs[names[ord(ch)]]
        pen = BoundsPen(glyphs)
        glyph.draw(pen)
        metrics[ch] = [round(v / units, 4) for v in (glyph.width, *(pen.bounds or EMPTY))]
    return metrics


def main():
    metrics = measure(TTFont(FONT), used_characters())
    lines = [f"  {json.dumps(ch, ensure_ascii=False)}: {json.dumps(box)}" for ch, box in metrics.items()]
    OUTPUT.write_text("{\n" + ",\n".join(lines) + "\n}\n", encoding="utf-8")


if __name__ == "__main__":
    main()
