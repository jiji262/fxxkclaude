// 每个词有哪几种排法（一行、几行、竖排、整行转 90 度），各自的长宽比是多少。
// 长度单位都是 em，字形数据来自 metrics.py。
import fs from 'node:fs';
import { DIRECT, RELATED, UNVERIFIED } from '../../src/data.mjs';

const METRICS = JSON.parse(fs.readFileSync(new URL('metrics.json', import.meta.url), 'utf8'));

// 句末的问号不排进标题，它就是画面上的那个大问号
const TITLE_ROWS = ['你们为什么黑', 'Anthropic 啊'];

// 各档字号相对于最小一档的倍数，下标是 tier
export const TIER_SCALE = [0, 1, 1.35, 1.8, 2.4, 3.2];

// 这个字体的汉字几乎都写满同一个方框，统一按方框算，同一行的字才不会上下跳
export const HAN = { top: 0.814, bottom: -0.104, width: 0.669 };
const HAN_HEIGHT = HAN.top - HAN.bottom;
export const COLUMN_PITCH = 0.985;

const ROW_GAP = 0.075; // 相对最矮的一行
const MAX_ROWS = 3;
const MAX_WIDTH_RATIO = 1.9; // 各行会拉到等宽，原本差太多就会一行特别大、一行特别小
const MIN_COLUMN = 3;

// 「未证实」标签的尺寸
const TAG = { gapBelow: 0.1, height: 1, gapRight: 0.12, width: 1.62 };

const isHan = (ch) => ch > '\u2E80' && ch !== '、';

function glyph(ch) {
  const metric = METRICS[ch];
  if (!metric) throw new Error(`metrics.json 里没有「${ch}」，先运行 metrics.py`);
  const [advance, left, bottom, right, top] = metric;
  return { advance, left, bottom, right, top };
}

/** 一行字的墨迹盒：left 是墨迹相对起笔点的偏移，top 是基线以上的高度 */
function measureRow(text) {
  const box = { left: Infinity, right: -Infinity, top: -Infinity, bottom: Infinity };
  let x = 0;
  for (const ch of text) {
    const g = glyph(ch);
    if (ch !== ' ') {
      box.left = Math.min(box.left, x + g.left);
      box.right = Math.max(box.right, x + g.right);
      box.top = Math.max(box.top, g.top);
      box.bottom = Math.min(box.bottom, g.bottom);
    }
    x += g.advance;
  }
  const { top, bottom } = [...text].some(isHan) ? HAN : box;
  return { text, left: box.left, width: box.right - box.left, top, height: top - bottom };
}

/** 几行叠在一起，各行拉到等宽。heights 和 gap 都以这个宽度为 1 */
function stackRows(rows) {
  const heights = rows.map((r) => r.height / r.width);
  const gap = ROW_GAP * Math.min(...heights);
  const height = heights.reduce((a, b) => a + b, 0) + gap * (rows.length - 1);
  return { kind: 'rows', rows, heights, gap, aspect: 1 / height };
}

/** 所有断行方式。mask 的第 i 位表示第 i 段后面要不要换行 */
function lineBreaks(segments) {
  const all = [];
  for (let mask = 0; mask < 1 << (segments.length - 1); mask++) {
    const rows = [segments[0]];
    segments.slice(1).forEach((segment, i) => {
      if ((mask >> i) & 1) rows.push(segment);
      else rows[rows.length - 1] += segment;
    });
    if (rows.length <= MAX_ROWS) all.push(rows);
  }
  return all;
}

function evenEnough(rows) {
  const widths = rows.map((r) => r.width);
  return Math.max(...widths) / Math.min(...widths) <= MAX_WIDTH_RATIO;
}

function column(chars) {
  const glyphs = chars.map((ch) => {
    const { left, right } = glyph(ch);
    return { text: ch, middle: (left + right) / 2 };
  });
  return { kind: 'column', glyphs, aspect: HAN.width / (HAN_HEIGHT + COLUMN_PITCH * (chars.length - 1)) };
}

function plainForms({ word, seg }) {
  const forms = lineBreaks(seg).map((rows) => rows.map(measureRow)).filter(evenEnough).map(stackRows);
  const chars = [...word];
  if (chars.length >= MIN_COLUMN && chars.every(isHan)) forms.push(column(chars));
  if (/^[A-Za-z]+$/.test(word)) {
    const row = measureRow(word);
    forms.push({ kind: 'rotated', row, aspect: row.height / row.width });
  }
  return forms;
}

// 未证实的词要带标签：标签在下面，或在右边
function taggedForms({ word }) {
  const row = measureRow(word);
  const height = row.height / row.width;
  const gap = TAG.gapBelow / row.width;
  const tagHeight = TAG.height / row.width;
  return [
    { kind: 'tagBelow', row, height, gap, tagHeight, aspect: 1 / (height + gap + tagHeight) },
    { kind: 'tagRight', row, tagLeft: row.width + TAG.gapRight, aspect: (row.width + TAG.gapRight + TAG.width) / row.height },
  ];
}

function buildWord(item) {
  const { id, tier, topic, status, word } = item;
  const row = measureRow(word);
  const unverified = status === UNVERIFIED;
  const height = unverified ? HAN_HEIGHT + (TAG.gapBelow + TAG.height) : row.height;
  return {
    id, tier, topic, unverified,
    related: status === RELATED,
    direct: status === DIRECT,
    ink: row.width * height,
    forms: unverified ? taggedForms(item) : plainForms(item),
  };
}

/** 下标就是词的 id，0 是大标题 */
export function buildWords(items) {
  const title = { id: 0, tier: 0, topic: 0, direct: true, ink: 0, forms: [stackRows(TITLE_ROWS.map(measureRow))] };
  return [title, ...items.map(buildWord)];
}
