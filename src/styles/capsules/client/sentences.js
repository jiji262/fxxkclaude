// 每句的出处都写在原文链接的 data-* 上，提示卡和纸条从那里读，页面里不必再存一份数据
const links = new Map([...document.querySelectorAll('a.q')].map((a) => [a.dataset.id, a]));

/** @returns {{link: HTMLAnchorElement, text: string, url: string, status: string, title: string, publisher: string, date: string}} */
export function sentenceOf(id) {
  const link = links.get(id);
  const { status, title, publisher, date } = link.dataset;
  return { link, text: link.textContent, url: link.href, status, title, publisher, date };
}
