// 三种风格共用的 HTML 片段
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

export const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ENTITIES[c]);

/** 原文里的一句，整句就是出处链接。word 是句中那个词的 HTML，由各风格自己决定怎么画。 */
export function questionLink(item, { word, className = '' }) {
  const attrs = {
    class: `q ${className}`.trim(), href: item.url, target: '_blank', rel: 'noopener noreferrer',
    'data-id': item.id, 'data-title': item.title, 'data-publisher': item.publisher, 'data-date': item.date, 'data-status': item.status,
  };
  const list = Object.entries(attrs).map(([k, v]) => `${k}="${esc(v)}"`).join(' ');
  return `<a ${list}>${esc(item.pre)}${word}${esc(item.post)}</a>`;
}
