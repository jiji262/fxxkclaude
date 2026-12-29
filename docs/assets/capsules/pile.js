// 胶囊堆：量尺寸 → 预演 → 回放落下 → 静止；被拖动时才启动实时物理
import { inspectPile, upright } from './inspect.js';
import { LivePile } from './live.js';
import { rehearse } from './rehearse.js';
import { createReplay } from './replay.js';
import { attemptsFor } from './seeds.js';
import { fillScale, tierSizes } from './sizing.js';

// 堆顶和标题之间至少留的距离
const TOP_GAP = 6;
// 排不下时每次缩小的比例
const SHRINK = 0.96;
// 不合格的排法只在没有别的可选时才用
const BAD_PILE = 1000;
const TIDY_MS = 620;

const mix = (a, b, t) => a + (b - a) * t;

/** 停在不好看的地方时，整堆滑回开头那个排法 */
function glide(from, home, t) {
  if (t === 1) return home;
  const k = 1 - (1 - t) ** 3;
  return home.map((to, i) => ({
    ...to,
    x: mix(from[i].x, to.x, k),
    y: mix(from[i].y, to.y, k),
    a: mix(upright(from[i].a), to.a, k),
  }));
}

export class Pile {
  /** caps 里每一项同时是物理模拟的尺寸来源，所以宽高直接记在上面 */
  constructor({ hero, head, prefersCalm }) {
    this.hero = hero;
    this.head = head;
    this.prefersCalm = prefersCalm;
    this.caps = [...hero.querySelectorAll('.cap')].map((el) => ({ el, id: el.dataset.id, tier: Number(el.dataset.tier) }));
    this.box = { W: 0, H: 0 };
    this.home = [];
    this.live = null;
    this.frame = 0;
  }

  find(id) {
    return this.caps.find((cap) => cap.id === id);
  }

  place(poses) {
    this.caps.forEach((cap, i) => {
      const pose = poses[i];
      cap.pose = pose;
      const [x, y] = [pose.x - cap.w / 2, pose.y - cap.h / 2];
      cap.el.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${pose.a.toFixed(4)}rad)`;
    });
  }

  /** 改字号并量出每粒的宽高，返回总面积。写和读分成两轮，只触发一次重排 */
  measure(width, scale) {
    const px = tierSizes(width, scale);
    this.caps.forEach((cap) => cap.el.style.setProperty('--fs', `${px[cap.tier - 1].toFixed(2)}px`));
    this.caps.forEach((cap) => {
      cap.w = cap.el.offsetWidth;
      cap.h = cap.el.offsetHeight;
    });
    return this.caps.reduce((sum, cap) => sum + cap.w * cap.h, 0);
  }

  /**
   * 按标题以下的空间定字号。排布用断点的基准高度，页面更高时整堆往下平移，这样每个宽度的终态都是同一个
   * @returns {{box: {W: number, H: number}, ceiling: number}} ceiling 是堆顶不能越过的高度
   */
  fit(width, shrink) {
    const base = Number(getComputedStyle(this.hero).getPropertyValue('--base'));
    const room = base - this.headBottom - TOP_GAP;
    const scale = fillScale({ width, room, area: this.measure(width, 1) });
    this.measure(width, scale * shrink);
    return { box: { W: width, H: base }, ceiling: base - room };
  }

  get headBottom() {
    return this.head.offsetTop + this.head.offsetHeight;
  }

  /** 按一种排法排一遍。cost 为 0 表示合格又不压标题，越大越差 */
  attempt({ seed, shrinks, width }) {
    const { box, ceiling } = this.fit(width, SHRINK ** shrinks);
    const run = rehearse(this.caps, box, seed);
    const cost = (run.report.ok ? 0 : BAD_PILE) + Math.max(0, ceiling - run.report.top);
    return { ...run, box, ceiling, shrinks, cost };
  }

  /** 第一个合格的就用；都不行就用最接近的。标题高度会随宽度差几个像素，伸进留白里一点不算压住 */
  arrange() {
    let best = null;
    for (const option of attemptsFor(this.hero.clientWidth)) {
      const run = this.attempt(option);
      if (!best || run.cost < best.cost) best = run;
      if (run.cost <= TOP_GAP) break;
    }
    // 选中的不是最后试的那次时，字号还停在别的大小上
    if (best.cost > TOP_GAP) this.fit(best.box.W, SHRINK ** best.shrinks);
    this.box = { W: this.hero.clientWidth, H: this.hero.clientHeight };
    const [right, down] = [(this.box.W - best.box.W) / 2, this.box.H - best.box.H];
    [...best.frames, best.poses].flat().forEach((pose) => {
      pose.x += right;
      pose.y += down;
    });
    return best;
  }

  layout({ animate }) {
    this.stop();
    const run = this.arrange();
    this.home = run.poses;
    if (animate && !this.prefersCalm()) this.replay(run);
    else this.place(run.poses);
    this.hero.querySelector('.pile').classList.add('placed');
  }

  /** 每帧调用 step(已过的毫秒数)，它返回 false 就不再继续 */
  animate(step) {
    const start = performance.now();
    const tick = (now) => {
      if (step(Math.max(0, now - start)) !== false) this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.live = null;
  }

  replay(run) {
    const poseAt = createReplay(run);
    this.place(run.frames[0]);
    this.animate((ms) => {
      const poses = poseAt(ms);
      this.place(poses ?? run.poses);
      return poses !== null;
    });
  }

  grab(cap, point) {
    if (this.live) this.live.stir();
    else this.wake();
    return this.live.grab(this.caps.indexOf(cap), point);
  }

  wake() {
    this.stop();
    const live = new LivePile(this.caps, this.caps.map((cap) => cap.pose), this.box);
    this.live = live;
    this.animate((ms) => {
      this.place(live.advance(ms));
      return !this.settle(live);
    });
  }

  /** 该停就停，返回是否已停。太久没静下来，或者堆得压住标题，就滑回开头的排法 */
  settle(live) {
    if (!live.overdue && !live.settled) return false;
    const { top, ok } = inspectPile(this.caps, this.caps.map((cap) => cap.pose), this.box);
    if (live.overdue || top < this.headBottom) {
      this.tidy();
      return true;
    }
    if (ok) this.live = null;
    return ok;
  }

  tidy() {
    this.stop();
    const from = this.caps.map((cap) => cap.pose);
    this.animate((ms) => {
      const t = this.prefersCalm() ? 1 : Math.min(1, ms / TIDY_MS);
      this.place(glide(from, this.home, t));
      return t < 1;
    });
  }
}
