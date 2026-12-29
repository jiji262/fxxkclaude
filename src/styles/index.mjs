// 三种风格的清单，顺序就是切换条上的顺序。第一个是首页。
// fontDisplay：大问号的字是按字体度量拼的，换成后备字体会散架，宁可等；另外两种先用后备字体，标题早点看得见。
export const STYLES = [
  { id: 'mark', path: '', name: '大问号', hint: '一眼看全', color: '#FFE600', font: 'HuangYou', fontDisplay: 'block' },
  { id: 'capsules', path: 'capsules/', name: '胶囊', hint: '拆开来玩', color: '#7FD6FF', font: 'RoundHeavy', fontDisplay: 'swap' },
  { id: 'wall', path: 'wall/', name: '撞色墙', hint: '从头读完', color: '#1FC0FF', font: 'SongBlack', fontDisplay: 'swap' },
];
