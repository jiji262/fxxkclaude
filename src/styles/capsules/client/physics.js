// 胶囊的物理世界。matter.min.js 是普通脚本，先于模块加载，挂在 window 上。
// 这里的数值和运算顺序决定每粒胶囊落在哪，改动任何一个都要重新挑种子（见 seeds.js）。
import { upright } from './inspect.js';

const { Bodies, Body, Composite, Constraint, Engine } = window.Matter;

export const STEP = 1000 / 60;
export const CALM_SPEED = 0.1;
export const CALM_STEPS = 24;
/** 静止时重力很小，堆底才不会被压扁 */
export const REST_GRAVITY = 0.12;
/** 低于这个速度算停着，高于它算在飞 */
export const FALL_SPEED = 1.1;

const LIVE_GRAVITY = 1;
const GRAVITY_DECAY = 0.987;
const FALL_GRAVITY = 1.35;
const FORCE_SCALE = 0.001;
const MAX_SPEED = 46;
const SPIN_WEIGHT = 60;

const SOLVER = { positionIterations: 12, velocityIterations: 8, constraintIterations: 4 };
const PILL = { friction: 0.03, frictionStatic: 0.1, frictionAir: 0.012, restitution: 0.1, slop: 0.02, density: 0.001 };
const WALL = { isStatic: true, friction: 0.12, slop: 0.02 };
const HOOK = { length: 0, stiffness: 0.16, damping: 0.08 };

const WALL_THICKNESS = 600;
// 胶囊从容器上方落下，两侧的墙要高出容器一大截
const WALL_EXTRA = 5000;
const WALL_RAISE = 2000;

const CAP_SEGMENTS = 7;
const SKIN = 1.5;
const SIDE_ROOM = 0.14;

// 回正：偏得越多拉得越用力，超过 LEAN 再加几倍
const UPRIGHT = 0.003;
const LEAN = 0.36;
const LEAN_PUSH = 3;
const SPIN_DAMP = 0.1;

function pillVertices({ w, h }) {
  const r = h / 2 + SKIN;
  const reach = Math.max(0, w / 2 - h / 2);
  const points = [];
  for (const side of [1, -1]) {
    for (let i = 0; i <= CAP_SEGMENTS; i++) {
      const a = side * (-Math.PI / 2) + (Math.PI * i) / CAP_SEGMENTS;
      points.push({ x: side * reach + Math.cos(a) * r, y: Math.sin(a) * r });
    }
  }
  return points;
}

function makePill(size, pose) {
  const body = Bodies.fromVertices(pose.x, pose.y, [pillVertices(size)], { ...PILL });
  Body.setAngle(body, pose.a);
  // 每粒各有一个想停在的小角度，整堆才不会排得像书架
  body.rest = pose.rest;
  return body;
}

/** 倾斜后外接矩形比胶囊本身宽一点，两侧留出这点余量 */
const sideRoom = (sizes) => Math.max(...sizes.map((s) => s.h)) * SIDE_ROOM;

/** 建三面墙，把胶囊按给定姿态放进去 */
export function makeWorld(sizes, poses, { W, H }) {
  const engine = Engine.create({ ...SOLVER });
  engine.gravity.y = REST_GRAVITY;
  const t = WALL_THICKNESS;
  const side = sideRoom(sizes);
  const wallY = H / 2 - WALL_RAISE;
  Composite.add(engine.world, [
    Bodies.rectangle(W / 2, H + t / 2, W + 2 * t, t, { ...WALL }),
    Bodies.rectangle(side - t / 2, wallY, t, H + WALL_EXTRA, { ...WALL }),
    Bodies.rectangle(W - side + t / 2, wallY, t, H + WALL_EXTRA, { ...WALL }),
  ]);
  const bodies = poses.map((pose, i) => makePill(sizes[i], pose));
  Composite.add(engine.world, bodies);
  return { engine, bodies };
}

function steer(body) {
  const off = upright(body.angle);
  const pull = (body.rest - off) * UPRIGHT * (Math.abs(off) > LEAN ? LEAN_PUSH : 1);
  Body.setAngularVelocity(body, body.angularVelocity * (1 - SPIN_DAMP) + pull);
  // 在飞的才加足重力，手感不飘
  if (body.speed > FALL_SPEED) body.force.y += body.mass * FALL_GRAVITY * FORCE_SCALE;
  if (body.speed > MAX_SPEED) {
    const k = MAX_SPEED / body.speed;
    Body.setVelocity(body, { x: body.velocity.x * k, y: body.velocity.y * k });
  }
}

/** 走一步，返回全场最快的速度，用来判断是否静止 */
export function stepWorld({ engine, bodies }) {
  bodies.forEach(steer);
  Engine.update(engine, STEP);
  return bodies.reduce((top, b) => Math.max(top, b.speed, b.angularSpeed * SPIN_WEIGHT), 0);
}

/** 拿着胶囊时重力大一点，松手后慢慢回到静止重力 */
export function easeGravity({ engine }, held) {
  engine.gravity.y = held ? LIVE_GRAVITY : Math.max(REST_GRAVITY, engine.gravity.y * GRAVITY_DECAY);
}

export function nudgeSideways(body, dx) {
  Body.setVelocity(body, { x: body.velocity.x + dx, y: body.velocity.y });
}

/** 用一根很短的弹簧把胶囊挂在指针上，挂点就是按下的位置 */
export function attachHook({ engine }, body, point) {
  const pointB = { x: point.x - body.position.x, y: point.y - body.position.y };
  const hook = Constraint.create({ ...HOOK, pointA: point, bodyB: body, pointB });
  Composite.add(engine.world, hook);
  return {
    move: (to) => { hook.pointA = to; },
    remove: () => Composite.remove(engine.world, hook),
  };
}

export const readPoses = (bodies) => bodies.map((b) => ({ x: b.position.x, y: b.position.y, a: b.angle, rest: b.rest }));
