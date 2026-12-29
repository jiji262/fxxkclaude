// 拆胶囊的画面：给一组动画参数，画出放大的胶囊、纸条和蒙层。所有姿态只在这里写进 DOM。
import { upright } from './inspect.js';
import { bigFontSize, measureOpener, TUCK } from './opener-geometry.js';
import { lerp } from './easing.js';

// 右半套在左半里面，所以细一点；空胶囊没有套口，两半一样粗
const INNER = 0.94;
// 抽一粒时胶囊先跳起这么高、放大这么多
const HOP_RISE = 130;
const HOP_GROW = 0.6;
const HOP_EDGE = 10;
// 蒙层比胶囊先到位，留一点透明看得见底下的胶囊堆
const VEIL = { lead: 1.1, opacity: 0.93 };
// 纸条的裁切边藏在胶囊里面这么多，拉开时不露缝
const CLIP_OVERLAP = 4;

/** fly 从原位飞到中间，gap 两半间距，hop 跳起的程度，shake 沿长轴抖，wag 左右摇 */
export const REST = { fly: 0, gap: 0, hop: 0, shake: 0, wag: 0 };

function textEms(half, fontSize) {
  const { paddingLeft, paddingRight } = getComputedStyle(half);
  return (half.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight)) / fontSize;
}

export class OpenerView {
  constructor(dlg) {
    this.dlg = dlg;
    this.note = dlg.querySelector('.note');
    this.veil = dlg.querySelector('.veil');
    this.shut = dlg.querySelector('.shut');
    this.big = dlg.querySelector('.big');
    this.halves = [...this.big.querySelectorAll('.half')];
    this.state = { ...REST };
  }

  /** 照着这粒胶囊布置画面。纸条的内容要先填好，尺寸由它决定 */
  prepare(cap) {
    const halves = [...cap.el.querySelectorAll('.half')];
    this.big.className = `big ${cap.el.dataset.look}`;
    this.halves.forEach((half, i) => { half.firstElementChild.textContent = halves[i].textContent; });
    this.geo = measureOpener(this.dlg, this.note);
    this.locate(cap);
    this.fontSize = bigFontSize(this.geo, halves.map((half) => textEms(half, this.from.fontSize)));
    this.state = { ...REST };
  }

  /** 记下胶囊在堆里的位置，飞出和飞回都以它为准 */
  locate(cap) {
    const hero = cap.el.closest('.hero').getBoundingClientRect();
    const dlg = this.dlg.getBoundingClientRect();
    this.from = {
      x: hero.left - dlg.left + cap.pose.x,
      y: hero.top - dlg.top + cap.pose.y,
      angle: upright(cap.pose.a),
      h: cap.h,
      lengths: [...cap.el.querySelectorAll('.half')].map((half) => half.offsetWidth),
      fontSize: parseFloat(getComputedStyle(cap.el).fontSize),
    };
  }

  resize() {
    this.geo = measureOpener(this.dlg, this.note);
    if (this.state.gap) this.state.gap = this.geo.gap;
    this.draw();
  }

  set(changes) {
    Object.assign(this.state, changes);
    this.draw();
  }

  draw() {
    this.drawCapsule();
    this.halves.forEach((half, i) => this.drawHalf(half, i));
    this.drawNote();
    const { fly } = this.state;
    this.shut.style.opacity = fly;
    this.veil.style.opacity = Math.min(1, fly * VEIL.lead) * VEIL.opacity;
  }

  drawCapsule() {
    const { from, geo, state: { fly, hop, shake, wag } } = this;
    // 跳起时会变大，靠边的胶囊要往里挪，不然会出屏
    const reach = ((from.lengths[0] + from.lengths[1]) / 2) * (1 + HOP_GROW) + HOP_EDGE;
    const inside = Math.max(reach, Math.min(geo.cx * 2 - reach, from.x));
    const x = lerp(lerp(from.x, inside, hop), geo.cx, fly) + (geo.isWide ? shake : 0);
    const y = lerp(from.y - hop * HOP_RISE, geo.cy, fly) + (geo.isWide ? 0 : shake);
    const angle = lerp(from.angle, geo.turn, fly) + wag;
    const scale = 1 + hop * HOP_GROW * (1 - fly);
    this.big.style.transform = `translate(${x}px,${y}px) rotate(${angle}rad) scale(${scale})`;
    this.big.classList.toggle('up', !geo.isWide && fly > 0.5);
  }

  drawHalf(half, i) {
    const { from, geo, state: { fly, gap } } = this;
    const isLeft = i === 0;
    const isVoid = this.big.classList.contains('void');
    const bore = lerp(from.h, geo.bore, fly);
    const height = isLeft || isVoid ? bore : bore * INNER;
    const length = lerp(from.lengths[i], geo.length, fly);
    // 原点是整粒的中心。两半不一样长，接缝起初偏向一边，飞到中间时才归零
    const seam = lerp((from.lengths[0] - from.lengths[1]) / 2, 0, fly);
    const rx = Math.min(height / 2, length);
    const ry = height / 2;
    half.style.setProperty('--h', `${bore}px`);
    Object.assign(half.style, {
      width: `${length}px`,
      height: `${height}px`,
      top: `${-height / 2}px`,
      left: `${isLeft ? seam - gap / 2 - length : seam + gap / 2}px`,
      fontSize: `${lerp(from.fontSize, this.fontSize, fly)}px`,
      borderRadius: isLeft ? `${rx}px 0 0 ${rx}px / ${ry}px 0 0 ${ry}px` : `0 ${rx}px ${rx}px 0 / 0 ${ry}px ${ry}px 0`,
    });
    // 窄屏上胶囊竖了起来，字要转回水平
    half.firstElementChild.style.transform = `rotate(${-geo.turn * fly}rad)`;
  }

  /** 纸条一直在原地，两半拉开多少就露出多少 */
  drawNote() {
    const { geo, state: { gap } } = this;
    const hidden = Math.max(0, (geo.along - gap - TUCK * 2 + CLIP_OVERLAP) / 2);
    this.note.style.clipPath = geo.isWide ? `inset(0 ${hidden}px)` : `inset(${hidden}px 0)`;
    this.note.style.visibility = gap > 0 ? 'visible' : 'hidden';
  }
}
