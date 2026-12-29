// 把 layouts.json 里求解好的版面写成 CSS：每档宽度一段媒体查询，给出网格位置、词的字号和配色
import fs from 'node:fs';
import { UNVERIFIED } from '../../data.mjs';
import { blockColors, INK, LEAD_GROUND, TITLE_GROUND, topicColors } from './palette.mjs';

const LAYOUTS = new URL('layouts.json', import.meta.url);
const { fontSafety, headings, words, breakpoints } = JSON.parse(fs.readFileSync(LAYOUTS, 'utf8'));

// 未证实的词，字号是其余最小的词的九成
const UNVERIFIED_RATIO = 0.9;
// 相邻两段媒体查询之间留的缝，小于任何设备的像素步长
const MEDIA_GAP = 0.02;

const decimal = (value) => String(Number(value.toFixed(3)));
// 词的墨迹宽是几个字宽，块宽除以它就是撑满时的字号；略放宽一点，免得取整后顶出边
const fitEm = (inkWidth) => inkWidth / fontSafety;
const gridArea = ([row, column, rowSpan, columnSpan]) => `grid-area:${row}/${column}/span ${rowSpan}/span ${columnSpan}`;

const keyOf = (item) => item.seg.join('|');
const variantsOf = (item) => words[keyOf(item)];

/** 版面按句子的次序存。词、断点或次序变了却没重排，块的大小就会张冠李戴 */
function assertSolvedFor(items) {
  const solved = Object.keys(words);
  const wrong = Array.from({ length: Math.max(solved.length, items.length) }, (_, i) => i)
    .find((i) => !items[i] || solved[i] !== keyOf(items[i]));
  if (wrong === undefined) return;
  throw new Error(`撞色墙的版面和第 ${wrong + 1} 句对不上（版面里是「${solved[wrong] ?? '无'}」）。`
    + '请依次重跑 node tools/wall/measure.mjs、python3 tools/wall/layout.py、python3 tools/wall/colors.py');
}

function contentWidth(breakpoint, [, , , columnSpan]) {
  return (columnSpan * breakpoint.designWidth) / breakpoint.columns - 2 * breakpoint.padX;
}

// 这种断法里最大的一行有多大：越短的行撑满后字越大
const largestSize = (lines, content) => content / fitEm(Math.min(...lines.map((line) => line.width)));

// 每行单独撑满块宽
function fillBlock(item, block) {
  return variantsOf(item)[block.variant].map((line) => ({ ...line, em: fitEm(line.width) }));
}

// 未证实的词不撑满：不管块有多宽，字号都压到全档最小。一行放得下就不断行。
function calmBlock(item, { content, size }) {
  const byLineCount = variantsOf(item).toSorted((a, b) => a.length - b.length);
  const fewest = byLineCount[0];
  const fits = Math.max(...fewest.map((line) => fitEm(line.width))) * size <= content;
  return (fits ? fewest : byLineCount.at(-1)).map((line) => ({ ...line, em: content / size }));
}

function smallestVerifiedSize(breakpoint, items) {
  const sizes = items.filter((item) => item.status !== UNVERIFIED).map((item) => {
    const block = breakpoint.blocks[item.id];
    return largestSize(variantsOf(item)[block.variant], contentWidth(breakpoint, block.area));
  });
  return Math.min(...sizes);
}

// 一行可能由词的几段组成。同一行各段用同样的字号；缩进只给行首，换行符只给行尾。
function lineVariables(lines) {
  let segment = 0;
  return lines.flatMap((line, k) => {
    const first = segment + 1;
    const css = [];
    for (let n = 0; n < line.segments; n += 1) {
      segment += 1;
      css.push(`--em${segment}:${decimal(line.em)}`, `--height${segment}:${decimal(line.height)}`);
      css.push(`--shift${segment}:${decimal(line.shift)}em`);
    }
    css.push(`--indent${first}:${decimal(line.indent)}em`);
    if (k < lines.length - 1) css.push(`--break${segment}:"\\a"`);
    return css;
  });
}

function blockRules(breakpoint, items) {
  const size = UNVERIFIED_RATIO * smallestVerifiedSize(breakpoint, items);
  return items.map((item) => {
    const block = breakpoint.blocks[item.id];
    const content = contentWidth(breakpoint, block.area);
    const lines = item.status === UNVERIFIED ? calmBlock(item, { content, size }) : fillBlock(item, block);
    return `#q${item.id}{${[gridArea(block.area), ...lineVariables(lines)].join(';')}}`;
  });
}

// 同主题同配色的块合写一条规则
function colorRules(breakpoint, items) {
  const groups = Object.groupBy(items, (item) => `${item.topic} ${breakpoint.blocks[item.id].tone}`);
  return Object.values(groups).map((group) => {
    const { ground, word, text, swappedText } = blockColors(group[0].topic, breakpoint.blocks[group[0].id].tone);
    const selector = group.map((item) => `#q${item.id}`).join(',');
    return `${selector}{--ground:${ground};--word:${word};--text:${text};--swapped-text:${swappedText}}`;
  });
}

function breakpointRules(breakpoint, { topics, items }) {
  const { padX, padY, footSize, leadScale, columns, textSizes } = breakpoint;
  return [
    `.stage{--pad-x:${padX}px;--pad-y:${padY}px;--foot-size:${footSize}px;--lead-scale:${leadScale}}`,
    `.wall{grid-template-columns:repeat(${columns},minmax(0,1fr))}`,
    ...textSizes.map((size, k) => `.tier${k + 1}{--text-size:${size}px}`),
    `.lead{${gridArea(breakpoint.lead)}}`,
    ...topics.map(({ id }) => `#topic${id}{${gridArea(breakpoint.spines[id])}}`),
    ...blockRules(breakpoint, items),
    ...colorRules(breakpoint, items),
  ].join('\n');
}

// 断点从宽到窄排，每档的上限是前一档的下限
function mediaQuery(breakpoint, k) {
  const limits = [];
  if (breakpoint.minWidth) limits.push(`(min-width:${breakpoint.minWidth}px)`);
  if (k > 0) limits.push(`(max-width:${breakpoints[k - 1].minWidth - MEDIA_GAP}px)`);
  return `@media ${limits.join(' and ')}`;
}

function constants(topics) {
  const variables = {
    ink: INK, 'title-ground': TITLE_GROUND, 'lead-ground': LEAD_GROUND,
    'title-em': decimal(fitEm(headings.title)), 'title-top-em': decimal(fitEm(headings.titleTop)),
    'title-bottom-em': decimal(fitEm(headings.titleBottom)), 'lead-em': decimal(fitEm(headings.lead)),
  };
  const root = Object.entries(variables).map(([name, value]) => `--${name}:${value}`).join(';');
  return [`:root{${root}}`, ...topics.map(({ id }) => `#topic${id}{color:${topicColors(id).bright}}`)].join('\n');
}

export function renderLayoutCss(data) {
  assertSolvedFor(data.items);
  const sections = breakpoints.map((breakpoint, k) => `${mediaQuery(breakpoint, k)}{\n${breakpointRules(breakpoint, data)}\n}`);
  return [constants(data.topics), ...sections].join('\n');
}
