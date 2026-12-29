// 终态检查：把每粒胶囊看成「一根线段加半径」，量倾角、重叠、出界和最高点
const LIMIT = { angle: (25 * Math.PI) / 180, overlap: 0.6 };

/** 把任意角度折回 -π 到 π，0 表示字是正的 */
export const upright = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

function spineOf({ w, h }, pose) {
  const reach = Math.max(0, w / 2 - h / 2);
  const dx = Math.cos(pose.a) * reach;
  const dy = Math.sin(pose.a) * reach;
  return [{ x: pose.x - dx, y: pose.y - dy }, { x: pose.x + dx, y: pose.y + dy }];
}

function pointToSegment(p, [a, b]) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const squared = dx * dx + dy * dy;
  const t = squared ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / squared)) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}

function segmentsCross([a, b], [c, d]) {
  const side = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
}

function segmentGap(s, t) {
  if (segmentsCross(s, t)) return 0;
  return Math.min(pointToSegment(s[0], t), pointToSegment(s[1], t), pointToSegment(t[0], s), pointToSegment(t[1], s));
}

function worstOverlap(pills) {
  let worst = 0;
  pills.forEach((a, i) => {
    for (const b of pills.slice(i + 1)) worst = Math.max(worst, a.r + b.r - segmentGap(a.spine, b.spine));
  });
  return worst;
}

/**
 * @param {{w: number, h: number}[]} sizes
 * @param {{x: number, y: number, a: number}[]} poses 胶囊中心和角度，与 sizes 一一对应
 * @param {{W: number, H: number}} box 容器的宽和高
 * @returns {{overlap: number, out: number, top: number, tilt: number, ok: boolean}} 长度是像素，角度是弧度
 */
export function inspectPile(sizes, poses, { W, H }) {
  const pills = poses.map((pose, i) => ({ spine: spineOf(sizes[i], pose), r: sizes[i].h / 2 }));
  const overlap = worstOverlap(pills);
  const tilt = Math.max(...poses.map((pose) => Math.abs(upright(pose.a))));
  let top = H;
  let out = 0;
  for (const { spine, r } of pills) {
    for (const end of spine) {
      top = Math.min(top, end.y - r);
      out = Math.max(out, r - end.x, end.x + r - W, end.y + r - H);
    }
  }
  return { overlap, out, top, tilt, ok: tilt <= LIMIT.angle && overlap <= LIMIT.overlap && out <= LIMIT.overlap };
}
