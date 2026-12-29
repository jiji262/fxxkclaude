// 模拟退火：每步随机改一处，变好就留下，变差则按温度给的概率留下。
// 按步数而不是按时间停，同一个种子的结果才能重现。

/**
 * @param {{tree: object, cost: object, random: () => number}} state
 * @param {{steps: number, from: number, to: number}} schedule 温度从 from 按指数降到 to
 * @returns {number} 找到的最低代价，tree 也停在那个版面
 */
export function anneal({ tree, cost, random }, { steps, from, to }) {
  const previous = tree.createSnapshot();
  const best = tree.createSnapshot();
  let current = cost.evaluate();
  let lowest = current;
  for (let step = 0; step < steps; step++) {
    tree.saveTo(previous);
    if (!tree.mutate()) continue;
    const temperature = from * (to / from) ** (step / steps);
    const next = cost.evaluate();
    if (next > current && random() >= Math.exp((current - next) / temperature)) {
      tree.restore(previous);
      continue;
    }
    current = next;
    if (current >= lowest) continue;
    lowest = current;
    tree.saveTo(best);
  }
  tree.restore(best);
  return cost.evaluate();
}
