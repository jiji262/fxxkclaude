// 出处卡片：鼠标和键盘下贴着词或句子出现，触屏下是底部弹层。
const MARGIN = 8;
const SHEET_GAP = 12;
const DATE_UNITS = ['年', '月', '日'];

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

// 切换条露出来时会盖住最上面一截
const switcherBottom = () => Math.max(0, document.querySelector('.sw').getBoundingClientRect().bottom);

// 有的日期只写到月
const formatDate = (date) => date.split('-').map((part, i) => `${Number(part)} ${DATE_UNITS[i]}`).join(' ');

function element(tag, className, children = []) {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
}

/** 右、左、下、上，哪边放得下用哪边；都放不下就贴着画面底边。原文的句子会跨行，只放上下 */
function findSpot({ rect, beside }, { width, height }, stage) {
  const x = clamp(rect.left, stage.left, stage.right - width);
  const highest = switcherBottom() + MARGIN;
  const lowest = Math.max(highest, innerHeight - height - MARGIN);
  const y = clamp(rect.top, highest, lowest);
  if (beside && rect.right + width <= stage.right) return { x: rect.right, y };
  if (beside && rect.left - width >= stage.left) return { x: rect.left - width, y };
  if (rect.bottom + height <= innerHeight) return { x, y: rect.bottom };
  if (rect.top - height >= switcherBottom()) return { x, y: rect.top - height };
  return { x, y: lowest };
}

export class Card {
  /** @param {{stage: HTMLElement, onDismiss: () => void}} options onDismiss 在按「收起」时调用 */
  constructor(root, { stage, onDismiss }) {
    this.root = root;
    this.stage = stage;
    this.onDismiss = onDismiss;
  }

  get isSheet() {
    return this.root.classList.contains('sheet');
  }

  contains(node) {
    return this.root.contains(node);
  }

  fill(source, hint = '') {
    const { status, title, publisher, date } = source.dataset;
    const sentence = [...source.childNodes].map((node) => node.cloneNode(true));
    this.open = element('a', '', ['打开出处']);
    Object.assign(this.open, { href: source.href, target: '_blank', rel: 'noopener noreferrer' });
    const dismiss = element('button', '', ['收起']);
    dismiss.type = 'button';
    dismiss.addEventListener('click', this.onDismiss);
    this.root.replaceChildren(
      element('p', 'say', sentence),
      element('p', 'st', [status.replace(' · ', '，')]),
      element('p', 'ti', [title]),
      element('p', 'pu', [publisher]),
      element('p', 'da', [formatDate(date)]),
      element('p', 'go', [hint]),
      element('div', 'btns', [this.open, dismiss]),
    );
  }

  /** @param {{rect: object, beside: boolean}} target 贴着哪一块；beside 表示可以放在它左右 */
  showNear(source, target, keyboard) {
    this.fill(source, keyboard ? '按回车打开出处' : '点一下，打开出处');
    this.root.classList.toggle('brief', !target.beside);
    this.root.hidden = false;
    const stage = this.stage.getBoundingClientRect();
    const { x, y } = findSpot(target, { width: this.root.offsetWidth, height: this.root.offsetHeight }, stage);
    this.root.style.left = `${x - stage.left}px`;
    this.root.style.top = `${y - stage.top}px`;
  }

  /** 从底部弹出，并把点的那个词滚到弹层上方 */
  showSheet(source, anchor) {
    this.fill(source);
    this.root.classList.remove('brief');
    this.root.classList.add('sheet');
    this.root.style.left = '';
    this.root.style.top = '';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', '出处');
    this.root.hidden = false;
    const { top, bottom } = anchor.getBoundingClientRect();
    const hiddenBy = bottom + SHEET_GAP - (innerHeight - this.root.offsetHeight);
    if (hiddenBy > 0) scrollBy({ top: Math.min(hiddenBy, top - MARGIN) });
    this.open.focus({ preventScroll: true });
  }

  hide() {
    this.root.hidden = true;
    this.root.classList.remove('sheet');
    this.root.removeAttribute('role');
    this.root.removeAttribute('aria-label');
  }
}
