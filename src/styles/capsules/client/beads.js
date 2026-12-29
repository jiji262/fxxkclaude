// 拔开那一下崩出来的小珠子
const COUNT = 26;
const FALL = 260;
const SIZE = { min: 10, step: 5, kinds: 4 };
const REACH = { min: 0.45, spread: 0.5 };
const TIME = { min: 900, spread: 300 };
const JITTER = 0.3;
// 往拔开的方向少飞一点，往两侧多飞一点，免得挡住纸条
const FLATTEN = { along: 0.8, across: 1.1 };

function createBead({ cx, cy }, color, size) {
  const bead = document.createElement('i');
  bead.className = 'bead';
  Object.assign(bead.style, { left: `${cx}px`, top: `${cy}px`, background: color, width: `${size}px`, height: `${size}px` });
  return bead;
}

function throwBead(bead, dx, dy) {
  const frames = [
    { transform: 'translate(-50%,-50%) scale(.3)' },
    { transform: `translate(${dx}px,${dy}px) scale(1)`, offset: 0.55, easing: 'ease-in' },
    { transform: `translate(${dx * 1.15}px,${dy + FALL}px) scale(.8)` },
  ];
  const timing = { duration: TIME.min + Math.random() * TIME.spread, easing: 'cubic-bezier(.1,.8,.3,1)' };
  bead.animate(frames, timing).finished.finally(() => bead.remove());
}

/** @param {object} geo 见 measureOpener @param {string[]} colors 胶囊两半的颜色，轮流用 */
export function burstBeads(dlg, geo, colors) {
  const [kx, ky] = geo.isWide ? [FLATTEN.along, FLATTEN.across] : [FLATTEN.across, FLATTEN.along];
  for (let i = 0; i < COUNT; i++) {
    const angle = (Math.PI * 2 * i) / COUNT + Math.random() * JITTER;
    const far = geo.bore * (REACH.min + Math.random() * REACH.spread);
    const bead = createBead(geo, colors[i % colors.length], SIZE.min + (i % SIZE.kinds) * SIZE.step);
    dlg.append(bead);
    throwBead(bead, Math.cos(angle) * far * kx, Math.sin(angle) * far * ky);
  }
}

export function clearBeads(dlg) {
  dlg.querySelectorAll('.bead').forEach((bead) => bead.remove());
}
