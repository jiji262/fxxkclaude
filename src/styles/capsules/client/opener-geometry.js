// 拆胶囊的尺寸：放大后的胶囊多大、两半拉开多远，都由纸条的大小反推。
// 宽屏左右拔，窄屏上下拔。沿胶囊长轴的尺寸叫 length，垂直方向叫 bore。
const WIDE = 900;
/** 两半各盖住纸条边缘这么多，看起来纸还插在里面 */
export const TUCK = 40;
// 胶囊的内径比纸条宽出这么多，每边
const LIP = 26;
// 半个胶囊至少露出屏幕边缘这么多
const BLEED = 10;

const NOTE = {
  wide: { max: 700, share: 0.5 },
  narrow: { max: 560, margin: 44 },
  // 纸条高过屏幕的这个比例，就换小一号的字
  tightAt: 0.68,
};
// 半个胶囊的长度相对于 bore 的上下限，超出就不像胶囊了
const LENGTH = { wide: { min: 0.52, max: 0.98 }, narrow: { min: 0.36 } };
// 半个胶囊上的字：沿文字方向留出圆头，垂直方向不顶边
const TYPE = { wide: { cap: 0.24, height: 0.46 }, narrow: { width: 0.6, height: 0.42 } };

function sizeNote(note, { isWide, width, height }) {
  const { wide, narrow, tightAt } = NOTE;
  note.style.width = `${isWide ? Math.min(wide.max, width * wide.share) : Math.min(narrow.max, width - narrow.margin)}px`;
  note.classList.remove('tight');
  note.classList.toggle('tight', note.offsetHeight > height * tightAt);
}

function halfLength(bore, spare, isWide) {
  if (isWide) return Math.max(bore * LENGTH.wide.min, Math.min(spare, bore * LENGTH.wide.max));
  return Math.max(spare, bore * LENGTH.narrow.min);
}

/**
 * @returns {{cx: number, cy: number, isWide: boolean, bore: number, length: number, along: number, gap: number, turn: number}}
 *   along 是纸条沿长轴的尺寸，gap 是完全拉开时两半的间距，turn 是胶囊要转到的角度
 */
export function measureOpener(dlg, note) {
  const { clientWidth: width, clientHeight: height } = dlg;
  const isWide = width >= WIDE;
  sizeNote(note, { isWide, width, height });
  const { offsetWidth, offsetHeight } = note;
  const [along, across, screen] = isWide ? [offsetWidth, offsetHeight, width] : [offsetHeight, offsetWidth, height];
  const bore = across + LIP * 2;
  const spare = (screen - along) / 2 + TUCK - BLEED;
  return {
    cx: width / 2, cy: height / 2, isWide, bore, along,
    length: halfLength(bore, spare, isWide), gap: along - TUCK * 2, turn: isWide ? 0 : Math.PI / 2,
  };
}

/** 两半的字号取较小的那个。ems 是每一半的文字宽度，以字号为单位 */
export function bigFontSize({ isWide, bore, length }, ems) {
  const longest = Math.max(...ems);
  if (isWide) return Math.min((length - bore * TYPE.wide.cap) / longest, bore * TYPE.wide.height);
  return Math.min((bore * TYPE.narrow.width) / longest, length * TYPE.narrow.height);
}
