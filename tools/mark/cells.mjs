// 由切分树算出每个词的格子。退火每一步都要重算，所以坐标放在预先分配好的数组里。
const MIN_CONTACT = 12; // 两格共用的边至少这么长才算挨着
const SLACK = 1; // 浮点误差的余量

export class Cells {
  constructor({ tree, areas, frame }) {
    this.tree = tree;
    this.areas = areas;
    this.frame = frame;
    this.order = new Int16Array(tree.size); // 从根往下逐层排开的节点
    this.area = new Float64Array(tree.size);
    this.x = new Float64Array(tree.size);
    this.y = new Float64Array(tree.size);
    this.width = new Float64Array(tree.size);
    this.height = new Float64Array(tree.size);
  }

  update() {
    this.sortNodes();
    this.sumAreas();
    const { frame, order, tree } = this;
    this.x[tree.root] = frame.padX;
    this.y[tree.root] = frame.padY;
    this.width[tree.root] = frame.width - 2 * frame.padX;
    this.height[tree.root] = frame.height - 2 * frame.padY;
    for (let i = 0; i < order.length; i++) if (order[i] >= tree.count) this.split(order[i]);
  }

  sortNodes() {
    const { order, tree } = this;
    let end = 0;
    order[end++] = tree.root;
    for (let i = 0; i < end; i++) {
      const v = order[i];
      if (v < tree.count) continue;
      order[end++] = tree.left[v];
      order[end++] = tree.right[v];
    }
  }

  sumAreas() {
    const { area, areas, order, tree } = this;
    for (let i = order.length - 1; i >= 0; i--) {
      const v = order[i];
      area[v] = v < tree.count ? areas[v] * tree.weight[v] : area[tree.left[v]] + area[tree.right[v]];
    }
  }

  /** 按面积比例把一格分给两个子节点 */
  split(v) {
    const { area, x, y, width, height, tree } = this;
    const a = tree.left[v];
    const b = tree.right[v];
    const share = area[a] / area[v];
    x[a] = x[b] = x[v];
    y[a] = y[b] = y[v];
    width[a] = width[b] = width[v];
    height[a] = height[b] = height[v];
    if (tree.stacked[v]) {
      height[a] = height[v] * share;
      height[b] = height[v] - height[a];
      y[b] = y[v] + height[a];
    } else {
      width[a] = width[v] * share;
      width[b] = width[v] - width[a];
      x[b] = x[v] + width[a];
    }
  }

  areAdjacent(i, j) {
    const { x, y, width, height } = this;
    const overlapX = Math.min(x[i] + width[i], x[j] + width[j]) - Math.max(x[i], x[j]);
    const overlapY = Math.min(y[i] + height[i], y[j] + height[j]) - Math.max(y[i], y[j]);
    return overlapX > -SLACK && overlapY > -SLACK && overlapX + overlapY > MIN_CONTACT;
  }
}
