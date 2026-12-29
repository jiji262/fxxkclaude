// 实时物理：有人拿起胶囊时才启动，静下来就停，平时不占 CPU
import { CALM_SPEED, CALM_STEPS, STEP, attachHook, easeGravity, makeWorld, readPoses, stepWorld } from './physics.js';

// 页面卡顿后最多补这么多步，不然会越追越卡
const MAX_CATCH_UP = STEP * 4;
// 松手越久，「算静止」的门槛越宽，保证几秒内一定停机
const LOOSEN_STEPS = 90;
const GIVE_UP_STEPS = 420;

export class LivePile {
  constructor(sizes, poses, box) {
    this.box = box;
    this.world = makeWorld(sizes, poses, box);
    this.held = false;
    this.last = 0;
    this.debt = 0;
    this.stir();
  }

  /** 又被碰了一下，重新开始数静止的步数 */
  stir() {
    this.calm = 0;
    this.free = 0;
  }

  /** 走到启动后的第 ms 毫秒，返回当前姿态 */
  advance(ms) {
    this.debt = Math.min(MAX_CATCH_UP, this.debt + ms - this.last);
    this.last = ms;
    while (this.debt >= STEP) {
      this.debt -= STEP;
      this.step();
    }
    return readPoses(this.world.bodies);
  }

  step() {
    easeGravity(this.world, this.held);
    this.free = this.held ? 0 : this.free + 1;
    const limit = CALM_SPEED * 2 * (1 + (this.free / LOOSEN_STEPS) ** 2);
    const still = stepWorld(this.world) < limit;
    this.calm = still && !this.held ? this.calm + 1 : 0;
  }

  get settled() {
    return this.calm >= CALM_STEPS;
  }

  get overdue() {
    return this.free > GIVE_UP_STEPS;
  }

  /** 拿起第 index 粒，返回 { move, drop } */
  grab(index, point) {
    const { W, H } = this.box;
    const hook = attachHook(this.world, this.world.bodies[index], point);
    this.held = true;
    return {
      move: ({ x, y }) => hook.move({ x: Math.max(0, Math.min(W, x)), y: Math.max(0, Math.min(H, y)) }),
      drop: () => {
        hook.remove();
        this.held = false;
      },
    };
  }
}
