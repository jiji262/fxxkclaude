// 入口：把胶囊堆、拖拽、提示卡和拆胶囊的弹层接起来，并记着拆过哪些
import { Dialog } from './dialog.js';
import { Drag, justDragged } from './drag.js';
import { Pile } from './pile.js';
import { Tip } from './tip.js';

const RESIZE_WAIT_MS = 160;

const $ = (selector) => document.querySelector(selector);

/** 抽取按钮和计数。全部拆完后，按钮变成「装回去」 */
class Collection {
  constructor({ pile, dialog }) {
    this.pile = pile;
    this.dialog = dialog;
    this.opened = new Set();
    this.drawButton = $('#draw');
    this.againButton = $('#again');
    this.drawButton.addEventListener('click', () => this.draw());
    this.againButton.addEventListener('click', () => this.drawAgain());
  }

  get isComplete() {
    return this.opened.size === this.pile.caps.length;
  }

  open(cap, { hop = false } = {}) {
    return this.dialog.open(cap, { hop, onPop: () => this.mark(cap) });
  }

  mark(cap) {
    this.opened.add(cap);
    cap.el.classList.add('opened');
    this.show();
  }

  show() {
    const { isComplete } = this;
    $('#opened').textContent = this.opened.size;
    this.drawButton.replaceChildren(...(isComplete ? ['全部', document.createElement('br'), '装回去'] : ['抽一粒']));
    this.againButton.textContent = isComplete ? '回到胶囊堆' : '再抽一粒';
  }

  draw() {
    const rest = this.pile.caps.filter((cap) => !this.opened.has(cap));
    if (rest.length) this.open(rest[Math.floor(Math.random() * rest.length)], { hop: true });
    else this.reset();
  }

  async drawAgain() {
    const { isComplete } = this;
    await this.dialog.close({ refocus: isComplete });
    if (!isComplete) this.draw();
  }

  reset() {
    this.opened.clear();
    this.pile.caps.forEach((cap) => cap.el.classList.remove('opened'));
    this.show();
  }
}

/** 点胶囊是拆开；带修饰键的点击照常打开出处链接 */
function openOnClick(hero, pile, collection) {
  hero.addEventListener('click', (e) => {
    const el = e.target.closest('.cap');
    if (!el) return;
    const wasDragged = justDragged(el);
    if (!wasDragged && (e.metaKey || e.ctrlKey || e.shiftKey)) return;
    e.preventDefault();
    if (!wasDragged) collection.open(pile.find(el.dataset.id));
  });
}

/** 手机上地址栏收放也会触发，所以只看胶囊区自己的尺寸，并等它稳定下来 */
function onResize(hero, relayout) {
  const sizeNow = () => `${hero.clientWidth}x${hero.clientHeight}`;
  let seen = sizeNow();
  let timer = 0;
  new ResizeObserver(() => {
    if (sizeNow() === seen) return;
    seen = sizeNow();
    clearTimeout(timer);
    timer = setTimeout(relayout, RESIZE_WAIT_MS);
  }).observe(hero);
}

function start() {
  const hero = $('.hero');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const prefersCalm = () => reducedMotion.matches;
  const pile = new Pile({ hero, head: $('.head'), prefersCalm });
  const tip = new Tip($('.stage'), $('.tip'));
  const dialog = new Dialog({ el: $('.dlg'), prefersCalm });
  const collection = new Collection({ pile, dialog });
  const drag = new Drag({ hero, pile, onGrab: () => tip.hide() });

  openOnClick(hero, pile, collection);
  tip.listen(() => dialog.isOpen || drag.isHolding);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') tip.hide(); });
  onResize(hero, () => {
    tip.hide();
    pile.layout({ animate: false });
  });
  pile.layout({ animate: true });
}

// 字体没到就量尺寸，胶囊的宽度会全错；加载失败也要用后备字体排出来
document.fonts.load('900 20px RoundHeavy', '胶囊').finally(start);
