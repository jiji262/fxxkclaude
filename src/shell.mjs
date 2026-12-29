// 页面外壳：<head>、跳转链接、切换条和资源引用。所有链接都写相对路径，挂在哪个子目录下都能用。
import { esc } from './html.mjs';
import { questionMark, toPath } from './styles/mark/shape.mjs';
import { STYLES } from './styles/index.mjs';
import { renderSwitcher } from './switcher/switcher.mjs';

function favicon() {
  const mark = toPath(questionMark({ cx: 50, top: 6, height: 88, stroke: 0.215, bowl: 0.225 }));
  const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="#FFE600" d="M0 0h100v100H0z"/><path fill="#7A1FF0" d="${mark}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(icon)}`;
}

/**
 * @param {{style: object, data: object, page: {body: string, scripts?: string[]}, modules: string[]}} input
 *   modules 是这种风格的全部浏览器端模块，提前声明，浏览器就不用一层层等 import 才知道要下载什么
 */
export function renderPage({ style, data, page, modules }) {
  const root = style.path ? '../' : './';
  const isHome = style === STYLES[0];
  const title = isHome ? data.title : `${data.title}（${style.name}）`;
  const scripts = (page.scripts ?? []).map((src) => `<script src="${root}assets/${src}" defer></script>\n`).join('');
  const preloads = modules.map((file) => `<link rel="modulepreload" href="${root}assets/${style.id}/${file}">`).join('\n');
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${data.items.length} 个疑问句，每句都可点击查看原出处。">
<meta name="theme-color" content="${style.color}">
<link rel="icon" href="${favicon()}">
<link rel="preload" as="font" type="font/woff2" href="${root}assets/fonts/${style.font}.woff2" crossorigin>
<link rel="stylesheet" href="${root}assets/switcher.css">
<link rel="stylesheet" href="${root}assets/${style.id}/style.css">
${preloads}
</head>
<body>
<a class="skip" href="#text">跳到原文</a>
${renderSwitcher(style.id, root)}
<div class="stage">
${page.body}
</div>
${scripts}<script type="module" src="${root}assets/switcher.js"></script>
<script type="module" src="${root}assets/${style.id}/main.js"></script>
</body>
</html>
`;
}
