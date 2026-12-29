// 拖胶囊。要分清三种手势：点一下是拆开，竖着滑是滚动页面，横着滑或长按才是拿起来
const SLOP = 6;
const HOLD_MS = 220;
// 松手后浏览器还会补发一次 click，这段时间内的点击不算数
const CLICK_GRACE_MS = 60;

export class Drag {
  constructor({ hero, pile, onGrab }) {
    this.hero = hero;
    this.pile = pile;
    this.onGrab = onGrab;
    /** 正在进行的手势；hook 有值表示胶囊已经拿起来了 */
    this.act = null;
    this.listen();
  }

  get isHolding() {
    return Boolean(this.act?.hook);
  }

  listen() {
    const { hero } = this;
    hero.addEventListener('pointerdown', (e) => this.press(e));
    window.addEventListener('pointermove', (e) => this.move(e));
    for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => this.release(e));
    // 拿着胶囊时不让页面跟着滚，也不弹出浏览器自带的链接拖拽和长按菜单
    hero.addEventListener('touchmove', (e) => { if (this.isHolding) e.preventDefault(); }, { passive: false });
    hero.addEventListener('contextmenu', (e) => { if (this.isHolding) e.preventDefault(); });
    hero.addEventListener('dragstart', (e) => e.preventDefault());
  }

  pointIn(e) {
    const rect = this.hero.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  press(e) {
    const el = e.target.closest('.cap');
    if (!el || e.button !== 0 || this.act) return;
    const act = {
      cap: this.pile.find(el.dataset.id), pointer: e.pointerId, isTouch: e.pointerType !== 'mouse',
      from: this.pointIn(e), startX: e.clientX, startY: e.clientY, hook: null,
    };
    if (act.isTouch) act.timer = setTimeout(() => this.pickUp(), HOLD_MS);
    this.act = act;
  }

  pickUp() {
    const { act } = this;
    act.hook = this.pile.grab(act.cap, act.from);
    act.cap.el.classList.add('held');
    this.onGrab();
  }

  move(e) {
    const { act } = this;
    if (!act || e.pointerId !== act.pointer) return;
    if (!act.hook && !this.tryPickUp(e)) return;
    act.hook.move(this.pointIn(e));
  }

  /** 移动超过一小段才拿起；触屏上偏竖直的滑动让给页面滚动 */
  tryPickUp(e) {
    const { act } = this;
    const dx = Math.abs(e.clientX - act.startX);
    const dy = Math.abs(e.clientY - act.startY);
    if (Math.hypot(dx, dy) <= SLOP) return false;
    clearTimeout(act.timer);
    if (act.isTouch && dy >= dx) {
      this.act = null;
      return false;
    }
    this.pickUp();
    return true;
  }

  release(e) {
    const { act } = this;
    if (!act || e.pointerId !== act.pointer) return;
    clearTimeout(act.timer);
    this.act = null;
    if (!act.hook) return;
    act.hook.drop();
    const { el } = act.cap;
    el.classList.remove('held');
    el.dataset.dragged = '1';
    setTimeout(() => delete el.dataset.dragged, CLICK_GRACE_MS);
  }
}

export const justDragged = (el) => 'dragged' in el.dataset;
