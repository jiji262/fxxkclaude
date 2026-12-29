// 每个主题三种撞色：深底、亮底互为正反；第三色只在相邻两块颜色分不开时才用
export const INK = '#160B33';
export const WHITE = '#FFFFFF';
export const TITLE_GROUND = '#1FC0FF';
export const LEAD_GROUND = WHITE;

export const TONES = ['dark', 'bright', 'spare'];

const TOPICS = [
  { dark: '#E60067', bright: '#FFE600', spare: '#FF86C8' },
  { dark: '#1F38F2', bright: '#FF9A24', spare: '#58B4FF' },
  { dark: '#8424F5', bright: '#B4F000', spare: '#E487FF' },
  { dark: '#CE001C', bright: '#FFA6DA', spare: '#FFB21A' },
  { dark: '#4A12B8', bright: '#00E0A8', spare: '#A596FF' },
  { dark: '#A3005A', bright: '#1FC0FF', spare: '#FF84B4' },
  { dark: '#00583A', bright: '#FF8A1F', spare: '#62D94E' },
  { dark: '#1A34E0', bright: '#FFE600', spare: '#7FAAFF' },
];

// 相对亮度和对比度按 WCAG 2 的公式算
const LINEAR_BELOW = 0.04045;
const LUMA = [0.2126, 0.7152, 0.0722];
const FLARE = 0.05;

function luminance(hex) {
  const channels = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  const linear = channels.map((c) => (c <= LINEAR_BELOW ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return linear.reduce((sum, c, k) => sum + c * LUMA[k], 0);
}

function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + FLARE) / (dark + FLARE);
}

const readableOn = (ground) => (contrast(INK, ground) >= contrast(WHITE, ground) ? INK : WHITE);

export const topicColors = (topicId) => TOPICS[topicId - 1];

/**
 * 一块在某种撞色下的四个颜色。指上去时底色和词色对调，小字也要跟着换。
 * @returns {{ground: string, word: string, text: string, swappedText: string}}
 */
export function blockColors(topicId, tone) {
  const { dark, bright, spare } = topicColors(topicId);
  const [ground, word] = { dark: [dark, bright], bright: [bright, dark], spare: [spare, INK] }[tone];
  return { ground, word, text: readableOn(ground), swappedText: readableOn(word) };
}
