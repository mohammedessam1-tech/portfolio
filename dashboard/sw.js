/* Activity Command Center - offline app shell */
const CACHE = 'cc-8fddfc0bd1';
const ASSETS = ["./","index.html","app.js?v=8fddfc0bd1","app.css?v=8fddfc0bd1","data.json","manifest.webmanifest","fonts.css","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","icons/apple-touch-icon.png","fonts/cairo-23504.woff2","fonts/cairo-287.woff2","fonts/cairo-83517.woff2","fonts/space-grotesk-31619.woff2","fonts/space-grotesk-53585.woff2","fonts/space-grotesk-5483.woff2","fonts/space-mono-1573.woff2","fonts/space-mono-23415.woff2","fonts/space-mono-27345.woff2","fonts/space-mono-29246.woff2","fonts/space-mono-52517.woff2","fonts/space-mono-55086.woff2"];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(ASSETS.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

const put = async (req, res) => {
  if (res && res.ok) { const c = await caches.open(CACHE); await c.put(req, res.clone()); }
  return res;
};

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.endsWith('/data.json') || url.pathname.endsWith('/threads.json')) {
    e.respondWith((async () => {
      try { return await put(req, await fetch(req, { cache: 'reload' })); }
      catch { return (await caches.match(req)) || (await caches.match('data.json')) || Response.error(); }
    })());
    return;
  }

  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try { return await put(req, await fetch(req, { cache: 'reload' })); }
      catch { return (await caches.match('index.html')) || (await caches.match('./')) || Response.error(); }
    })());
    return;
  }

  e.respondWith((async () => {
    const hit = await caches.match(req);
    if (hit) { fetch(req).then((r) => put(req, r)).catch(() => {}); return hit; }
    try { return await put(req, await fetch(req)); }
    catch { return (await caches.match('index.html')) || Response.error(); }
  })());
});
