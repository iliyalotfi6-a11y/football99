/* Football 99 — predictable section order and visual rhythm.
   Moves existing sections only; it does not clone, remove, or rewrite their content. */
(() => {
  'use strict';
  const ORDER = [
    'f99-pro-dashboard',
    'matches',
    'news',
    'leagues',
    'events',
    'team-of-week-section',
    'football99-universe',
    'clubs',
    'f99-expansion'
  ];
  function arrange() {
    const main = document.querySelector('main#home');
    if (!main) return false;
    const nodes = ORDER.map(id => document.getElementById(id));
    if (nodes.some(node => !node || node.parentElement !== main)) return false;
    const quick = main.querySelector('.quick-strip');
    let cursor = quick ? quick.nextElementSibling : main.firstElementChild;
    for (const node of nodes) {
      if (node === cursor) cursor = cursor.nextElementSibling;
      else main.insertBefore(node, cursor);
    }
    main.classList.add('f99-layout-ready');
    return true;
  }
  function start() {
    if (arrange()) return;
    const main = document.querySelector('main#home');
    if (!main || !('MutationObserver' in window)) return;
    const observer = new MutationObserver(() => {
      if (arrange()) observer.disconnect();
    });
    observer.observe(main, { childList: true });
    // Avoid leaving a permanent observer if an optional section is not available.
    setTimeout(() => observer.disconnect(), 10000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
