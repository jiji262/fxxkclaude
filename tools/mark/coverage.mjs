// 每一格有多大比例落在大问号里。用积分图，查询只要四次读数。
import { questionMark } from '../../src/styles/mark/shape.mjs';

const PIXEL_CENTER = 0.5;

function isInPolygon(points, x, y) {
  let inside = false;
  let [px, py] = points.at(-1);
  for (const [qx, qy] of points) {
    if (qy > y !== py > y && x < ((px - qx) * (y - qy)) / (py - qy) + qx) inside = !inside;
    [px, py] = [qx, qy];
  }
  return inside;
}

export class MarkCoverage {
  constructor(frame, mark) {
    this.frame = frame;
    this.stride = frame.width + 1;
    this.sums = new Float64Array(this.stride * (frame.height + 1));
    const { outline, dot: [cx, cy, radius] } = questionMark(mark);
    const isInside = (x, y) => (x - cx) ** 2 + (y - cy) ** 2 < radius ** 2 || isInPolygon(outline, x, y);
    for (let y = 0; y < frame.height; y++) this.fillRow(y, isInside);
  }

  fillRow(y, isInside) {
    const { stride, sums } = this;
    let row = 0;
    for (let x = 0; x < this.frame.width; x++) {
      if (isInside(x + PIXEL_CENTER, y + PIXEL_CENTER)) row++;
      sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1] + row;
    }
  }

  /** 第 v 格落在问号里的面积比例 */
  share(cells, v) {
    const { frame, stride, sums } = this;
    const left = cells.x[v] | 0;
    const top = cells.y[v] | 0;
    const right = Math.min(frame.width, Math.round(cells.x[v] + cells.width[v]));
    const bottom = Math.min(frame.height, Math.round(cells.y[v] + cells.height[v]));
    const covered = sums[bottom * stride + right] - sums[top * stride + right] - sums[bottom * stride + left] + sums[top * stride + left];
    return covered / ((right - left) * (bottom - top) || 1);
  }
}
