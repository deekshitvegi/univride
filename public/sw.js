// Offline support: pages come from the network when possible, built files (hashed names) from the cache.
const CACHE = 'uniride-v1';

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(async cache => {
    const page = await fetch('./', { cache: 'reload' });
    await cache.put('./', page.clone());
    // Cache the scripts and styles this build uses, including the lazy-loaded app chunk.
    const seen = new Set();
    const collect = async (url, depth) => {
      if (seen.has(url)) return;
      seen.add(url);
      const res = await fetch(url);
      if (!res.ok) return;
      await cache.put(url, res.clone());
      if (depth > 0 && /\.(js|css)$/.test(url)) {
        const names = (await res.text()).match(/[\w-]+\.(?:js|css|woff2)(?=["')?])/g) || [];
        await Promise.all(names.map(n => collect(new URL(n, url).href, depth - 1)));
      }
    };
    const urls = [...(await page.text()).matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map(m => new URL(m[1], self.registration.scope).href);
    await Promise.all(urls.map(u => collect(u, 2)));
  }));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('uniride-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return; // map tiles and APIs go straight to the network
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./', copy)); }
      return res;
    }).catch(() => caches.match('./')));
    return;
  }
  if (!url.pathname.includes('/assets/')) return;
  event.respondWith(caches.match(request).then(hit => hit || fetch(request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(request, copy)); }
    return res;
  })));
});
