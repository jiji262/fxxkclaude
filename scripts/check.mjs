// 发布前检查：node scripts/check.mjs
// 1. docs/ 就是当前源码构建出来的；2. 三个页面里的原文、出处、切换条都完整；3. 字体里不缺字
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadData } from '../src/data.mjs';
import { questionLink } from '../src/html.mjs';
import { STYLES } from '../src/styles/index.mjs';
import { build } from './build.mjs';

const DOCS = fileURLToPath(new URL('../docs/', import.meta.url));
const CHARACTERS = new URL('../tools/fonts/characters.json', import.meta.url);
const TAGS = /<[^>]*>/g;
const ENTITIES = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&amp;': '&' };

const textOf = (html) => html.replace(TAGS, '').replace(/&(lt|gt|quot|amp);/g, (e) => ENTITIES[e]);
const squash = (text) => text.replace(/\s+/g, '');
const listFiles = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile()).map((f) => path.relative(dir, path.join(f.parentPath, f.name))).sort();

async function checkFresh() {
  const fresh = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-'));
  try {
    await build(fresh);
    assert.deepEqual(listFiles(DOCS), listFiles(fresh), 'docs/ 的文件清单和重新构建的不同，先跑 npm run build');
    for (const file of listFiles(fresh)) {
      const [published, expected] = [DOCS, fresh].map((dir) => fs.readFileSync(path.join(dir, file)));
      assert.ok(published.equals(expected), `docs/${file} 过期了，先跑 npm run build`);
    }
  } finally {
    fs.rmSync(fresh, { recursive: true, force: true });
  }
}

// 句子的开标签必须和数据逐字一致，标签里的文字连起来必须是原句
function checkQuestions(html, data) {
  const links = html.match(/<a class="q[ "][\s\S]*?<\/a>/g) ?? [];
  assert.equal(links.length, data.items.length, '句数不对');
  data.items.forEach((item, i) => {
    const attributes = (link) => link.match(/^<a [^>]*>/)[0].replace(/class="[^"]*" /, '');
    assert.equal(attributes(links[i]), attributes(questionLink(item, { word: '' })), `第 ${item.id} 句的出处信息不对`);
    assert.equal(textOf(links[i]), item.text, `第 ${item.id} 句的原文不对`);
  });
  const before = squash(textOf(html.slice(0, html.indexOf(links[0]))));
  assert.ok(before.includes(squash(data.lead)), '引子不在第一句前面');
  assert.equal(squash(textOf(html.match(/<h1[\s\S]*?<\/h1>/)[0])), squash(data.title), '标题不对');
}

function checkShell(html, style) {
  const tabs = html.match(/<a class="sw-tab[^>]*>/g) ?? [];
  assert.equal(tabs.length, STYLES.length, '切换条标签数不对');
  assert.deepEqual(tabs.map((t) => t.includes('aria-current="page"')), STYLES.map((s) => s === style), '当前标签标错了');
  const local = [...html.matchAll(/(?:href|src)="([^"]*)"/g)].map((m) => m[1]).filter((url) => !/^(https?:|data:|#)/.test(url));
  for (const url of local) {
    assert.ok(/^\.{1,2}\//.test(url), `${url} 不是相对路径，放到子目录下会 404`);
    const target = path.join(DOCS, style.path, url);
    assert.ok(fs.existsSync(url.endsWith('/') ? path.join(target, 'index.html') : target), `${url} 指向不存在的文件`);
  }
  assert.ok(html.includes('id="text"'), '缺少「跳到原文」的落点');
}

// 字体是裁过的，新字不在里面时浏览器会悄悄换成系统字体
function checkFonts({ title, topics, items }) {
  const covered = JSON.parse(fs.readFileSync(CHARACTERS, 'utf8'));
  const headings = [title, ...topics.map((t) => t.name), ...items.map((q) => q.word)];
  const texts = { HuangYou: headings, RoundHeavy: [...headings, ...items.map((q) => q.text)], SongBlack: headings };
  for (const [font, parts] of Object.entries(texts)) {
    const missing = new Set([...squash(parts.join(''))].filter((c) => !covered[font].includes(c)));
    assert.equal([...missing].join(''), '', `src/fonts/${font}.woff2 缺字，重裁办法见 tools/fonts/subset.py`);
  }
}

await checkFresh();
const data = loadData();
checkFonts(data);
for (const style of STYLES) {
  const html = fs.readFileSync(path.join(DOCS, style.path, 'index.html'), 'utf8');
  checkQuestions(html, data);
  checkShell(html, style);
}
console.log(`通过：${STYLES.length} 个页面，各 ${data.items.length} 句，docs/ 与源码一致`);
