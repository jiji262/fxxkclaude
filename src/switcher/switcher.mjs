// 顶部切换条：三个标签各是那种风格的缩小版，字形是从各自字体里取出的轮廓，不用再加载字体
import fs from 'node:fs';
import { STYLES } from '../styles/index.mjs';
import { questionMark, toPath } from '../styles/mark/shape.mjs';

const OUTLINES = JSON.parse(fs.readFileSync(new URL('outlines.json', import.meta.url), 'utf8'));
const CURRENT_HINT = '正在看';

const svg = (viewBox, inner) => `<svg class="sw-art" viewBox="${viewBox}" aria-hidden="true">${inner}</svg>`;

function textRun(glyphs) {
  let x = 0;
  return glyphs.map(({ adv, d }) => {
    const path = `<path transform="translate(${x} 0)" d="${d}"/>`;
    x += adv;
    return path;
  }).join('');
}

// 大问号：一个反色问号压在末字上
function markArt() {
  const window = toPath(questionMark({ cx: 2330, top: -985, height: 1260, stroke: 0.215, bowl: 0.225 }));
  const text = textRun(OUTLINES.mark);
  return svg('30 -1000 2760 1290', `<g class="sw-ink">${text}</g><path class="sw-pane" d="${window}"/>`
    + `<clipPath id="sw-pane"><path d="${window}"/></clipPath><g class="sw-lit" clip-path="url(#sw-pane)">${text}</g>`);
}

// 胶囊：左右两半，一半一个字
function capsulesArt() {
  const [left, right] = OUTLINES.capsules.map((g) => g.d);
  return svg('-120 -1390 3290 1950', `<g transform="rotate(-5 1500 -400)">
<path class="sw-left" d="M1500-1260H860a860 860 0 0 0 0 1720h640z"/><path class="sw-right" d="M1500-1210h640a810 810 0 0 1 0 1620h-640z"/>
<path class="sw-shine" d="M760-1060h560M1690-1030h500"/>
<g class="sw-ink"><path transform="translate(440 0)" d="${left}"/><path transform="translate(1560 0)" d="${right}"/></g></g>`);
}

// 撞色墙：一字一块，像墙上的色块那样无缝拼着
const wallArt = () => OUTLINES.wall.map((g) => `<i class="sw-tile">${svg('0 -880 1000 1000', `<path d="${g.d}"/>`)}</i>`).join('');

const ART = { mark: markArt, capsules: capsulesArt, wall: wallArt };

/** @param {string} current 当前风格的 id @param {string} root 当前页到站点根目录的相对路径 */
export function renderSwitcher(current, root) {
  const tabs = STYLES.map(({ id, path, name, hint, font }) => {
    const here = id === current;
    // 另外两页的样式和字体，switcher.js 会提前取
    const assets = here ? ' aria-current="page"' : ` data-style="${root}assets/${id}/style.css" data-font="${root}assets/fonts/${font}.woff2"`;
    return `<a class="sw-tab sw-${id}" href="${root}${path}"${assets}>${ART[id]()}`
      + `<span class="sw-name">${name}</span><span class="sw-hint">${here ? CURRENT_HINT : hint}</span></a>`;
  });
  return `<nav class="sw" aria-label="切换风格">${tabs.join('')}</nav>`;
}
