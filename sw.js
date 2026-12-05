/* sw.js — offline copy of Ladder Lab.
   When you publish a new version, change the number in CACHE so phones fetch fresh files. */
const CACHE = 'ladderlab-v10';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/devices.js', 'js/model.js', 'js/faults.js', 'js/explain.js', 'js/trouble.js', 'js/layout.js', 'js/gate.js', 'js/power.js', 'js/loops.js', 'js/well.js', 'js/sheet.js', 'js/simulator.js', 'js/render.js',
  'js/examples.js', 'js/editor.js', 'js/storage.js', 'js/files.js', 'js/app.js', 'js/pwa.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'icons/icon.svg'
];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Answer from the saved copy right away, and refresh the copy in the background.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin && !FONT_HOSTS.includes(url.hostname)) return;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await cache.match(req, { ignoreSearch: true }) ||
      (req.mode === 'navigate' ? await cache.match('index.html') : undefined);
    const net = fetch(req).then((res) => {
      if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
      return res;
    }).catch(() => hit);
    return hit || net;
  }));
});
