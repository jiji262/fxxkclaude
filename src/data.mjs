// 读入 data/questions.json，补上排版要用的派生字段。
// word 里的「|」是词内可以换行的地方，最多两处；去掉「|」后必须是原句里的原词，而且不能和别的句子重复。
//
// 三种风格的版面都是离线算好的。增删句子，或者改了词、日期（决定字号）之后，按顺序重来一遍：
//   准备  pip install -r tools/requirements.txt；cd tools && npm install；CHROME_PATH 指向 Chrome 可执行文件
//   字体  有新字时重裁 src/fonts/，办法见 tools/fonts/subset.py
//   大问号  python3 tools/mark/metrics.py，再对 wide、mid、phone 各跑一次 node tools/mark/solve.mjs <版面> --save
//   撞色墙  node tools/wall/measure.mjs，python3 tools/wall/layout.py，python3 tools/wall/colors.py
//   构建  npm run build
//   胶囊  node tools/capsules/seeds.mjs，把打印的表填进 src/styles/capsules/client/seeds.js，再构建一次
//   检查  npm run check
import fs from 'node:fs';

const FILE = new URL('../data/questions.json', import.meta.url);

export const DIRECT = '原出处';
export const RELATED = '相关出处';
export const UNVERIFIED = '背景来源 · 未证实';

// 字号档：按出处日期从新到旧排名，越新越大。未证实的一律最小。
const TIERS = [[6, 5], [18, 4], [34, 3], [50, 2], [Infinity, 1]];
const SMALLEST = 1;
const DATE_LENGTH = 10;

const MAX_BREAKS = 2;
const FIELDS = {
  text: /\S/, word: /^[^|]+(\|[^|]+)*$/, publisher: /\S/, title: /\S/,
  date: /^\d{4}-\d{2}(-\d{2})?$/, url: /^https:\/\//,
};

const tierOf = (rank) => TIERS.find(([upTo]) => rank <= upTo)[1];

function validate(question, id) {
  const wrong = Object.keys(FIELDS).filter((name) => !FIELDS[name].test(question[name] ?? ''));
  if (![DIRECT, RELATED, UNVERIFIED].includes(question.status)) wrong.push('status');
  if ((question.word ?? '').split('|').length > MAX_BREAKS + 1) wrong.push('word 里「|」太多');
  if (wrong.length) throw new Error(`data/questions.json 第 ${id} 句填得不对：${wrong.join('、')}`);
}

function expand(question, id, topic) {
  validate(question, id);
  const seg = question.word.split('|');
  const word = seg.join('');
  const at = question.text.indexOf(word);
  if (at < 0) throw new Error(`data/questions.json 第 ${id} 句里找不到词「${word}」`);
  return { ...question, id, topic, seg, word, pre: question.text.slice(0, at), post: question.text.slice(at + word.length) };
}

// 只写到月的日期排在当月最前（算最旧）；同一天的，靠后的句子算更新
function newestFirst(a, b) {
  const [x, y] = [a, b].map((q) => q.date.padEnd(DATE_LENGTH, '-'));
  if (x === y) return b.id - a.id;
  return x < y ? 1 : -1;
}

export function loadData() {
  const { title, lead, topics } = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const items = [];
  const groups = topics.map(({ name, questions }, k) => {
    const from = items.length + 1;
    questions.forEach((q) => items.push(expand(q, items.length + 1, k + 1)));
    return { id: k + 1, name, from, to: items.length };
  });
  const repeated = items.find((q, i) => items.findIndex((other) => other.word === q.word) !== i);
  if (repeated) throw new Error(`data/questions.json 第 ${repeated.id} 句的词「${repeated.word}」已经用过，换一个`);
  const ranked = items.filter((q) => q.status !== UNVERIFIED).sort(newestFirst);
  items.forEach((q) => { q.tier = SMALLEST; });
  ranked.forEach((q, i) => { q.tier = tierOf(i + 1); });
  return { title, lead, topics: groups, items };
}
