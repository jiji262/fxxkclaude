// 读写 src/styles/mark/layouts.json。每个词写一行，下标就是词的 id（0 是大标题）。
import fs from 'node:fs';

const FILE = new URL('../../src/styles/mark/layouts.json', import.meta.url);

function formatLayout({ width, height, words }) {
  const lines = words.map(({ c, l, tag }) => `      ${JSON.stringify({ c, l, tag })}`);
  return `{\n    "width": ${width}, "height": ${height},\n    "words": [\n${lines.join(',\n')}\n    ]\n  }`;
}

export function formatLayouts(layouts) {
  const entries = Object.entries(layouts).map(([name, layout]) => `  "${name}": ${formatLayout(layout)}`);
  return `{\n${entries.join(',\n')}\n}\n`;
}

/** 只替换 name 这一套，其余原样保留 */
export function saveLayout(name, layout) {
  const layouts = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  layouts[name] = layout;
  fs.writeFileSync(FILE, formatLayouts(layouts));
}
