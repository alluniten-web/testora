import { state, load, onSaveError } from './store.js';
import { h, toast } from './ui.js';
import { onRender, refresh } from './nav.js';
import * as L from './library.js';
import { importView } from './import.js';
import { solve, result, stopTimer, onKey } from './solve.js';
import { stats, settings, look } from './more.js';
import { navigation, applyStyle, openSearch } from './shell.js';

const ROUTES = { '': L.home, library: L.library, folder: L.folder, test: L.test, list: L.list, review: L.review, import: importView, solve, result, stats, look, settings };
const root = document.querySelector('#app');
let lastHash = null;

function render() {
  const [, raw = '', arg] = location.hash.split('/');
  const name = ROUTES[raw] ? raw : '';
  const moved = lastHash !== null && lastHash !== location.hash;
  if (moved) L.resetPicking();
  stopTimer();
  const id = arg && decodeURIComponent(arg);
  const main = h('main', { id: 'main', tabindex: '-1' }, !state.persistent && h('p.warn', 'Браузер не даёт сохранять данные. Открой Testora в обычном окне, не в приватном.'), ROUTES[name](id));
  root.className = name === 'solve' ? 'bare' : '';
  root.replaceChildren(...(name === 'solve' ? [] : navigation(name, id)), main);
  if (moved) { scrollTo(0, 0); if (!main.contains(document.activeElement)) main.focus({ preventScroll: true }); }
  lastHash = location.hash;
}

onRender(render);
onSaveError(() => toast('Не удалось сохранить. Освободи место на устройстве и сделай копию в настройках.'));
addEventListener('hashchange', () => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); render(); });
addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK' && location.hash !== '#/solve') { e.preventDefault(); openSearch(); }
  if (location.hash === '#/solve') onKey(e);
});

await load(() => { applyStyle(); if (!document.querySelector('dialog[open]') && !location.hash.startsWith('#/import')) refresh(); });
applyStyle();
render();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  let asked = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });
  const offer = (w) => toast('Есть новая версия', { label: 'Обновить', run: () => { asked = true; w.postMessage('update'); } });
  navigator.serviceWorker.register('sw.js').then((reg) => {
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
  }).catch(console.error);
}
