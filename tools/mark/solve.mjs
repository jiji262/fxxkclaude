// 给六十个词排版：node tools/mark/solve.mjs <wide|mid|phone> [--seed N] [--steps N] [--save]
// 默认只打印统计，加 --save 才写回 src/styles/mark/layouts.json 里对应的一套。
// 换个种子就是另一个版面，通常要多试几个再挑。
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { loadData } from '../../src/data.mjs';
import { MARKS } from '../../src/styles/mark/marks.mjs';
import { anneal } from './anneal.mjs';
import { Cells } from './cells.mjs';
import { Cost } from './cost.mjs';
import { MarkCoverage } from './coverage.mjs';
import { FRAMES, shareArea } from './frame.mjs';
import { saveLayout } from './layouts-file.mjs';
import { placeWords } from './place.mjs';
import { createRandom } from './random.mjs';
import { summarize } from './stats.mjs';
import { LayoutTree } from './tree.mjs';
import { buildWords } from './words.mjs';

const DEFAULT_SEED = 1;
const DEFAULT_STEPS = 12_000_000; // 笔记本上约 40 秒

// 先定大局；再从低温起步，把同主题的词拆开
const ROUGH_SHARE = 0.75;
const ROUGH = { from: 6, to: 0.02 };
const POLISH = { from: 0.12, to: 0.01 };
const SAME_TOPIC_PENALTY = 0.12;

export function solve(name, { seed = DEFAULT_SEED, steps = DEFAULT_STEPS } = {}) {
  const frame = FRAMES[name];
  const words = buildWords(loadData().items);
  const { unit, areas } = shareArea(frame, words);
  const random = createRandom(seed);
  const tree = new LayoutTree({ words, titleOnTop: frame.titleOnTop, random });
  const cells = new Cells({ tree, areas, frame });
  const cost = new Cost({ words, cells, coverage: new MarkCoverage(frame, MARKS[name]) });

  const roughSteps = Math.round(steps * ROUGH_SHARE);
  anneal({ tree, cost, random }, { steps: roughSteps, ...ROUGH });
  cost.sameTopicPenalty = SAME_TOPIC_PENALTY;
  const finalCost = anneal({ tree, cost, random }, { steps: steps - roughSteps, ...POLISH });

  const placed = placeWords({ words, cells, best: cost.best, unit });
  return { width: frame.width, height: frame.height, words: placed, finalCost, stats: summarize({ words, placed, cost, unit }) };
}

function positiveInteger(option, text) {
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error(`--${option} 要写正整数，现在是「${text}」`);
  return value;
}

function readOptions() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      seed: { type: 'string', default: String(DEFAULT_SEED) },
      steps: { type: 'string', default: String(DEFAULT_STEPS) },
      save: { type: 'boolean', default: false },
    },
  });
  const [name] = positionals;
  if (positionals.length !== 1 || !Object.hasOwn(FRAMES, name)) {
    throw new Error(`要指定一套版面：${Object.keys(FRAMES).join('、')}`);
  }
  return { name, seed: positiveInteger('seed', values.seed), steps: positiveInteger('steps', values.steps), save: values.save };
}

function main() {
  const { name, seed, steps, save } = readOptions();
  const solution = solve(name, { seed, steps });
  console.log(`${name}，种子 ${seed}，${steps} 步，代价 ${solution.finalCost.toFixed(2)}`);
  for (const [label, value] of Object.entries(solution.stats)) console.log(`${label}：${value}`);
  if (save) saveLayout(name, solution);
}

if (fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
