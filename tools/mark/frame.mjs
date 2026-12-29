// 三套画布，以及每个词在画布上应得的面积
import { TIER_SCALE } from './words.mjs';

// title 是大标题占的面积比例，gap 是相邻两个词的间隙
export const FRAMES = {
  wide: { width: 1440, height: 838, padX: 14, padY: 12, gap: 9, title: 0.185 },
  mid: { width: 728, height: 812, padX: 8, padY: 8, gap: 7, title: 0.165 },
  phone: { width: 390, height: 1250, padX: 6, padY: 8, gap: 6, title: 0.145, titleOnTop: true },
};

const MAX_UNIT = 200;
const BISECTIONS = 60;

/**
 * 找出最小一档的字号 unit，使所有格子的面积加起来刚好铺满画布。
 * 间隙算在格子里，总面积随 unit 单调增加，所以用二分。
 */
export function shareArea(frame, words) {
  const canvas = (frame.width - 2 * frame.padX) * (frame.height - 2 * frame.padY);
  const titleArea = canvas * frame.title;
  const areaOf = (word, unit) => (word.id ? (Math.sqrt(word.ink) * TIER_SCALE[word.tier] * unit + frame.gap) ** 2 : titleArea);
  let low = 1;
  let high = MAX_UNIT;
  for (let i = 0; i < BISECTIONS; i++) {
    const unit = (low + high) / 2;
    const total = words.reduce((sum, word) => sum + areaOf(word, unit), 0);
    if (total > canvas) high = unit;
    else low = unit;
  }
  return { unit: low, areas: Float64Array.from(words, (word) => areaOf(word, low)) };
}
