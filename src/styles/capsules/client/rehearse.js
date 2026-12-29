// 预演：给一个种子，算出胶囊从落下到停稳的每一帧。同样的种子和尺寸永远得到同样的结果。
import { inspectPile, upright } from './inspect.js';
import { CALM_SPEED, CALM_STEPS, FALL_SPEED, REST_GRAVITY, makeWorld, nudgeSideways, readPoses, stepWorld } from './physics.js';

const MAX_STEPS = 900;
// 压实阶段另用一串随机数，免得改了出生位置连带改了晃法
const SHAKE_SEED_OFFSET = 77;

// 先加重力压实、轻轻晃，再慢慢松到静止重力
const PRESS = { gravity: 0.8, steps: 400, shake: 1, shakeUntil: 0.8 };

// 出生位置：在容器上方一排排摆开，间距、高低和角度都随机
const SPAWN = { bottom: -20, rowGap: 14, edge: 8, minGap: 8, gapSpread: 0.05, indent: 6, indentSpread: 0.08, lift: 16, spin: 0.7 };
const REST_TILT = 0.27;

/** 可重复的随机数（mulberry32），返回 0 到 1 */
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(list, rand) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// rand() 的调用次序也是结果的一部分，不要调换
function spawnPoses(sizes, W, rand) {
  const poses = new Array(sizes.length);
  let x = 0;
  let base = SPAWN.bottom;
  let rowHeight = 0;
  for (const i of shuffled([...sizes.keys()], rand)) {
    const { w, h } = sizes[i];
    const gap = SPAWN.minGap + rand() * W * SPAWN.gapSpread;
    if (x + gap + w > W - SPAWN.edge) {
      x = 0;
      base -= rowHeight + SPAWN.rowGap;
      rowHeight = 0;
    }
    x += x === 0 ? rand() * W * SPAWN.indentSpread + SPAWN.indent : gap;
    x = Math.min(x, W - w - SPAWN.indent);
    poses[i] = {
      x: x + w / 2,
      y: base - h / 2 - rand() * SPAWN.lift,
      a: (rand() - 0.5) * SPAWN.spin,
      rest: (rand() - 0.5) * 2 * REST_TILT,
    };
    x += w;
    rowHeight = Math.max(rowHeight, h + SPAWN.lift);
  }
  return poses;
}

function press({ engine, bodies }, step, rand) {
  const t = Math.min(1, step / PRESS.steps);
  engine.gravity.y = PRESS.gravity + (REST_GRAVITY - PRESS.gravity) * t ** 3;
  if (t >= PRESS.shakeUntil) return;
  for (const body of bodies) {
    if (body.speed < FALL_SPEED) nudgeSideways(body, (rand() - 0.5) * PRESS.shake);
  }
}

/**
 * @param {{w: number, h: number}[]} sizes
 * @param {{W: number, H: number}} box
 * @param {number} seed
 * @returns {{seed: number, frames: object[][], poses: object[], report: object}} poses 是终态，report 见 inspectPile
 */
export function rehearse(sizes, box, seed) {
  const rand = seededRandom(seed + SHAKE_SEED_OFFSET);
  const world = makeWorld(sizes, spawnPoses(sizes, box.W, seededRandom(seed)), box);
  const frames = [readPoses(world.bodies)];
  let calm = 0;
  while (frames.length < MAX_STEPS && calm < CALM_STEPS) {
    press(world, frames.length, rand);
    calm = stepWorld(world) < CALM_SPEED ? calm + 1 : 0;
    frames.push(readPoses(world.bodies));
  }
  const poses = frames.at(-1).map((p) => ({ ...p, a: upright(p.a) }));
  return { seed, frames, poses, report: inspectPile(sizes, poses, box) };
}
