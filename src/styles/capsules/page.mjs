// 胶囊：上半是一堆掰得开的胶囊，一粒一句；下半是完整原文。物理模拟和拆胶囊的动画在 client/ 里。
import fs from 'node:fs';
import { DIRECT, RELATED, UNVERIFIED } from '../../data.mjs';
import { esc, questionLink } from '../../html.mjs';

// 胶囊从哪里分成左右两半：默认取 word 里离正中最近的「|」，也就是词的断点，不会把一个词切开。
// 没写「|」的词在这里指定左半有几个字，按读起来的停顿来分：盗版/书、捐助/圈、拿/零分、不/退款、5%/—7%。
const SEAMS = { 盗版书: 2, 捐助圈: 2, 拿零分: 1, 不退款: 1, '5%—7%': 2 };

// 出处的可靠程度画在胶囊外观上：原出处是实心的，相关出处右半透明，未证实的是虚线空壳
const LOOKS = {
  [DIRECT]: { className: '', label: '原出处' },
  [RELATED]: { className: ' rel', label: '相关出处' },
  [UNVERIFIED]: { className: ' void', label: '未证实' },
};
const LEGEND_TOPIC = 2;

function seamOf({ word, seg }) {
  if (SEAMS[word]) return SEAMS[word];
  let at = 0;
  const breaks = seg.slice(0, -1).map((part) => { at += part.length; return at; });
  if (!breaks.length) throw new Error(`「${word}」里没有「|」，请在 SEAMS 里指定从哪里分成两半`);
  const offCenter = (seam) => Math.abs(seam - word.length / 2);
  return breaks.reduce((best, seam) => (offCenter(seam) < offCenter(best) ? seam : best));
}

function halvesOf(item) {
  const seam = seamOf(item);
  return [item.word.slice(0, seam), item.word.slice(seam)].map(esc);
}

function pill([left, right], attrs = '') {
  return `<span class="pill"${attrs}><span class="half l">${left}</span><span class="half r">${right}</span></span>`;
}

function capsule(item) {
  const { className, label: tagText } = LOOKS[item.status];
  const look = `t${item.topic}${className}`;
  // 这套字体的中文破折号很细，和粗体数字不搭；标成英文会换用一样粗的那个字形
  const lang = item.word.includes('—') ? ' lang="en"' : '';
  const tag = item.status === UNVERIFIED ? `<span class="tag">${tagText}</span>` : '';
  const label = `${item.word}。${item.text}${item.status}`;
  return `<li><a class="cap ${look}" draggable="false" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer"`
    + ` aria-haspopup="dialog" aria-label="${esc(label)}"`
    + ` data-id="${item.id}" data-topic="${item.topic}" data-tier="${item.tier}" data-look="${look}">`
    + `${pill(halvesOf(item), lang)}${tag}</a></li>`;
}

function sentence(item) {
  const [left, right] = halvesOf(item);
  const word = `<span class="w"><span class="wl">${left}</span><span class="wr">${right}</span></span>`;
  return questionLink(item, { word, className: `t${item.topic}` });
}

function hero({ title, items }) {
  const [firstLine, ...rest] = title.split(' ');
  return `<header class="hero">
<div class="head">
<div class="name">
<h1><span>${esc(firstLine)}</span><span>${esc(rest.join(' '))}</span></h1>
<p class="hint">点一粒，拆开看原句和出处</p>
</div>
<div class="draw">
<button id="draw" type="button">抽一粒</button>
<p class="count" role="status">已拆 <span id="opened">0</span>/${items.length}</p>
</div>
</div>
<ul class="pile">
${items.map(capsule).join('\n')}
</ul>
</header>`;
}

function legend() {
  const keys = Object.values(LOOKS).map(({ className, label }) => (
    `<li class="t${LEGEND_TOPIC}${className}">${pill(['', ''], ' aria-hidden="true"')}${label}</li>`));
  return `<div class="rule"><p>词摘自原句，越大越新，同色同主题</p><ul class="key">${keys.join('')}</ul></div>`;
}

function fullText({ lead, items }) {
  return `<main class="sheet" id="text" tabindex="-1">
<h2>原文</h2>
<p class="full-text"><span class="lead">${esc(lead)}</span>${items.map(sentence).join('')}</p>
</main>`;
}

// data-f 标出这里填句子的哪个字段，字段名见 client/sentences.js
const TIP = `<div class="tip" role="tooltip" hidden>
<b data-f="text"></b>
<span class="st" data-f="status"></span><span data-f="title"></span><span data-f="publisher"></span><span data-f="date"></span>
<a target="_blank" rel="noopener noreferrer">打开出处</a>
</div>`;

const DIALOG = `<div class="dlg" role="dialog" aria-modal="true" aria-labelledby="say" tabindex="-1" hidden>
<div class="veil"></div>
<div class="note">
<p class="say" id="say"></p>
<dl>
<dt>状态</dt><dd data-f="status"></dd>
<dt>标题</dt><dd data-f="title"></dd>
<dt>发布方</dt><dd data-f="publisher"></dd>
<dt>日期</dt><dd data-f="date"></dd>
</dl>
<div class="acts"><a target="_blank" rel="noopener noreferrer">打开出处</a><button type="button" id="again">再抽一粒</button></div>
</div>
<div class="big" aria-hidden="true"><span class="half l"><b></b></span><span class="half r"><b></b></span></div>
<button type="button" class="shut">合上</button>
</div>`;

export function render(data) {
  return {
    body: [hero(data), legend(), fullText(data), TIP, DIALOG].join('\n'),
    css: fs.readFileSync(new URL('style.css', import.meta.url), 'utf8'),
    scripts: ['vendor/matter.min.js'],
  };
}
