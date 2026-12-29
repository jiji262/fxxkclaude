// 切分树：画布不断一分为二，叶子就是词的格子。
// 0 到 count-1 是叶子（0 是大标题），之后是分割点。每个分割点左右分，或者上下分（stacked）。
const TITLE = 0;
const NONE = -1;

const WORD_WEIGHT = { min: 0.8, max: 1.25, spread: 0.25 };
const UNVERIFIED_MIN_WEIGHT = 1.1; // 它带着标签，格子再小标签就看不清了
const TITLE_WEIGHT = { min: 0.85, max: 1.2, spread: 0.08 };

const clamp = (v, { min, max }) => Math.min(max, Math.max(min, v));

export class LayoutTree {
  /** @param {{words: object[], titleOnTop?: boolean, random: () => number}} input */
  constructor({ words, titleOnTop = false, random }) {
    this.random = random;
    this.count = words.length;
    this.size = 2 * this.count - 1;
    this.left = new Int16Array(this.size);
    this.right = new Int16Array(this.size);
    this.stacked = new Uint8Array(this.size);
    this.parent = new Int16Array(this.size).fill(NONE);
    this.weight = new Float64Array(this.count).fill(1); // 面积相对应得面积的倍数
    this.weightRange = words.map((w) => (w.unverified ? { ...WORD_WEIGHT, min: UNVERIFIED_MIN_WEIGHT } : WORD_WEIGHT));
    this.weightRange[TITLE] = TITLE_WEIGHT;
    this.grow(titleOnTop);
  }

  /** 随机两两合并出初始的树，最后并上标题，它就固定在左上角 */
  grow(titleOnTop) {
    const pool = Array.from({ length: this.count - 1 }, (_, i) => i + 1);
    const take = () => pool.splice(this.pick(pool.length), 1)[0];
    let id = this.count;
    while (pool.length > 1) {
      this.join(id, take(), take());
      this.stacked[id] = this.random() < 0.5;
      pool.push(id++);
    }
    this.join(id, TITLE, pool[0]);
    this.stacked[id] = titleOnTop;
    this.root = id;
  }

  join(id, left, right) {
    this.left[id] = left;
    this.right[id] = right;
    this.parent[left] = id;
    this.parent[right] = id;
  }

  pick(count) {
    return (this.random() * count) | 0;
  }

  // 标题以外的任意节点
  pickNode() {
    return 1 + this.pick(this.size - 1);
  }

  pickSplit() {
    return this.count + this.pick(this.count - 1);
  }

  isInside(node, ancestor) {
    for (let v = node; v >= 0; v = this.parent[v]) if (v === ancestor) return true;
    return false;
  }

  replaceChild(parent, from, to) {
    if (this.left[parent] === from) this.left[parent] = to;
    else this.right[parent] = to;
    this.parent[to] = parent;
  }

  /** 把 from 所在的位置让给 to，from 可以是根 */
  replace(from, to) {
    if (from === this.root) {
      this.root = to;
      this.parent[to] = NONE;
    } else {
      this.replaceChild(this.parent[from], from, to);
    }
  }

  /** 随机改一处。返回 false 表示抽到的改法不成立，树没有变 */
  mutate() {
    const roll = this.random();
    return MOVES.find(([upTo]) => roll < upTo)[1](this);
  }

  createSnapshot() {
    const { left, right, stacked, parent, weight, root } = this;
    return { left: left.slice(), right: right.slice(), stacked: stacked.slice(), parent: parent.slice(), weight: weight.slice(), root };
  }

  saveTo(snapshot) {
    copy(this, snapshot);
  }

  restore(snapshot) {
    copy(snapshot, this);
  }
}

function copy(from, to) {
  to.left.set(from.left);
  to.right.set(from.right);
  to.stacked.set(from.stacked);
  to.parent.set(from.parent);
  to.weight.set(from.weight);
  to.root = from.root;
}

function scaleWeight(tree, leaf) {
  const range = tree.weightRange[leaf];
  tree.weight[leaf] = clamp(tree.weight[leaf] * Math.exp((tree.random() - 0.5) * range.spread), range);
  return true;
}

const resizeWord = (tree) => scaleWeight(tree, 1 + tree.pick(tree.count - 1));
const resizeTitle = (tree) => scaleWeight(tree, TITLE);

function turnSplit(tree) {
  tree.stacked[tree.pickSplit()] ^= 1;
  return true;
}

function swapSides(tree) {
  const v = tree.pickSplit();
  if (tree.isInside(TITLE, v)) return false;
  [tree.left[v], tree.right[v]] = [tree.right[v], tree.left[v]];
  return true;
}

function swapBranches(tree) {
  const a = tree.pickNode();
  const b = tree.pickNode();
  if (tree.isInside(a, b) || tree.isInside(b, a)) return false;
  if (tree.isInside(TITLE, a) || tree.isInside(TITLE, b)) return false;
  const [parentA, parentB] = [tree.parent[a], tree.parent[b]];
  if (parentA === parentB) return false;
  tree.replaceChild(parentA, a, b);
  tree.replaceChild(parentB, b, a);
  return true;
}

// 剪下一枝，连同它的分割点一起接到另一处
function regraft(tree) {
  const branch = tree.pickNode();
  const target = tree.pick(tree.size);
  if (tree.isInside(TITLE, branch) || tree.isInside(target, branch)) return false;
  const split = tree.parent[branch];
  if (target === split) return false;
  tree.replace(split, tree.left[split] === branch ? tree.right[split] : tree.left[split]);
  tree.replace(target, split);
  const targetFirst = tree.isInside(TITLE, target) || tree.random() < 0.5;
  if (targetFirst) tree.join(split, target, branch);
  else tree.join(split, branch, target);
  tree.stacked[split] = tree.random() < 0.5;
  return true;
}

// 每种改法和它的累计概率
const MOVES = [
  [0.3, resizeWord],
  [0.34, resizeTitle],
  [0.46, turnSplit],
  [0.54, swapSides],
  [0.78, swapBranches],
  [1, regraft],
];
