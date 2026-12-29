// 拆胶囊的动作：跳起 → 飞到中间 → 绷住 → 拔开露出纸条；合上时倒着走一遍
import { burstBeads, clearBeads } from './beads.js';
import { easeIn, easeInOut, easeOut, lerp, spring } from './easing.js';
import { OpenerView } from './opener-view.js';

const MS = { hop: 380, fly: 480, strain: 260, pull: 520, push: 200, back: 340 };
const WAG = { turns: 4, angle: 0.16 };
const SHAKE = { turns: 7, distance: 5 };
// 绷住时两半先拉开的一条缝
const STRAIN_GAP = 16;

const swing = (t, turns) => Math.sin(t * Math.PI * turns);

export class Opener {
  constructor({ dlg, prefersCalm }) {
    this.dlg = dlg;
    this.prefersCalm = prefersCalm;
    this.view = new OpenerView(dlg);
    /** 每次打开或合上都加一，正在放的旧动画发现号码变了就自己停下 */
    this.turn = 0;
  }

  /** 放一段动画，放完得到 true，被打断得到 false */
  play(ms, draw) {
    const { turn } = this;
    const start = performance.now();
    return new Promise((done) => {
      const tick = (now) => {
        if (turn !== this.turn) return done(false);
        const t = Math.min(1, Math.max(0, now - start) / ms);
        this.view.set(draw(t));
        return t < 1 ? requestAnimationFrame(tick) : done(true);
      };
      requestAnimationFrame(tick);
    });
  }

  /** 弹层要先显示、纸条要先填好。hop 表示先从堆里跳起来；onPop 在拔开的那一刻调用 */
  async open(cap, { hop, onPop }) {
    this.turn++;
    clearBeads(this.dlg);
    this.view.prepare(cap);
    cap.el.classList.add('gone');
    if (this.prefersCalm()) {
      this.view.set({ fly: 1, gap: this.view.geo.gap });
      onPop();
      return;
    }
    this.view.draw();
    if (hop && !await this.hop()) return;
    if (!await this.flyAndStrain()) return;
    onPop();
    const colors = getComputedStyle(this.view.big);
    burstBeads(this.dlg, this.view.geo, ['--l', '--r'].map((name) => colors.getPropertyValue(name)));
    await this.play(MS.pull, (t) => ({ shake: 0, gap: lerp(STRAIN_GAP, this.view.geo.gap, spring(t)) }));
  }

  hop() {
    return this.play(MS.hop, (t) => ({ hop: easeOut(t), wag: swing(t, WAG.turns) * WAG.angle * (1 - t) }));
  }

  async flyAndStrain() {
    const arrived = await this.play(MS.fly, (t) => ({ fly: easeInOut(t), wag: 0 }));
    if (!arrived) return false;
    return this.play(MS.strain, (t) => ({ gap: STRAIN_GAP * easeIn(t), shake: swing(t, SHAKE.turns) * SHAKE.distance * t }));
  }

  async close(cap) {
    this.turn++;
    if (!this.prefersCalm()) await this.putBack(cap);
    cap.el.classList.remove('gone');
    this.dlg.hidden = true;
  }

  /** 可能在任何一步被合上，所以从当前的姿态往回走 */
  async putBack(cap) {
    const { gap, fly, hop } = this.view.state;
    this.view.locate(cap);
    Object.assign(this.view.state, { shake: 0, wag: 0 });
    if (gap > 0) await this.play(MS.push, (t) => ({ gap: gap * (1 - easeIn(t)) }));
    await this.play(MS.back, (t) => ({ fly: fly * (1 - easeInOut(t)), hop: hop * (1 - t) }));
  }

  resize() {
    if (!this.dlg.hidden) this.view.resize();
  }
}
