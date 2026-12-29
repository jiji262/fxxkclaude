// 大问号的交互：指到词或句子就出卡片，点主题只亮那一类。
// 词墙的画法在 wall.js，卡片的摆放在 card.js，这里只管什么时候出、什么时候收。
import { Card } from './card.js';
import { Wall } from './wall.js';

const LINKS = '.hit, a.q'; // 墙上的词，和原文里的句子
const LINE_INSET = 4;

const stage = document.querySelector('.stage');
const bar = document.querySelector('#bar');
const sources = [...document.querySelectorAll('a.q')];
const { layouts, words } = JSON.parse(document.querySelector('#wall-data').textContent);

const wall = new Wall(document.querySelector('#wall'), { layouts, words, sources });
const card = new Card(document.querySelector('#card'), { stage, onDismiss: dismiss });

let topic = 0;
let anchor = null; // 卡片正在说明的那个词或句子
let touch = false;
let returningFocus = false;

const linkAt = (event) => event.target.closest?.(LINKS);
const isWord = (link) => link.classList.contains('hit');
const idOf = (link) => Number(link.dataset.hit ?? link.dataset.id);

function hide() {
  if (!anchor) return;
  anchor.classList.remove('on');
  anchor = null;
  wall.drop();
  card.hide();
}

/** 收起弹层，焦点还给点开它的词；这次聚焦不该再弹出卡片 */
function dismiss() {
  const opener = anchor;
  hide();
  returningFocus = true;
  opener.focus({ preventScroll: true });
  returningFocus = false;
}

function activate(link, options) {
  hide();
  anchor = link;
  if (isWord(link)) wall.lift(idOf(link), options);
  else link.classList.add('on');
  return sources[idOf(link) - 1];
}

/** 句子会跨行：左边对齐 y 所在的那一行，上下让开整句 */
function targetOf(link, y) {
  const bounds = link.getBoundingClientRect();
  if (isWord(link)) return { rect: bounds, beside: true };
  const lines = [...link.getClientRects()];
  const { left } = lines.find((line) => y >= line.top && y <= line.bottom) ?? lines[0];
  return { rect: { left, top: bounds.top, bottom: bounds.bottom }, beside: false };
}

function showNear(link, y, keyboard = false) {
  const source = activate(link, { keyboard });
  card.showNear(source, targetOf(link, y), keyboard);
}

function paintTopic() {
  bar.classList.toggle('on', topic > 0);
  for (const button of bar.querySelectorAll('button')) button.setAttribute('aria-pressed', Number(button.dataset.topic) === topic);
  wall.filter(topic);
}

function onPointerOver(event) {
  if (event.pointerType !== 'mouse' || card.isSheet) return;
  const link = linkAt(event);
  if (!link) hide();
  else if (link !== anchor) showNear(link, event.clientY);
}

const afterNextFrame = (callback) => requestAnimationFrame(() => requestAnimationFrame(callback));

/** 键盘走到画面外的词时滚到正中。不用 scrollIntoView，因为 Firefox 里它对 SVG 内的元素不起作用 */
function reveal(link) {
  const { top, bottom } = link.getBoundingClientRect();
  if (top < 0 || bottom > innerHeight) scrollBy({ top: (top + bottom - innerHeight) / 2 });
}

function onFocusIn(event) {
  const link = linkAt(event);
  if (!link || touch || returningFocus || !link.matches(':focus-visible')) return;
  // Firefox 会晚一帧为焦点滚动页面，而且对 SVG 里的词会滚错地方，所以等它滚完再定位
  afterNextFrame(() => {
    if (document.activeElement !== link) return;
    reveal(link);
    showNear(link, link.getClientRects()[0].top + LINE_INSET, true);
  });
}

function onFocusOut(event) {
  if (linkAt(event) && !card.isSheet && !touch) hide();
}

function onClick(event) {
  const button = event.target.closest('[data-topic]');
  if (button) {
    const picked = Number(button.dataset.topic);
    topic = picked === topic ? 0 : picked;
    paintTopic();
    return;
  }
  const link = linkAt(event);
  // detail 为 0 是键盘或读屏触发的点击，照常打开链接
  if (link && touch && event.detail) {
    event.preventDefault();
    card.showSheet(activate(link), link);
  } else if (!link && card.isSheet && !card.contains(event.target)) {
    hide();
  }
}

function onKeyDown(event) {
  touch = false;
  if (event.key !== 'Escape' || !anchor) return;
  if (card.isSheet) dismiss();
  else hide();
}

function hideUnlessSheet() {
  if (!card.isSheet) hide();
}

/** 换版面会把墙上的词全部重画。弹层开着时（比如手机转了方向），接回新画的那个词 */
function draw() {
  const opener = card.isSheet ? anchor : null;
  hide();
  wall.draw();
  paintTopic();
  if (!opener) return;
  const link = isWord(opener) ? wall.hitArea(idOf(opener)) : opener;
  card.showSheet(activate(link), link);
}

addEventListener('pointerdown', (event) => { touch = event.pointerType !== 'mouse'; }, true);
addEventListener('keydown', onKeyDown, true);
addEventListener('resize', hideUnlessSheet);
document.documentElement.addEventListener('pointerleave', hideUnlessSheet);
document.addEventListener('pointerover', onPointerOver);
document.addEventListener('focusin', onFocusIn);
document.addEventListener('focusout', onFocusOut);
document.addEventListener('click', onClick);

wall.onLayoutChange(draw);
draw();
wall.slideIn();
