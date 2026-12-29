// 求解撞色墙的第一步：在真实浏览器里量小字的高度和每个词的墨迹大小，写进 .cache/measure.json
//
//   CHROME_PATH=<Chrome 可执行文件> node tools/wall/measure.mjs
//   python3 tools/wall/layout.py
//   python3 tools/wall/colors.py      写回 src/styles/wall/layouts.json
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import { loadData } from '../../src/data.mjs';
import { esc } from '../../src/html.mjs';
import { renderFoot } from '../../src/styles/wall/foot.mjs';
import { LEAD_LINES, TITLE, TITLE_LINES } from '../../src/styles/wall/headings.mjs';
import { LEAD_GROUND, TITLE_GROUND, TONES, topicColors } from '../../src/styles/wall/palette.mjs';

const read = (path, encoding) => fs.readFileSync(new URL(path, import.meta.url), encoding);
const BREAKPOINTS = JSON.parse(read('breakpoints.json', 'utf8'));
const CACHE = new URL('.cache/', import.meta.url);

function samplePage(items) {
  const font = read('../../src/fonts/SongBlack.woff2', 'base64');
  const blocks = items.map((item) => `<div class="block tier${item.tier}"><div class="q">`
    + `<span class="before">${esc(item.pre)}</span><span class="after">${esc(item.post)}</span></div>${renderFoot(item)}</div>`);
  // 块里不放大字，也不让句子撑开，这样量到的就是小字自己的高度
  return `<style>@font-face{font-family:"SongBlack";src:url("data:font/woff2;base64,${font}") format("woff2")}
${read('../../src/styles/wall/style.css', 'utf8')}
.block{width:var(--sample-width)} .q{flex:none}</style>${blocks.join('')}`;
}

/** 在页面里执行。返回 [列数][第几句] = [词前小字高, 词后小字高, 状态行高]，单位 px；窄到放不下的列数为 null。 */
function measureTextHeights({ columns, designWidth, padX, padY, footSize, textSizes }) {
  const NARROWEST = 90;
  const { style } = document.body;
  const blocks = [...document.querySelectorAll('.block')];
  style.setProperty('--pad-x', `${padX}px`);
  style.setProperty('--pad-y', `${padY}px`);
  style.setProperty('--foot-size', `${footSize}px`);
  textSizes.forEach((size, k) => {
    document.querySelectorAll(`.tier${k + 1}`).forEach((block) => block.style.setProperty('--text-size', `${size}px`));
  });
  const heights = (block) => ['.before', '.after', '.foot'].map((part) => block.querySelector(part).offsetHeight);
  return Array.from({ length: columns + 1 }, (_, span) => {
    const width = (span * designWidth) / columns;
    if (width < NARROWEST) return null;
    style.setProperty('--sample-width', `${width}px`);
    return blocks.map(heights);
  });
}

/** 在页面里执行。返回每段文字的墨迹边界，单位是字宽（em）。 */
function measureInk(texts) {
  const PRECISION = 1000;
  const context = document.createElement('canvas').getContext('2d');
  context.font = `${PRECISION}px SongBlack`;
  return Object.fromEntries(texts.map((text) => {
    const box = context.measureText(text);
    const [left, right, ascent, descent] = [
      -box.actualBoundingBoxLeft, box.actualBoundingBoxRight, box.actualBoundingBoxAscent, box.actualBoundingBoxDescent,
    ].map((value) => value / PRECISION);
    return [text, { left, right, ascent, descent }];
  }));
}

// 一个词所有可能独占一行的连续几段
function lineTexts({ seg }) {
  return seg.flatMap((_, from) => seg.slice(from).map((__, k) => seg.slice(from, from + k + 1).join('')));
}

async function measure(items) {
  const executablePath = process.env.CHROME_PATH;
  if (!executablePath) throw new Error('请用环境变量 CHROME_PATH 指定 Chrome 可执行文件');
  const browser = await puppeteer.launch({ headless: 'shell', executablePath });
  try {
    const page = await browser.newPage();
    await page.setContent(samplePage(items));
    await page.evaluate(() => document.fonts.load('100px SongBlack'));
    const textHeights = {};
    for (const breakpoint of BREAKPOINTS) textHeights[breakpoint.name] = await page.evaluate(measureTextHeights, breakpoint);
    const texts = new Set([...items.flatMap(lineTexts), ...LEAD_LINES, TITLE, ...TITLE_LINES]);
    return { textHeights, ink: await page.evaluate(measureInk, [...texts]) };
  } finally {
    await browser.close();
  }
}

// 后两步是 Python，要用的句子数据和颜色都从这里带过去，不在那边另写一份
function describe({ topics, items }) {
  return {
    items: items.map(({ id, topic, tier, seg }) => ({ id, topic, tier, segments: seg })),
    topics: topics.map(({ id, from }) => ({ id, firstItem: from })),
    headings: { title: TITLE, titleTop: TITLE_LINES[0], titleBottom: TITLE_LINES[1], leadLines: LEAD_LINES },
    tones: TONES,
    grounds: { title: TITLE_GROUND, lead: LEAD_GROUND, topics: topics.map(({ id }) => TONES.map((tone) => topicColors(id)[tone])) },
  };
}

const data = loadData();
const result = { ...describe(data), ...await measure(data.items) };
fs.mkdirSync(CACHE, { recursive: true });
fs.writeFileSync(new URL('measure.json', CACHE), JSON.stringify(result));
console.log(`量了 ${data.items.length} 句、${Object.keys(result.ink).length} 段文字，写入 tools/wall/.cache/measure.json`);
