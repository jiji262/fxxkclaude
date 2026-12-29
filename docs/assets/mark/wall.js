// 词墙：按屏幕宽度选一套版面，画成一张 SVG。
const SVG = 'http://www.w3.org/2000/svg';
const EM = 100; // 和 style.css 里 .wall svg 的字号一致

// 字小于 SMALL 换深一点的颜色；非原出处的词小于 THIN 时也换，空心词还要改描细边，免得笔画糊在一起
const SMALL = 32;
const THIN = 46;
const STROKE = 9;
const THIN_STROKE = 150;

// 「未证实」标签里字的大小和基线，相对于标签的高、宽和字号
const TAG = { perHeight: 0.84, perWidth: 1 / 2.45, baseline: 0.355 };

const SLIDE_MS = 800;
const SLIDE_GRACE_MS = 500;

const phone = matchMedia('(max-width: 600px)');
const mid = matchMedia('(max-width: 1080px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function layoutName() {
  if (phone.matches) return 'phone';
  return mid.matches ? 'mid' : 'wide';
}

function svg(tag, attributes = {}, children = []) {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
}

const rect = ([x, y, width, height]) => svg('rect', { x, y, width, height });

/** 一行字：文字、起笔点 x y、横竖两个方向的字号、是否转 90 度 */
function drawLine([text, x, y, sizeX, sizeY, turned]) {
  const [a, b] = [sizeX / EM, sizeY / EM];
  const matrix = turned ? [0, a, -b, 0, x, y] : [a, 0, 0, b, x, y];
  return svg('text', { transform: `matrix(${matrix.join(' ')})` }, [text]);
}

// 描边跟着字一起缩放，小字要除以字号，屏幕上才是固定的粗细
function drawOutlinedLine(line, thin) {
  const element = drawLine(line);
  const sizeY = line[4];
  element.setAttribute('stroke-width', thin ? (THIN_STROKE / sizeY).toFixed(1) : STROKE);
  return element;
}

function drawTag([x, y, width, height]) {
  const size = Math.min(height * TAG.perHeight, width * TAG.perWidth);
  const scale = size / EM;
  const transform = `matrix(${scale} 0 0 ${scale} ${x + width / 2} ${y + height / 2 + size * TAG.baseline})`;
  return svg('g', { class: 'tag' }, [rect([x, y, width, height]), svg('text', { 'text-anchor': 'middle', transform }, ['未证实'])]);
}

function drawWord({ l: lines, tag }, { topic, kind }, id) {
  const size = Math.min(...lines.map(([, , , sizeX, sizeY]) => Math.min(sizeX, sizeY)));
  const thin = size < THIN;
  const outlined = kind === 'related';
  const classes = ['w', `t${topic}`];
  if (outlined) classes.push('hol');
  if (outlined && thin) classes.push('thin');
  if (kind === 'unverified') classes.push('maybe');
  if (size < SMALL || (kind !== 'direct' && thin)) classes.push('sm');
  const children = lines.map((line) => (outlined ? drawOutlinedLine(line, thin) : drawLine(line)));
  if (tag) children.push(drawTag(tag));
  return svg('g', { class: classes.join(' '), 'data-id': id }, children);
}

// 每个词的格子就是它的点击区，铺满整面墙，不留缝
function drawHitArea({ c: cell }, { word }, source) {
  const { id, status, publisher } = source.dataset;
  const attributes = {
    class: 'hit', href: source.href, target: '_blank', rel: 'noopener noreferrer',
    'data-hit': id, 'aria-label': `${word}，${status}，${publisher}`,
  };
  return svg('a', attributes, [rect(cell)]);
}

export class Wall {
  /** @param {{layouts: object, words: object[], sources: HTMLAnchorElement[]}} content sources 是原文里每一句的链接 */
  constructor(root, { layouts, words, sources }) {
    this.root = root;
    this.layouts = layouts;
    this.words = words;
    this.sources = sources;
  }

  /** 跨过换版面的宽度时调用 */
  onLayoutChange(callback) {
    for (const query of [phone, mid]) query.addEventListener('change', callback);
  }

  draw() {
    const { width, height, mark, words: [title, ...placed] } = this.layouts[layoutName()];
    const head = svg('g', { class: 'head' }, title.l.map(drawLine));
    const words = placed.map((item, i) => drawWord(item, this.words[i], i + 1));
    const hitAreas = placed.map((item, i) => drawHitArea(item, this.words[i], this.sources[i]));
    this.lifted = svg('g', { class: 'lift', 'aria-hidden': true });
    this.clip = svg('path', { d: mark });
    this.pane = svg('path', { class: 'pane', d: mark });
    this.canvas = svg('svg', { viewBox: `0 0 ${width} ${height}`, role: 'group', 'aria-label': `${placed.length} 个词` }, [
      svg('defs', {}, [svg('clipPath', { id: 'mark-clip' }, [this.clip])]),
      svg('g', { id: 'ink' }, [head, ...words]),
      svg('g', { class: 'win up', 'aria-hidden': true }, [
        this.pane,
        svg('g', { 'clip-path': 'url(#mark-clip)' }, [svg('use', { href: '#ink' })]),
      ]),
      ...hitAreas,
      this.lifted,
    ]);
    this.root.replaceChildren(this.canvas);
  }

  hitArea(id) {
    return this.canvas.querySelector(`[data-hit="${id}"]`);
  }

  /** 只亮一个主题的词，0 是全亮 */
  filter(topic) {
    for (const word of this.canvas.querySelectorAll('.w')) {
      word.classList.toggle('off', topic > 0 && this.words[word.dataset.id - 1].topic !== topic);
    }
  }

  /** 把一个词反色重画在最上层。复制品去掉主题色和字号的类，颜色由 .lift 决定 */
  lift(id, { keyboard = false } = {}) {
    const cell = this.canvas.querySelector(`[data-hit="${id}"] rect`).cloneNode();
    cell.setAttribute('class', 'cell');
    const original = this.canvas.querySelector(`.w[data-id="${id}"]`);
    const word = original.cloneNode(true);
    word.removeAttribute('data-id');
    word.classList.remove('off', 'sm', `t${this.words[id - 1].topic}`);
    this.lifted.classList.toggle('key', keyboard);
    this.lifted.replaceChildren(cell, word);
  }

  drop() {
    this.lifted.replaceChildren();
  }

  /** 唯一的入场动画：问号从墙外滑进来 */
  slideIn() {
    if (reducedMotion.matches || document.hidden) return;
    const { clip, pane } = this;
    const width = this.canvas.viewBox.baseVal.width;
    const moveTo = (x) => [clip, pane].forEach((path) => path.setAttribute('transform', `translate(${x} 0)`));
    let frame = 0;
    let start;
    const step = (now) => {
      start ??= now;
      const progress = Math.min(1, (now - start) / SLIDE_MS);
      moveTo(width * (1 - progress) ** 4);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    moveTo(width);
    frame = requestAnimationFrame(step);
    // 页面中途切到后台时动画帧会停，到点直接归位
    setTimeout(() => {
      cancelAnimationFrame(frame);
      moveTo(0);
    }, SLIDE_MS + SLIDE_GRACE_MS);
  }
}
