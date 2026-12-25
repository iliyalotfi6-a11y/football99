/* Football 99 PWA installation and update controls. */
(() => {
  'use strict';
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:' && location.hostname !== 'localhost') return;

  const style = document.createElement('style');
  style.textContent = `
    .f99-pwa-notice{position:fixed;z-index:10050;right:16px;left:16px;bottom:calc(18px + env(safe-area-inset-bottom));max-width:520px;margin:auto;display:flex;align-items:center;gap:12px;padding:13px 15px;border:1px solid rgba(64,167,255,.35);border-radius:16px;background:rgba(7,17,31,.97);color:#fff;box-shadow:0 16px 48px rgba(0,0,0,.38);font:600 13px/1.7 Vazirmatn, sans-serif;direction:rtl}
    .f99-pwa-notice[hidden]{display:none}
    .f99-pwa-copy{flex:1;min-width:0}.f99-pwa-copy strong{display:block;font-size:14px}.f99-pwa-copy span{display:block;color:#b9c9dc;font-weight:400}
    .f99-pwa-action{border:0;border-radius:10px;padding:9px 13px;background:#168cf0;color:#fff;font:700 12px Vazirmatn,sans-serif;white-space:nowrap;cursor:pointer}
    .f99-pwa-close{border:0;background:transparent;color:#aabbd0;font-size:20px;cursor:pointer;padding:0 3px}
    @media(min-width:700px){.f99-pwa-notice{right:24px;left:auto;margin:0}}
  `;
  document.head.appendChild(style);

  const notice = document.createElement('aside');
  notice.className = 'f99-pwa-notice';
  notice.hidden = true;
  notice.setAttribute('role', 'status');
  notice.setAttribute('aria-live', 'polite');
  notice.innerHTML = '<div class="f99-pwa-copy"><strong></strong><span></span></div><button class="f99-pwa-action" type="button"></button><button class="f99-pwa-close" type="button" aria-label="بستن">×</button>';
  document.body.appendChild(notice);
  const title = notice.querySelector('strong');
  const detail = notice.querySelector('.f99-pwa-copy span');
  const action = notice.querySelector('.f99-pwa-action');
  const close = notice.querySelector('.f99-pwa-close');
  let deferredInstallPrompt = null;
  let registrationRef = null;

  function show(kind, heading, description, buttonText, handler) {
    notice.dataset.kind = kind;
    title.textContent = heading;
    detail.textContent = description;
    action.textContent = buttonText;
    action.onclick = handler;
    notice.hidden = false;
  }
  close.addEventListener('click', () => { notice.hidden = true; });

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (!registrationRef?.waiting) {
      show('install', 'نصب اپلیکیشن فوتبال ۹۹', 'فوتبال ۹۹ را به صفحهٔ اصلی گوشی اضافه کن.', 'نصب', async () => {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice.catch(() => null);
        deferredInstallPrompt = null;
        notice.hidden = true;
      });
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    notice.hidden = true;
  });

  function offerUpdate(registration) {
    if (!registration.waiting) return;
    show('update', 'نسخهٔ جدید فوتبال ۹۹ آماده است', 'برای فعال‌شدن نسخهٔ تازه، به‌روزرسانی را بزن.', 'به‌روزرسانی', () => {
      action.disabled = true;
      action.textContent = 'در حال به‌روزرسانی…';
      registration.waiting.postMessage({ type: 'F99_SKIP_WAITING' });
    });
  }

  const hadController = Boolean(navigator.serviceWorker.controller);
  if (hadController) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (sessionStorage.getItem('f99-pwa-reloading') === '1') return;
      sessionStorage.setItem('f99-pwa-reloading', '1');
      location.reload();
    }, { once: true });
  }

  navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' })
    .then(registration => {
      registrationRef = registration;
      offerUpdate(registration);
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(registration);
        });
      });
      // Check for a newer app shell when opened, then periodically while it remains open.
      registration.update().catch(() => {});
      window.setInterval(() => registration.update().catch(() => {}), 60 * 60 * 1000);
    })
    .catch(error => console.warn('[Football 99 PWA] Service worker registration failed:', error));
})();
