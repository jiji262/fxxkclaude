// 带种子的随机数（mulberry32）：同一个种子、同样的步数，得到同样的版面
const SEED_STEP = 7919;
const SEED_OFFSET = 13;
const INCREMENT = 0x6D2B79F5;
const UINT32 = 2 ** 32;

/** @returns {() => number} 每次调用给出 [0, 1) 里的一个数 */
export function createRandom(seed) {
  let state = seed * SEED_STEP + SEED_OFFSET;
  return () => {
    state = (state + INCREMENT) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / UINT32;
  };
}
