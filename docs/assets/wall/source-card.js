// 出处浮层：贴着色块的下沿或上沿，不超出画面
const MIN_WIDTH = 300;
const MAX_WIDTH = 460;

const clamp = (value, low, high) => Math.min(Math.max(low, value), high);

// 切换条露出来时会盖住最上面一截
const switcherBottom = () => Math.max(0, document.querySelector('.sw').getBoundingClientRect().bottom);

export class SourceCard {
  /** 当前打开的是哪一句的链接，没打开时为 null */
  link = null;
  /** 怎么打开的：hover、focus 或 tap，没打开时为 null */
  mode = null;

  constructor(element, stage) {
    this.element = element;
    this.stage = stage;
    this.status = element.querySelector('.source-status');
    this.title = element.querySelector('.source-title');
    this.origin = element.querySelector('.source-origin');
    this.openButton = element.querySelector('.source-actions a');
    this.closeButton = element.querySelector('.source-actions button');
  }

  get block() {
    return this.link?.closest('.block');
  }

  open(link, mode) {
    this.close();
    this.link = link;
    this.mode = mode;
    const { status, title, publisher, date } = link.dataset;
    this.status.textContent = status;
    this.title.textContent = title;
    this.origin.textContent = `${publisher}，${date}`;
    this.openButton.href = link.href;
    this.element.classList.toggle('tapped', mode === 'tap');
    this.element.hidden = false;
    this.block.classList.toggle('on', mode === 'tap');
    link.setAttribute('aria-describedby', this.element.id);
    this.place();
  }

  close() {
    if (!this.link) return;
    this.block.classList.remove('on');
    this.link.removeAttribute('aria-describedby');
    this.link = null;
    this.mode = null;
    this.element.hidden = true;
  }

  place() {
    if (!this.link) return;
    const stage = this.stage.getBoundingClientRect();
    const block = this.block.getBoundingClientRect();
    const width = Math.min(stage.width, clamp(block.width, MIN_WIDTH, MAX_WIDTH));
    const { style } = this.element;
    style.width = `${width}px`;
    style.left = `${clamp(block.left - stage.left, 0, stage.width - width)}px`;
    // 高度要等宽度定下来才能量
    style.top = `${Math.max(0, this.topFor(block, stage) - stage.top)}px`;
  }

  // 先放下面，放不下放上面，都放不下就贴着画面底边
  topFor(block, stage) {
    const height = this.element.offsetHeight;
    const lowest = Math.min(innerHeight, stage.bottom);
    if (block.bottom + height <= lowest) return block.bottom;
    if (block.top - height >= Math.max(switcherBottom(), stage.top)) return block.top - height;
    return lowest - height;
  }
}
