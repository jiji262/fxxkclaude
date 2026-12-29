"""把字体裁到站点用得到的字：python3 tools/fonts/subset.py <原字体> <输出.woff2> [--weight 900] [--full]

原字体不进仓库，要自己下载：
  HuangYou.woff2    站酷庆科黄油体        github.com/googlefonts/zcool-qingke-huangyou（没有「·」，页面也用不到）
  RoundHeavy.woff2  资源圆体 CN Heavy     github.com/CyanoHao/Resource-Han-Rounded，加 --full
  SongBlack.woff2   思源宋体（Noto Serif SC 可变字体），加 --weight 900
"""
import argparse
import json
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

QUESTIONS = Path(__file__).parents[2] / "data" / "questions.json"
# 每份字体里有哪些字，scripts/check.mjs 靠它发现缺字
CHARACTERS = Path(__file__).with_name("characters.json")
ASCII = "".join(map(chr, range(0x20, 0x7F)))
PUNCTUATION = "—–“”《》、，。；：·…（）%"
# 页面模板和浏览器端代码里出现的界面字，改了界面文案要跟着补
INTERFACE = (
    "一上下不个为主么书人什们你全关再出分到助原去发句只合同和啊囊回圈在块堆处大字实已布常年开心态懂打"
    "抽拆拿按捐搞摘收文新方日是更月有期未标款点版状的盗相看空签粒胶自色装证词起越车退通那部都闭零页题"
    "黑"
)


def characters(full: bool) -> str:
    """默认只收词、标题、主题名和界面字；full 时把整句原文也收进来"""
    data = json.loads(QUESTIONS.read_text(encoding="utf-8"))
    questions = [q for topic in data["topics"] for q in topic["questions"]]
    parts = [ASCII, PUNCTUATION, INTERFACE, data["title"], data["lead"]]
    parts += [topic["name"] for topic in data["topics"]]
    parts += [q["word"] for q in questions]
    if full:
        parts += [q["text"] for q in questions]
    return "".join(parts)


def record(name: str, covered: str) -> None:
    known = json.loads(CHARACTERS.read_text(encoding="utf-8")) if CHARACTERS.exists() else {}
    known[name] = covered
    CHARACTERS.write_text(json.dumps(known, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("source")
    parser.add_argument("output")
    parser.add_argument("--weight", type=float)
    parser.add_argument("--full", action="store_true")
    args = parser.parse_args()

    font = TTFont(args.source)
    options = subset.Options(layout_features=["*"], notdef_outline=True)
    subsetter = subset.Subsetter(options)
    text = characters(args.full)
    subsetter.populate(text=text)
    subsetter.subset(font)
    if args.weight and "fvar" in font:
        font = instancer.instantiateVariableFont(font, {"wght": args.weight})
    wanted = sorted({c for c in text if not c.isspace()})
    cmap = font.getBestCmap()
    missing = [c for c in wanted if ord(c) not in cmap]
    font.flavor = "woff2"
    font.save(args.output)
    record(Path(args.output).stem, "".join(c for c in wanted if ord(c) in cmap))
    print(f"{args.output}：{Path(args.output).stat().st_size // 1024}KB，缺字：{''.join(missing) or '无'}")


if __name__ == "__main__":
    main()
