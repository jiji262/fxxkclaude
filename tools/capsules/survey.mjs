// 在胶囊页里执行（由 seeds.mjs 送进浏览器），所以不能引用外面的变量，要用的模块从页面自己的地址现取。
// 直接用页面的模块量尺寸、跑物理，挑出来的结果才和访客看到的一致。

/**
 * @param {{count: number, shrinks: number}} options 试 1 到 count 号种子，字号缩 shrinks 次
 * @returns {Promise<object[]>} 每颗种子的各项指标
 */
export async function surveySeeds({ count, shrinks }) {
  const COLUMNS = 24;
  const { Pile } = await import(new URL('../assets/capsules/pile.js', location.href).href);
  const pile = new Pile({ hero: document.querySelector('.hero'), head: document.querySelector('.head'), prefersCalm: () => true });
  const unverified = pile.caps.findIndex((cap) => cap.el.classList.contains('void'));

  // 天际线越平，堆得越匀：把宽度分成若干列，看每列最高点的标准差
  function roughness(poses, { W, H }) {
    const skyline = new Array(COLUMNS).fill(H);
    const columnOf = (x) => Math.max(0, Math.min(COLUMNS - 1, Math.floor((x / W) * COLUMNS)));
    poses.forEach(({ x, y }, i) => {
      const { w, h } = pile.caps[i];
      for (let k = columnOf(x - w / 2); k <= columnOf(x + w / 2); k++) skyline[k] = Math.min(skyline[k], y - h / 2);
    });
    const mean = skyline.reduce((sum, y) => sum + y, 0) / COLUMNS;
    return Math.sqrt(skyline.reduce((sum, y) => sum + (y - mean) ** 2, 0) / COLUMNS);
  }

  return Array.from({ length: count }, (_, i) => {
    const seed = i + 1;
    const { poses, report, box, ceiling } = pile.attempt({ seed, shrinks, width: pile.hero.clientWidth });
    const higher = unverified < 0 ? poses.length : poses.filter((pose) => pose.y < poses[unverified].y).length;
    return {
      seed,
      isSound: report.ok,
      headroom: report.top - ceiling,
      tilt: (report.tilt * 180) / Math.PI,
      roughness: roughness(poses, box) / Math.max(...pile.caps.map((cap) => cap.h)),
      buried: higher / poses.length,
    };
  });
}
