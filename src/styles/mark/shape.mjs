// 大问号的轮廓：一段粗弧线，接一根收回正中的竖笔，再加一个圆点。
// 自己画而不用字体里的问号，是因为要当窗口用，笔画得足够粗。
const ARC = { from: 192, to: 405, step: 3 };
const STEM_STEP = 0.05;
const DOT = 0.122;
const DOT_GAP = 0.05;

const round = (v) => Math.round(v * 10) / 10;

function centerline({ cx, top, height, stroke, bowl }) {
  const radius = bowl * height;
  const cy = top + radius + (stroke * height) / 2;
  const points = [];
  for (let deg = ARC.from; deg <= ARC.to; deg += ARC.step) {
    const a = (deg * Math.PI) / 180;
    points.push([cx + radius * Math.cos(a), cy + radius * Math.sin(a)]);
  }
  const start = points.at(-1);
  const end = [cx, cy + radius * 1.62];
  const pull = radius * 0.42;
  const c1 = [start[0] - pull * 0.707, start[1] + pull * 0.707];
  const c2 = [end[0], end[1] - pull * 1.1];
  for (let t = STEM_STEP; t <= 1.001; t += STEM_STEP) {
    const u = 1 - t;
    points.push([0, 1].map((k) => u ** 3 * start[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t ** 3 * end[k]));
  }
  points.push([cx, top + height - 2 * DOT * height - DOT_GAP * height]);
  return points;
}

/**
 * @param {{cx: number, top: number, height: number, stroke: number, bowl: number}} mark
 *   stroke 是笔画粗细、bowl 是弧线半径，都相对于高度
 * @returns {{outline: number[][], dot: number[]}} 笔画的多边形，和圆点的 [圆心 x, 圆心 y, 半径]
 */
export function questionMark(mark) {
  const half = (mark.stroke * mark.height) / 2;
  const points = centerline(mark);
  const [left, right] = [[], []];
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [tx, ty] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    left.push([round(p[0] + ty * half), round(p[1] - tx * half)]);
    right.push([round(p[0] - ty * half), round(p[1] + tx * half)]);
  });
  const radius = DOT * mark.height;
  return { outline: left.concat(right.reverse()), dot: [mark.cx, mark.top + mark.height - radius, radius] };
}

export function toPath({ outline, dot: [x, y, r] }) {
  const [left, top, radius, width] = [x - r, y, r, 2 * r].map(round);
  const arc = (dx) => `a${radius} ${radius} 0 1 1 ${dx} 0`;
  return `M${outline.map((p) => p.join(' ')).join('L')}ZM${left} ${top}${arc(width)}${arc(-width)}Z`;
}
