// Кэш для работы без интернета. При каждом изменении файлов увеличь VERSION.
const VERSION = 'testora-3';
// Чтение PDF и фото весит много, поэтому попадает в кэш при первом использовании.
const HEAVY = 'testora-vendor-1';
const FILES = ['./', 'index.html', 'styles.css', 'fonts.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  ...['cyrillic', 'cyrillic-ext', 'latin', 'latin-ext'].map((s) => `fonts/manrope-${s}-wght-normal.woff2`),
  ...['app', 'batch', 'calculator', 'dialogs', 'docx', 'files', 'icons', 'import', 'library', 'mascot', 'model', 'more', 'nav', 'parse', 'session', 'shell', 'solve', 'sort', 'store', 'ui'].map((f) => `js/${f}.js`)];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('testora-') && k !== VERSION && k !== HEAVY).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', (e) => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (new URL(e.request.url).pathname.includes('/vendor/')) {
    e.respondWith(caches.open(HEAVY).then(async (c) => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) await c.put(e.request, res.clone()).catch(() => {});
      return res;
    }));
    return;
  }
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit ?? fetch(e.request)));
});
