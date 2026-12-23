'use strict';

/* 離線也能開：有網路時一律拿最新的，沒有網路或等太久才用手機裡存的。
   共用行程（Firebase）和地圖底圖不經過這裡。 */
const cacheName = 'busan-2-1223';
const core = ['./', './styles.css?v=2-1223', './places.js?v=2-1223', './vault.js?v=2-1223', './cloud.js?v=2-1223', './together.js?v=2-1223', './schedule.js?v=2-1223', './app.js?v=2-1223', './vault.json'];
const libs = ['https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css', 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js', 'https://cdn.jsdelivr.net/npm/leaflet.markercluster@2.0.0/dist/leaflet.markercluster-global.js'];
const fixedHosts = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com']; // 內容不會變，存過就直接用

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(core.map(path => new Request(path, { cache: 'reload' })));
    await Promise.allSettled(libs.map(url => cache.add(url)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('busan-') && name !== cacheName) await caches.delete(name);
    await self.clients.claim();
  })());
});

async function fromNetwork(request, key) {
  const cache = await caches.open(cacheName);
  const saved = await cache.match(key);
  const fetching = fetch(request).then(response => {
    if (response.ok) cache.put(key, response.clone());
    return response;
  });
  if (!saved) return fetching;
  fetching.catch(() => {});
  const late = new Promise(resolve => setTimeout(resolve, 4000));
  return (await Promise.race([fetching.catch(() => null), late])) || saved;
}

async function fromCache(request) {
  const cache = await caches.open(cacheName);
  const saved = await cache.match(request.url);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) cache.put(request.url, response.clone());
  return response;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (fixedHosts.includes(url.hostname)) return event.respondWith(fromCache(request));
  if (url.origin !== location.origin || request.headers.get('accept') === 'text/event-stream') return;
  const path = url.pathname.slice(new URL(self.registration.scope).pathname.length);
  // 首頁的網址會帶 ?openExternalBrowser=1 之類的，都算同一頁。
  if (request.mode === 'navigate' && ['', 'index.html'].includes(path)) return event.respondWith(fromNetwork(request, './'));
  if (/^[\w-]+\.(js|css|json|html)$/.test(path)) event.respondWith(fromNetwork(request, url.pathname + url.search));
});
