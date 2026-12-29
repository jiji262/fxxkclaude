// 出处浮层的触发方式：鼠标停留片刻就出现，键盘走到就出现，触屏点一下出现、再点一下收起
import { SourceCard } from './source-card.js';

const HOVER_DELAY = 180;

const card = new SourceCard(document.getElementById('source'), document.querySelector('.stage'));
// 最近一次输入来自哪里。键盘翻动页面时，色块会从静止的鼠标底下经过，不能算悬停。
const input = { touch: false, keyboard: false };
let hoverTimer = 0;

function close() {
  clearTimeout(hoverTimer);
  card.close();
}

function trackInput() {
  addEventListener('pointerdown', (e) => { input.touch = e.pointerType === 'touch'; }, true);
  addEventListener('pointermove', (e) => { if (e.movementX || e.movementY) input.keyboard = false; }, true);
  addEventListener('keydown', (e) => {
    input.touch = false;
    input.keyboard = true;
    if (e.key === 'Escape') close();
  }, true);
}

function openOnHover(block, link) {
  block.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'touch' || input.keyboard) return;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => card.open(link, 'hover'), HOVER_DELAY);
  });
  block.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'touch') return;
    // 鼠标只是路过：就算键盘焦点那张卡片要留着，也不能让它稍后跳到这一块
    clearTimeout(hoverTimer);
    if (card.mode !== 'focus') close();
  });
}

function openOnFocus(link) {
  link.addEventListener('focus', () => {
    if (!link.matches(':focus-visible')) return;
    clearTimeout(hoverTimer);
    card.open(link, 'focus');
  });
  // 触屏点开后焦点会移到浮层的按钮上，这时不能收起
  link.addEventListener('blur', () => { if (card.link === link && card.mode !== 'tap') close(); });
}

function openOnTap(link) {
  link.addEventListener('click', (e) => {
    if (!input.touch) return;
    e.preventDefault();
    clearTimeout(hoverTimer);
    if (card.link === link) card.close();
    else card.open(link, 'tap');
  });
}

trackInput();
for (const block of document.querySelectorAll('.block')) {
  const link = block.querySelector('.q');
  openOnHover(block, link);
  openOnFocus(link);
  openOnTap(link);
}
card.closeButton.addEventListener('click', close);
document.addEventListener('click', (e) => { if (card.link && !e.target.closest('.block, .source')) close(); });
addEventListener('resize', () => card.place());
