// 落位：把每个词按选好的排法画进格子，算出每行字的位置和横竖缩放。
import { MAX_STRETCH } from './cost.mjs';
import { COLUMN_PITCH, HAN, TIER_SCALE } from './words.mjs';

const OUTLINE_INSET = 0.035; // 不是原出处的词多留一点边，空心词的描边才不会碰到邻居
const DECIMALS = 100;

export const round = (v, scale = DECIMALS) => Math.round(v * scale) / scale;

const clampStretch = (v) => Math.min(MAX_STRETCH, Math.max(1 / MAX_STRETCH, v));

// 一行字：文字、起笔点 x y、横竖两个方向的缩放、是否转 90 度
const line = (text, { x, y, scaleX, scaleY }, turned = 0) => [text, round(x), round(y), round(scaleX), round(scaleY), turned];

/** 墨迹的左上角对齐到 x y */
function placeRow(row, { x, y, scaleX, scaleY }) {
  return line(row.text, { x: x - row.left * scaleX, y: y + row.top * scaleY, scaleX, scaleY });
}

// 每种排法怎么画进 box。stretch 是横向相对纵向的拉伸，em 是排法里长度 1 在纵向对应的像素
const DRAW = {
  rows(form, { x, y, width, stretch }) {
    const em = width / stretch;
    let top = y;
    const lines = form.rows.map((row, i) => {
      const scaleX = width / row.width;
      const placed = placeRow(row, { x, y: top, scaleX, scaleY: scaleX / stretch });
      top += (form.heights[i] + form.gap) * em;
      return placed;
    });
    return { lines };
  },

  column(form, { x, y, width, stretch }) {
    const scaleX = width / HAN.width;
    const scaleY = scaleX / stretch;
    const lines = form.glyphs.map(({ text, middle }, i) => line(text, {
      x: x + width / 2 - middle * scaleX, y: y + (HAN.top + COLUMN_PITCH * i) * scaleY, scaleX, scaleY,
    }));
    return { lines };
  },

  rotated({ row }, { x, y, width, height }) {
    const scaleX = height / row.width;
    const scaleY = width / row.height;
    return { lines: [line(row.text, { x: x + width - row.top * scaleY, y: y - row.left * scaleX, scaleX, scaleY }, 1)] };
  },

  tagBelow(form, { x, y, width, stretch }) {
    const em = width / stretch;
    const scaleX = width / form.row.width;
    const tag = [x, y + (form.height + form.gap) * em, width, form.tagHeight * em];
    return { lines: [placeRow(form.row, { x, y, scaleX, scaleY: scaleX / stretch })], tag };
  },

  tagRight(form, { x, y, width, height, stretch }) {
    const scaleY = height / form.row.height;
    const scaleX = scaleY * stretch;
    const offset = form.tagLeft * scaleX;
    return { lines: [placeRow(form.row, { x, y, scaleX, scaleY })], tag: [x + offset, y, width - offset, height] };
  },
};

/** 在格子里放得下的最大的框，居中 */
function fitBox(cell, aspect) {
  const stretch = clampStretch(cell.width / cell.height / aspect);
  const ratio = aspect * stretch;
  let width = cell.width;
  let height = cell.width / ratio;
  if (height > cell.height) {
    height = cell.height;
    width = cell.height * ratio;
  }
  return { x: cell.x + (cell.width - width) / 2, y: cell.y + (cell.height - height) / 2, width, height, stretch };
}

/** @returns {object[]} 版面要用的 c（格子）、l（每行字）、tag（标签），和统计要用的数 */
export function placeWords({ words, cells, best, unit }) {
  return words.map((word) => {
    const { id } = word;
    const form = word.forms[best[id]];
    const [x, y, width, height] = [cells.x[id], cells.y[id], cells.width[id], cells.height[id]];
    const inset = cells.frame.gap / 2 + (word.direct ? 0 : unit * TIER_SCALE[word.tier] * OUTLINE_INSET);
    const inner = { x: x + inset, y: y + inset, width: width - 2 * inset, height: height - 2 * inset };
    const box = fitBox(inner, form.aspect);
    const { lines, tag } = DRAW[form.kind](form, box);
    return {
      c: [x, y, width, height].map((v) => round(v)),
      l: lines,
      tag: tag?.map((v) => round(v)),
      kind: form.kind,
      fill: (box.width * box.height) / (inner.width * inner.height),
      stretch: Math.max(box.stretch, 1 / box.stretch),
      size: Math.sqrt((box.width * box.height) / (word.ink || 1)),
    };
  });
}
