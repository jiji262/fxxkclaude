// 撞色墙：六十句原文拼成一面墙，每块里的大字就是句中的那个词
import fs from 'node:fs';
import { DIRECT, RELATED, UNVERIFIED } from '../../data.mjs';
import { esc, questionLink } from '../../html.mjs';
import { renderFoot } from './foot.mjs';
import { LEAD, LEAD_LINES, TITLE, TITLE_LINES } from './headings.mjs';
import { renderLayoutCss } from './layout-css.mjs';

const STATUS_CLASS = { [DIRECT]: 'direct', [RELATED]: 'related', [UNVERIFIED]: 'unverified' };
const STYLESHEET = new URL('style.css', import.meta.url);

function renderHeader() {
  const [top, bottom] = TITLE_LINES.map(esc);
  return `<header class="top"><h1><span class="title-top">${top}</span> <span class="title-bottom">${bottom}</span></h1></header>`;
}

function renderLead() {
  return `<li class="lead"><p class="say">${LEAD_LINES.map(esc).join('\n')}</p><p class="guide">`
    + '<span>大字都摘自原句，新的通常更大。</span>'
    + '<span class="for-mouse">点色块，打开那句的出处。</span>'
    + '<span class="for-touch">点色块，看那句的出处。</span></p></li>';
}

function renderSpine({ id, name, from, to }) {
  return `<li class="spine" id="topic${id}"><h2>${esc(name)}</h2><p>${to - from + 1} 句</p></li>`;
}

function renderBlock(item) {
  const segments = item.seg.map((text, k) => `<span class="seg${k + 1}">${esc(text)}</span>`).join('');
  const link = questionLink(item, { word: `<span class="word">${segments}</span>` });
  return `<li class="block tier${item.tier} ${STATUS_CLASS[item.status]}" id="q${item.id}">${link}${renderFoot(item)}</li>`;
}

function renderWall({ topics, items }) {
  const groups = topics.map((topic) => renderSpine(topic) + items.slice(topic.from - 1, topic.to).map(renderBlock).join('\n'));
  return `<ol class="wall" id="text" tabindex="-1">${[renderLead(), ...groups].join('\n')}</ol>`;
}

function renderSourceCard() {
  return `<aside class="source" id="source" hidden>
<p class="source-status"></p><p class="source-title"></p><p class="source-origin"></p>
<p class="source-tip">点一下，在新标签页打开</p>
<div class="source-actions"><a target="_blank" rel="noopener noreferrer">打开出处</a><button type="button">关闭</button></div>
</aside>`;
}

export function render(data) {
  if (data.title !== TITLE || data.lead !== LEAD) throw new Error('标题或引语改过了，请同步 headings.mjs 并重跑 tools/wall');
  return {
    body: [renderHeader(), renderWall(data), renderSourceCard()].join('\n'),
    css: `${fs.readFileSync(STYLESHEET, 'utf8')}\n${renderLayoutCss(data)}\n`,
  };
}
