import { state, load, onSaveError } from './store.js';
import { h, icon, toast } from './ui.js';
import { onRender, refresh } from './nav.js';
import * as L from './library.js';
import { importView } from './import.js';
import { solve, result, stopTimer, onKey } from './solve.js';
import { stats, settings, applyTheme } from './more.js';

const ROUTES = {
  '': [L.home, 'tests'], folder: [L.folder, 'tests'], test: [L.test, 'tests'], import: [importView, 'tests'],
  solve: [solve, null], result: [result, 'tests'], review: [L.review, 'review'], stats: [stats, 'stats'], settings: [settings, 'settings'],
};
const TABS = [['', 'tests', 'Тесты'], ['review', 'review', 'Повторение'], ['stats', 'stats', 'Статистика'], ['settings', 'settings', 'Настройки']];
const root = document.querySelector('#app');
let lastHash = null;

function render() {
  const [, name = '', arg] = location.hash.split('/');
  const [view, tab] = ROUTES[name] ?? ROUTES[''];
  stopTimer();
  const main = h('main', { id: 'main', tabindex: '-1' }, !state.persistent && h('p.warn', 'Браузер не даёт сохранять данные. Открой Testora в обычном окне, не в приватном.'), view(arg && decodeURIComponent(arg)));
  root.className = tab ? '' : 'bare';
  root.replaceChildren(...[tab && h('nav.tabs', { 'aria-label': 'Главное меню' }, h('a.brand', { href: '#/' }, 'Testora'), TABS.map(([path, id, text]) => h('a', { href: `#/${path}`, 'aria-current': id === tab ? 'page' : null }, icon(id), h('span', text)))), main].filter(Boolean));
  if (lastHash !== null && lastHash !== location.hash) { scrollTo(0, 0); main.focus({ preventScroll: true }); }
  lastHash = location.hash;
}

onRender(render);
onSaveError(() => toast('Не удалось сохранить. Освободи место на устройстве и сделай копию в настройках.'));
addEventListener('hashchange', () => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); render(); });
addEventListener('keydown', (e) => { if (location.hash === '#/solve') onKey(e); });

await load(() => { applyTheme(); if (!document.querySelector('dialog[open]') && !location.hash.startsWith('#/import')) refresh(); });
applyTheme();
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
