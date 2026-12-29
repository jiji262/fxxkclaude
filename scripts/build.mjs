// 生成站点：node scripts/build.mjs [--out 目录]，默认写到 docs/，GitHub Pages 直接发布这个目录
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadData } from '../src/data.mjs';
import { renderPage } from '../src/shell.mjs';
import { STYLES } from '../src/styles/index.mjs';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const DOCS = fileURLToPath(new URL('../docs/', import.meta.url));
const SWITCHER_FILES = ['switcher.css', 'switcher.js'];
// 有这个文件的目录才认作本脚本生成的
const FINGERPRINT = path.join('assets', 'switcher.css');

const fontFace = ({ font, fontDisplay }) => (
  `@font-face{font-family:"${font}";font-display:${fontDisplay};src:url("../fonts/${font}.woff2") format("woff2")}\n`);

/** 目录里所有文件，返回 [发布路径, 内容] */
function readDir(from, to) {
  return fs.readdirSync(from).sort().map((name) => [path.join(to, name), fs.readFileSync(path.join(from, name))]);
}

// 每种风格的 page.mjs 导出 render(data)，返回 { body, css, scripts? }；client/ 里的文件原样发布
async function renderStyle(style, data) {
  const dir = path.join(SRC, 'styles', style.id);
  const assets = path.join('assets', style.id);
  const { render } = await import(pathToFileURL(path.join(dir, 'page.mjs')));
  const page = render(data);
  const client = readDir(path.join(dir, 'client'), assets);
  const modules = client.map(([file]) => path.basename(file));
  return [
    [path.join(style.path, 'index.html'), renderPage({ style, data, page, modules })],
    [path.join(assets, 'style.css'), fontFace(style) + page.css],
    ...client,
  ];
}

/** 全站的文件，全部生成好才返回；中途出错不会碰到已有的 docs/ */
async function renderSite() {
  const data = loadData();
  const files = [['.nojekyll', '']];
  for (const dir of ['fonts', 'vendor']) files.push(...readDir(path.join(SRC, dir), path.join('assets', dir)));
  for (const name of SWITCHER_FILES) files.push([path.join('assets', name), fs.readFileSync(path.join(SRC, 'switcher', name))]);
  for (const style of STYLES) files.push(...await renderStyle(style, data));
  return files;
}

// 免得 --out 写错地方时误删别的东西
function clear(out) {
  if (!fs.existsSync(out)) return;
  const names = fs.readdirSync(out);
  const isOurs = fs.existsSync(path.join(out, FINGERPRINT)) && !names.includes('.git');
  if (names.length && !isOurs) throw new Error(`${out} 不是本脚本生成的目录，不会清空它`);
  fs.rmSync(out, { recursive: true });
}

export async function build(out = DOCS) {
  const files = await renderSite();
  clear(out);
  for (const [file, content] of files) {
    const target = path.join(out, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
}

// 被 check.mjs 引用时不执行。路径里可能有符号链接，要先还原再比
if (fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--out');
  await build(at < 0 ? DOCS : path.resolve(process.argv[at + 1]));
}
