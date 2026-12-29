// 拆胶囊的弹层：填纸条、管焦点、把页面其余部分设为不可操作；动画交给 Opener
import { Opener } from './opener.js';
import { sentenceOf } from './sentences.js';

// 弹层盖满整屏，切换条和跳转链接在外壳里，也要一并停用
const OUTSIDE = '.sw,.skip,.hero,.rule,.sheet';
const SCROLL_KEYS = new Set(['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown']);

export class Dialog {
  constructor({ el, prefersCalm }) {
    this.el = el;
    this.opener = new Opener({ dlg: el, prefersCalm });
    this.outside = [...document.querySelectorAll(OUTSIDE)];
    /** 正拆着的那粒 */
    this.cap = null;
    this.isClosing = false;
    this.listen();
  }

  get isOpen() {
    return this.cap !== null;
  }

  listen() {
    this.el.addEventListener('click', (e) => {
      // 双击胶囊时，第二下会落在刚盖上来的弹层上，不能当成要合上
      if (e.detail > 1) return;
      if (!e.target.closest('.note') || e.target.closest('.shut')) this.close();
    });
    // 弹层开着时背景不跟着滚；触屏那一半靠样式里的 touch-action
    this.el.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
    // 手机地址栏收放会改变弹层高度，胶囊区却不变，所以要盯着弹层自己
    new ResizeObserver(() => this.opener.resize()).observe(this.el);
    document.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.key === 'Escape') this.close();
      if (e.key === 'Tab') this.cycleFocus(e);
      if (SCROLL_KEYS.has(e.key)) e.preventDefault();
    });
  }

  /** 焦点只在弹层里转圈 */
  cycleFocus(e) {
    e.preventDefault();
    const stops = [...this.el.querySelectorAll('a,button')];
    const at = stops.indexOf(document.activeElement);
    const previous = at <= 0 ? stops.length - 1 : at - 1;
    stops[e.shiftKey ? previous : (at + 1) % stops.length].focus();
  }

  setOutsideInert(inert) {
    this.outside.forEach((el) => { el.inert = inert; });
  }

  async open(cap, { hop = false, onPop }) {
    if (this.isOpen) return;
    this.cap = cap;
    this.setOutsideInert(true);
    this.el.hidden = false;
    this.fill(cap);
    const opened = this.opener.open(cap, { hop, onPop });
    this.el.focus({ preventScroll: true });
    await opened;
  }

  /** refocus 为 false 时不把焦点还给胶囊，用在马上要拆下一粒的时候 */
  async close({ refocus = true } = {}) {
    if (!this.isOpen || this.isClosing) return;
    this.isClosing = true;
    const { cap } = this;
    await this.opener.close(cap);
    this.setOutsideInert(false);
    this.cap = null;
    this.isClosing = false;
    if (refocus) cap.el.focus({ preventScroll: true });
  }

  fill(cap) {
    const sentence = sentenceOf(cap.id);
    const say = this.el.querySelector('.say');
    // 连同标出词的两段颜色一起搬过来，颜色由主题类名决定
    say.replaceChildren(...sentence.link.cloneNode(true).childNodes);
    say.className = `say t${cap.el.dataset.topic}`;
    for (const part of this.el.querySelectorAll('[data-f]')) part.textContent = sentence[part.dataset.f];
    this.el.querySelector('.acts a').href = sentence.url;
  }
}
