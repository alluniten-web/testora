// Кэш для работы без интернета. При каждом изменении файлов увеличь VERSION.
const VERSION = 'testora-1';
const FILES = ['./', 'index.html', 'styles.css', 'fonts.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  ...['cyrillic', 'cyrillic-ext', 'latin', 'latin-ext'].map((s) => `fonts/golos-text-${s}-wght-normal.woff2`),
  ...['app', 'dialogs', 'docx', 'import', 'library', 'model', 'more', 'nav', 'parse', 'session', 'solve', 'store', 'ui'].map((f) => `js/${f}.js`)];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('testora-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', (e) => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit ?? fetch(e.request)));
});
