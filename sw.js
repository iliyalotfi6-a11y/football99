/* Football 99 PWA service worker — project scope: /football99/ */
'use strict';

const CACHE_PREFIX = 'football99-pwa-';
const CACHE_VERSION = 'shell-6bffa8a62e53';
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
const OFFLINE_URL = './offline.html';
const CORE_FILES = [
  './',
  './index.html',
  './offline.html',
  './football99-logo.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(CORE_FILES);
  })());
  // Deliberately do not skipWaiting here: the user chooses when to apply an update.
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'F99_SKIP_WAITING') self.skipWaiting();
});

function isPrivateOrAdmin(url) {
  return url.origin !== self.location.origin || /(?:^|\/)admin(?:\.html)?(?:$|\/)/i.test(url.pathname) || /supabase/i.test(url.hostname);
}

async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(CACHE_NAME);
  try {
    // Bypass the browser's HTTP cache so updated site files/data are preferred.
    const response = await fetch(request, { cache: 'no-store' });
    if (response && response.ok && response.type === 'basic') {
      await cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) return cached;
    if (fallbackUrl) {
      const fallback = await cache.match(fallbackUrl);
      if (fallback) return fallback;
    }
    throw error;
  }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (isPrivateOrAdmin(url)) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, OFFLINE_URL).catch(() => caches.match(OFFLINE_URL)));
    return;
  }

  // Same-origin app assets and public data use network-first: fresh site/data wins;
  // cached copies are only a fallback when offline or the network is unavailable.
  if (url.origin === self.location.origin) {
    event.respondWith(networkFirst(request).catch(() => Response.error()));
  }
});
