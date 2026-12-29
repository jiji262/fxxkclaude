// 统计：挑版面时看的几个数
import { round } from './place.mjs';

const FINE = 1000;
const LOOSE_FILL = 0.85;
const TIERS = [1, 2, 3, 4, 5];

const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;

/** 名次，并列的取平均 */
function ranks(values) {
  return values.map((v) => {
    const below = values.filter((x) => x < v).length;
    const equal = values.filter((x) => x === v).length;
    return below + (equal - 1) / 2;
  });
}

function correlation(a, b) {
  const [meanA, meanB] = [mean(a), mean(b)];
  const sum = (term) => a.reduce((total, x, i) => total + term(x - meanA, b[i] - meanB), 0);
  return sum((x, y) => x * y) / Math.sqrt(sum((x) => x * x) * sum((x, y) => y * y));
}

/** 档位更高的词反而更小的对数 */
function countInversions(words) {
  const pairs = words.flatMap((a) => words.filter((b) => a.tier > b.tier).map((b) => a.size < b.size));
  return `${pairs.filter(Boolean).length}/${pairs.length}`;
}

function sizeRange(words, tier) {
  const sizes = words.filter((w) => w.tier === tier).map((w) => Math.round(w.size));
  return `${Math.min(...sizes)}-${Math.max(...sizes)}`;
}

/** @param {{words: object[], placed: object[], cost: object, unit: number}} solution */
export function summarize({ words: sources, placed, cost, unit }) {
  const words = placed.map((item, id) => ({ ...item, ...sources[id] })).slice(1);
  const inMark = (list) => list.reduce((sum, w) => sum + cost.coverage.share(cost.cells, w.id), 0);
  const fills = words.map((w) => w.fill);
  return {
    平均填充率: round(mean(fills), FINE),
    最低填充率: round(Math.min(...fills)),
    填充率不足的词: fills.filter((f) => f < LOOSE_FILL).length,
    标题填充率: round(placed[0].fill),
    最大拉伸: round(Math.max(...placed.map((p) => p.stretch)), FINE),
    竖着的词: words.filter((w) => w.kind === 'column' || w.kind === 'rotated').length,
    档位与字号的秩相关: round(correlation(ranks(words.map((w) => w.tier)), ranks(words.map((w) => w.size))), FINE),
    档位颠倒的词对: countInversions(words),
    同主题相邻: cost.pairs.filter(([i, j]) => cost.cells.areAdjacent(i, j)).length,
    空心词落进问号: round(inMark(words.filter((w) => w.related))),
    未证实落进问号: round(inMark(words.filter((w) => w.unverified))),
    最小字号: Math.min(...words.flatMap((w) => w.l.map(([, , , scaleX, scaleY]) => Math.min(scaleX, scaleY)))),
    最小一档应得字号: round(unit),
    各档字号: TIERS.map((tier) => sizeRange(words, tier)).join(' '),
  };
}
