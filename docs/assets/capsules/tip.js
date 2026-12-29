// 提示卡：悬停或键盘走到胶囊、原文句子时出现；触屏点原文句子时也用它，多一个打开按钮
import { sentenceOf } from './sentences.js';

const GAP = 12;
const EDGE = 12;
const TOP_EDGE = 4;
// 行与行之间有空隙，指针落在空隙里也算离得最近的那一行
const LINE_SLACK = 6;

/** 一句话会折成几行，提示卡要贴着指针所在的那一行 */
function lineAt(el, y) {
  return [...el.getClientRects()].find((r) => y >= r.top - LINE_SLACK && y <= r.bottom + LINE_SLACK);
}

const isSentence = (el) => el.matches('.q');

// 切换条露出来时会盖住最上面一截
const switcherBottom = () => Math.max(0, document.querySelector('.sw').getBoundingClientRect().bottom);

const targetOf = (e) => e.target.closest?.('.cap,.q');

export class Tip {
  constructor(stage, el) {
    this.stage = stage;
    this.el = el;
    this.owner = null;
  }

  /** rect 是卡片要贴着的位置，不给就用整个元素；tap 表示触屏点出来的 */
  show(owner, { rect = owner.getBoundingClientRect(), tap = false } = {}) {
    this.hide();
    this.owner = owner;
    this.fill(sentenceOf(owner.dataset.id));
    this.el.classList.toggle('tap', tap);
    this.el.hidden = false;
    this.put(rect);
    owner.classList.add('on');
  }

  hide() {
    this.owner?.classList.remove('on');
    this.owner = null;
    this.el.hidden = true;
  }

  fill(sentence) {
    for (const part of this.el.querySelectorAll('[data-f]')) part.textContent = sentence[part.dataset.f];
    this.el.querySelector('a').href = sentence.url;
  }

  put(rect) {
    const stage = this.stage.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = this.el;
    const left = rect.left + rect.width / 2 - stage.left - w / 2;
    const above = rect.top - GAP - h;
    const fitsAbove = above >= Math.max(switcherBottom(), stage.top) + TOP_EDGE;
    this.el.style.left = `${Math.max(EDGE, Math.min(stage.width - w - EDGE, left))}px`;
    this.el.style.top = `${(fitsAbove ? above : rect.bottom + GAP) - stage.top}px`;
  }

  /** isBusy 返回 true 时不出提示：拆胶囊的弹层开着，或者手里正拿着一粒 */
  listen(isBusy) {
    const { stage } = this;
    stage.addEventListener('pointerover', (e) => {
      const el = targetOf(e);
      if (!el || e.pointerType !== 'mouse' || isBusy() || el === this.owner) return;
      this.show(el, isSentence(el) ? { rect: lineAt(el, e.clientY) } : {});
    });
    stage.addEventListener('pointerout', (e) => {
      if (e.pointerType === 'mouse' && this.owner && !this.owner.contains(e.relatedTarget)) this.hide();
    });
    stage.addEventListener('focusin', (e) => {
      const el = targetOf(e);
      if (!el || !el.matches(':focus-visible') || isBusy()) return;
      this.show(el, isSentence(el) ? { rect: el.getClientRects()[0] } : {});
    });
    stage.addEventListener('focusout', (e) => { if (targetOf(e) === this.owner) this.hide(); });
    stage.addEventListener('click', (e) => this.tapSentence(e));
  }

  /** 触屏没有悬停：点原文先看出处，再决定打不打开 */
  tapSentence(e) {
    const sentence = e.target.closest('.q');
    const isTouch = e.pointerType ? e.pointerType === 'touch' : matchMedia('(hover: none)').matches;
    if (sentence && isTouch) {
      e.preventDefault();
      this.show(sentence, { tap: true, rect: lineAt(sentence, e.clientY) });
    } else if (!e.target.closest('.tip')) this.hide();
  }
}
