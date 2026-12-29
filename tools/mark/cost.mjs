// 代价函数：给当前这棵树打分，越低越好。
const TITLE = 0;

export const MAX_STRETCH = 1.12; // 字最多拉宽或压扁这么多
const FREE_STRETCH = Math.log(MAX_STRETCH);

// 格子的长宽比和排法对不上时的扣分，超出可拉伸范围的部分扣得重
const FIT = { linear: 9, square: 30, any: 2 };
const TITLE_IMPORTANCE = 6;
const IMPORTANCE = { base: 0.7, perTier: 0.15 };

const MIN_SIDE = 6;
const TOO_SMALL = 60;
const RESIZED = 1.2; // 面积偏离应得面积

// 空心词和「未证实」落进问号里会弄花它的轮廓；标题要整个留在外面
const RELATED_IN_MARK = 0.12;
const UNVERIFIED_IN_MARK = 0.5;
const TITLE_IN_MARK = 12;

// 「未证实」是整段的最后一句，排在画面下部
const UNVERIFIED_FROM = 0.6;
const UNVERIFIED_TOO_HIGH = 3;

// 竖着的词有十来个才有错落感
const VERTICAL = { count: 15, tolerance: 2, each: 0.5 };

export class Cost {
  constructor({ words, cells, coverage }) {
    this.words = words;
    this.cells = cells;
    this.coverage = coverage;
    this.sameTopicPenalty = 0; // 同主题的词挨在一起时每对的扣分，大局定了再打开
    this.best = new Int8Array(words.length); // 每个词当前最合适的排法
    this.aspects = words.map((w) => w.forms.map((f) => Math.log(f.aspect)));
    this.vertical = words.map((w) => w.forms.map((f) => f.kind === 'column' || f.kind === 'rotated'));
    this.importance = words.map((w) => (w.id ? IMPORTANCE.base + w.tier * IMPORTANCE.perTier : TITLE_IMPORTANCE));
    this.pairs = sameTopicPairs(words);
  }

  // 各项一律逐个累加到 total 上，不先合并：浮点加法换个次序，同一个种子就会走向另一个版面
  evaluate() {
    const { cells, words, best, vertical } = this;
    const gap = cells.frame.gap;
    cells.update();
    let total = 0;
    let verticals = 0;
    for (const v of cells.order) {
      if (v >= words.length) continue;
      const width = cells.width[v] - gap;
      const height = cells.height[v] - gap;
      if (width < MIN_SIDE || height < MIN_SIDE) {
        total += TOO_SMALL;
        continue;
      }
      total += this.fit(v, Math.log(width / height));
      if (vertical[v][best[v]]) verticals++;
      total = v === TITLE ? total + TITLE_IN_MARK * this.coverage.share(cells, v) : this.addPlacement(total, v);
    }
    const excess = Math.abs(verticals - VERTICAL.count) - VERTICAL.tolerance;
    if (excess > 0) total += excess * VERTICAL.each;
    return this.sameTopicPenalty ? this.addNeighbours(total) : total;
  }

  /** 选出和格子最合的排法，返回剩下的偏差的代价。长宽比都取了对数 */
  fit(v, aspect) {
    const aspects = this.aspects[v];
    let nearest = Infinity;
    for (let k = 0; k < aspects.length; k++) {
      const distance = Math.abs(aspect - aspects[k]);
      if (distance >= nearest) continue;
      nearest = distance;
      this.best[v] = k;
    }
    const excess = Math.max(0, nearest - FREE_STRETCH);
    return this.importance[v] * (excess * FIT.linear + excess * excess * FIT.square + nearest * nearest * FIT.any);
  }

  addPlacement(total, v) {
    const { cells, coverage } = this;
    const { tier, related, unverified } = this.words[v];
    const resized = cells.tree.weight[v] - 1;
    if (unverified) total += UNVERIFIED_TOO_HIGH * Math.max(0, UNVERIFIED_FROM - cells.y[v] / cells.frame.height);
    total += resized * resized * RESIZED;
    if (related) total += coverage.share(cells, v) * RELATED_IN_MARK * tier;
    if (unverified) {
      const share = coverage.share(cells, v);
      if (share > 0) total += UNVERIFIED_IN_MARK + share;
    }
    return total;
  }

  addNeighbours(total) {
    for (const [i, j] of this.pairs) if (this.cells.areAdjacent(i, j)) total += this.sameTopicPenalty;
    return total;
  }
}

function sameTopicPairs(words) {
  const pairs = [];
  words.slice(1).forEach((a) => {
    words.slice(a.id + 1).forEach((b) => {
      if (a.topic === b.topic) pairs.push([a.id, b.id]);
    });
  });
  return pairs;
}
