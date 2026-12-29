// 切换条：往下读时收起来让出画面，往回滚或用键盘走到它时再出现；空下来时提前取好另外两页
const bar = document.querySelector('.sw');
const JITTER = 4;
let last = scrollY;

const hasKeyboardFocus = () => bar.contains(document.activeElement) && document.activeElement.matches(':focus-visible');

function follow() {
  const y = scrollY;
  if (y <= bar.offsetHeight || hasKeyboardFocus()) bar.classList.remove('sw-away');
  else if (Math.abs(y - last) > JITTER) bar.classList.toggle('sw-away', y > last);
  last = y;
}

function prefetch(href, attributes = {}) {
  document.head.append(Object.assign(document.createElement('link'), { rel: 'prefetch', href, ...attributes }));
}

// 等当前页的资源和字体都到了再取，否则慢网下会和首屏抢带宽
async function prefetchOthers() {
  await document.fonts.ready;
  if (navigator.connection?.saveData) return;
  for (const tab of bar.querySelectorAll('.sw-tab:not([aria-current])')) {
    prefetch(tab.href);
    prefetch(tab.dataset.style, { as: 'style' });
    prefetch(tab.dataset.font, { as: 'font', type: 'font/woff2', crossOrigin: '' });
  }
}

addEventListener('scroll', follow, { passive: true });
bar.addEventListener('focusin', () => bar.classList.remove('sw-away'));
if (document.readyState === 'complete') prefetchOthers();
else addEventListener('load', prefetchOthers, { once: true });
