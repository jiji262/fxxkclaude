// 每块底部的状态行。测量脚本也用这份 HTML，量出的高度才和页面一致。
import { esc } from '../../html.mjs';

// 「背景来源 · 未证实」太长，块里只留后半截，全称在浮层里
const shortStatus = (status) => status.split(' · ').pop();

export function renderFoot({ status, publisher, date }) {
  return `<p class="foot"><span class="tag">${esc(shortStatus(status))}</span>`
    + `<span class="publisher">${esc(publisher)}</span><time>${esc(date)}</time></p>`;
}
