// 胶囊的字号：五档，随容器宽度在几个断点之间线性变化
const STOPS = [
  { width: 320, px: [12, 13, 15, 18, 21] },
  { width: 390, px: [13, 15.2, 18, 22.5, 28.5] },
  { width: 728, px: [16, 18, 22, 28, 35] },
  { width: 1440, px: [19, 23, 29, 37, 48] },
  { width: 1920, px: [22, 28, 36, 46, 60] },
];
const MIN_PX = 13;

// 目标是让胶囊总面积占满标题以下空间的这个比例；窄屏缝隙多，要留得更松
const FILL = 0.775;
const FILL_NARROW = 0.745;
const NARROW = 560;
// 字号只在这个范围里跟着面积调，免得和版面其他字脱节
const MIN_SCALE = 0.86;
const MAX_SCALE = 1.14;

/** 第 i 项是第 i + 1 档的字号 */
export function tierSizes(width, scale) {
  const w = Math.max(STOPS[0].width, Math.min(STOPS.at(-1).width, width));
  const k = Math.max(1, STOPS.findIndex((stop) => stop.width >= w));
  const [from, to] = [STOPS[k - 1], STOPS[k]];
  const t = (w - from.width) / (to.width - from.width);
  return from.px.map((px, i) => Math.max(MIN_PX, (px + (to.px[i] - px) * t) * scale));
}

/** @param {number} area 字号不缩放时胶囊的总面积 */
export function fillScale({ width, room, area }) {
  const fill = width < NARROW ? FILL_NARROW : FILL;
  return Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.sqrt((room * width * fill) / area)));
}
