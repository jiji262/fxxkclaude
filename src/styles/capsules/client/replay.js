// 回放预演好的落下过程：落下那段按真实速度放，后面慢慢挤紧的部分加速收尾
import { STEP } from './physics.js';

const TOTAL_MS = 3200;
const REAL_MS = 1700;
// 所有胶囊离终点都不到这么多像素，后面的帧就不必再放
const NEAR = 1.5;

const smooth = (t) => t * t * (3 - 2 * t);

function lastMovingFrame({ frames, poses }) {
  const isFar = (p, i) => Math.hypot(p.x - poses[i].x, p.y - poses[i].y) > NEAR;
  return Math.max(0, frames.findLastIndex((frame) => frame.some(isFar)));
}

function frameAt(ms, end) {
  if (ms < REAL_MS) return Math.min(end, ms / STEP);
  const real = Math.min(end, REAL_MS / STEP);
  return real + (end - real) * smooth(Math.min(1, (ms - REAL_MS) / (TOTAL_MS - REAL_MS)));
}

/** 返回一个函数：给出已播放的毫秒数，得到这一刻的姿态；放完了返回 null */
export function createReplay(run) {
  const end = lastMovingFrame(run);
  return (ms) => {
    const at = frameAt(ms, end);
    return at < end ? run.frames[Math.floor(at)] : null;
  };
}
