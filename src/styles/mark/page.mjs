// 大问号：六十个词铺满首屏，一个反色的大问号压在上面，像透过窗口看同一面墙。
// 词墙要按屏幕宽度换版面，由 client/wall.js 画；这里输出原文、主题按钮、配色和版面数据。
import fs from 'node:fs';
import { DIRECT, RELATED, UNVERIFIED } from '../../data.mjs';
import { esc, questionLink } from '../../html.mjs';
import { MARKS } from './marks.mjs';
import { questionMark, toPath } from './shape.mjs';

const read = (name) => fs.readFileSync(new URL(name, import.meta.url), 'utf8');
const LAYOUTS = JSON.parse(read('layouts.json'));

const LEMON = '#FFE600';
const INK = '#160B33';
const GRAPE = '#7A1FF0';

// 八个主题各一色，下标加 1 就是主题 id。
// 大字和底色的对比度不低于 3，小字不低于 4.5，所以有几色在小字上要加深。
const LARGE_ON_LEMON = ['#E6006F', '#F03A00', '#00913F', '#0077C8', '#A3118F', '#00857F', '#2340FF', '#B4002D'];
const SMALL_ON_LEMON = ['#C70060', '#B93300', '#00753A', '#0062BD', '#A3118F', '#006F78', '#2340FF', '#B4002D'];
const ON_GRAPE = ['#FFCBE5', '#FFD3AE', '#A5F5C4', '#B4E6FF', '#F6CBFF', '#A0F3EA', '#D6DEFF', '#FFFFFF'];

// --bg 底色，--h 标题，--gh 没选中的词，--mute 未证实的词，--c1…8 大字，--s1…8 小字
const OUTSIDE = { bg: LEMON, h: INK, gh: '#F3D200', mute: '#6A5A2E' };
const INSIDE = { bg: GRAPE, h: '#fff', gh: '#8A38F5', mute: '#D9CCF5' };

const KIND = { [DIRECT]: 'direct', [RELATED]: 'related', [UNVERIFIED]: 'unverified' };

const declare = (vars) => Object.entries(vars).map(([name, value]) => `--${name}:${value}`).join(';');
const numbered = (prefix, colors) => Object.fromEntries(colors.map((color, i) => [prefix + (i + 1), color]));

// 三套版面的宽高比，给还没画出来的词墙占位
const ratios = Object.fromEntries(Object.entries(LAYOUTS).map(([name, { width, height }]) => [`ratio-${name}`, `${width}/${height}`]));

function topicRule({ id }) {
  return `.t${id}{--c:var(--c${id})}.sm.t${id},.q.t${id},.bar .t${id}{--c:var(--s${id})}`;
}

function paletteCss(topics) {
  const small = numbered('s', SMALL_ON_LEMON);
  return `:root{${declare({ lemon: LEMON, ink: INK })}}
.wall{${declare({ ...ratios, ...OUTSIDE, ...numbered('c', LARGE_ON_LEMON), ...small })}}
.win{${declare({ ...INSIDE, ...numbered('c', ON_GRAPE), ...numbered('s', ON_GRAPE) })}}
.txt,.bar{${declare(small)}}
.pane{fill:${GRAPE}}
${topics.map(topicRule).join('\n')}
`;
}

/** 版面是照着当时的词拼的，靠次序对应到句子；句子变了却没重排，点开的就会是别人的出处 */
function assertSolvedFor(items) {
  for (const [name, { words }] of Object.entries(LAYOUTS)) {
    const drawn = words.slice(1).map((word) => word.l.map(([text]) => text).join(''));
    const wrong = Array.from({ length: Math.max(drawn.length, items.length) }, (_, i) => i).find((i) => drawn[i] !== items[i]?.word);
    if (wrong === undefined) continue;
    throw new Error(`大问号的 ${name} 版面和第 ${wrong + 1} 句对不上（版面里是「${drawn[wrong] ?? '无'}」）。`
      + '请先跑 python3 tools/mark/metrics.py，再对 wide、mid、phone 各跑一次 node tools/mark/solve.mjs <版面> --save');
  }
}

function wallData(items) {
  assertSolvedFor(items);
  const layouts = Object.entries(LAYOUTS).map(([name, layout]) => [name, { ...layout, mark: toPath(questionMark(MARKS[name])) }]);
  return {
    layouts: Object.fromEntries(layouts),
    words: items.map(({ word, topic, status }) => ({ word, topic, kind: KIND[status] })),
  };
}

// 放进 <script> 里的 JSON 不能出现「</script」
const json = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');

const topicButton = ({ id, name }) => `<button type="button" class="t${id}" data-topic="${id}" aria-pressed="false">${esc(name)}</button>`;

const sentence = (item) => questionLink(item, { word: `<b>${esc(item.word)}</b>`, className: `t${item.topic}` });

export function render({ title, lead, topics, items }) {
  const body = `<h1 class="vh1">${esc(title)}</h1>
<section class="top">
<div class="wall" id="wall"></div>
<div class="bar" id="bar">
<p class="rule">词摘自原句，越大越新，空心的是相关出处</p>
<div class="topics" role="group" aria-label="只看一个主题">${topics.map(topicButton).join('')}</div>
</div>
</section>
<p class="txt" id="text" tabindex="-1"><span class="lead">${esc(lead)}</span>${items.map(sentence).join('')}</p>
<div class="card" id="card" hidden></div>
<script type="application/json" id="wall-data">${json(wallData(items))}</script>`;
  return { body, css: paletteCss(topics) + read('style.css') };
}
