// 给胶囊堆挑种子：打开构建好的页面，量出胶囊的真实尺寸，给每个屏宽挑出最好看的一颗，打印成 seeds.js 里的那张表。
// 什么时候需要重挑，写在 src/styles/capsules/client/seeds.js 开头。
//
//   npm run build
//   CHROME_PATH=<Chrome 可执行文件> node tools/capsules/seeds.mjs [--site 站点目录] [--count 种子数] [宽度…]
//
// 站点目录默认是 docs/，宽度默认是下面这些，约两分钟。
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import puppeteer from 'puppeteer-core';
import { surveySeeds } from './survey.mjs';

const DOCS = fileURLToPath(new URL('../../docs/', import.meta.url));
// 常见设备的宽度要正好在表里
const DEVICES = [320, 344, 353, 360, 375, 384, 390, 393, 402, 411, 412, 414, 428, 430, 440, 600, 728, 744, 768, 800, 810, 820, 834, 853,
  1024, 1180, 1194, 1280, 1366, 1440, 1470, 1496, 1512, 1536, 1680, 1710, 1728, 1920, 2560];
// 其余宽度隔一段取一档。每段从样式断点的下一个像素开始，标题大小才对得上
const RANGES = [{ from: 320, to: 560, step: 24 }, { from: 561, to: 899, step: 24 }, { from: 900, to: 1180, step: 20 }, { from: 1181, to: 2560, step: 40 }];
const VIEW_HEIGHT = 900;
const PHONE_MAX_WIDTH = 500;
const MAX_SHRINKS = 3;
const PAGES = 6;

// 倾角的上限和 client/inspect.js 一致，用来把倾角换算成 0 到 1
const MAX_TILT = 25;
// 至少有这么大比例的胶囊比未证实的那粒高，它才不算在显眼处
const MIN_BURIED = 0.4;

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

// ES 模块在 file:// 下不加载，所以要经 http 打开
async function serve(root) {
  const server = http.createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const file = path.join(root, decodeURIComponent(pathname), pathname.endsWith('/') ? 'index.html' : '');
    const isPublished = file.startsWith(root + path.sep) && fs.statSync(file, { throwIfNoEntry: false })?.isFile();
    if (!isPublished) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    fs.createReadStream(file).pipe(response);
  });
  await new Promise((ready) => { server.listen(0, '127.0.0.1', ready); });
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}

const isUsable = (result) => result.isSound && result.headroom >= 0 && result.buried >= MIN_BURIED;

/** 越小越好：最歪的那粒有多歪，加上堆顶有多不平（以最高的胶囊为单位） */
const score = ({ tilt, roughness }) => tilt / MAX_TILT + roughness;

/** 字号能不缩就不缩：从原大小开始，某一档有合格的就在那一档里挑最好的 */
async function pick(browser, url, { width, count }) {
  const isPhone = width < PHONE_MAX_WIDTH;
  const page = await browser.newPage();
  await page.setViewport({ width, height: VIEW_HEIGHT, isMobile: isPhone, hasTouch: isPhone });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.goto(url);
  await page.waitForSelector('.pile.placed');
  try {
    for (let shrinks = 0; shrinks <= MAX_SHRINKS; shrinks++) {
      const usable = (await page.evaluate(surveySeeds, { count, shrinks })).filter(isUsable);
      if (usable.length) return { shrinks, ...usable.reduce((a, b) => (score(b) < score(a) ? b : a)) };
    }
    return null;
  } finally {
    await page.close();
  }
}

async function pickAll(browser, url, { widths, count }) {
  const picks = new Map();
  const queue = [...widths];
  const work = async () => {
    for (let width = queue.shift(); width; width = queue.shift()) picks.set(width, await pick(browser, url, { width, count }));
  };
  await Promise.all(Array.from({ length: PAGES }, work));
  return widths.map((width) => [width, picks.get(width)]);
}

function defaultWidths() {
  const steps = RANGES.flatMap(({ from, to, step }) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step));
  return [...new Set([...DEVICES, ...steps])].sort((a, b) => a - b);
}

function describe([width, best]) {
  if (!best) return `  // ${width}: 没有合格的，换更多种子再试`;
  const { seed, shrinks, headroom, tilt, buried } = best;
  return `  ${width}: [${seed}, ${shrinks}], // 离标题 ${Math.round(headroom)}px，最歪 ${Math.round(tilt)}°，${Math.round(buried * 100)}% 比未证实的那粒高`;
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { site: { type: 'string', default: DOCS }, count: { type: 'string', default: '24' } },
});
const root = path.resolve(values.site);
const executablePath = process.env.CHROME_PATH;
if (!executablePath) throw new Error('请用环境变量 CHROME_PATH 指定 Chrome 可执行文件');
if (!fs.existsSync(path.join(root, 'capsules', 'index.html'))) throw new Error(`${root} 里没有胶囊页，请先构建`);

const widths = positionals.length ? positionals.map(Number) : defaultWidths();
const site = await serve(root);
const browser = await puppeteer.launch({ headless: 'shell', executablePath });
try {
  const picks = await pickAll(browser, `${site.url}capsules/`, { widths, count: Number(values.count) });
  console.log(picks.map(describe).join('\n'));
} finally {
  await browser.close();
  site.close();
}
