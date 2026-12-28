// Каркас: боковое меню, нижние вкладки телефона, верхняя строка, тема.
import { state, save } from './store.js';
import { h, icon, iconBtn, svg } from './ui.js';
import { LOGO } from './mascot.js';
import { go, refresh } from './nav.js';

export const ACCENTS = { orange: ['#ee4d1c', 'Оранжевый'], blue: ['#2f69dc', 'Синий'], violet: ['#7b51d8', 'Фиолетовый'], green: ['#08856a', 'Зелёный'], pink: ['#d2376b', 'Розовый'], graphite: ['#535562', 'Графит'] };
const dark = () => state.settings.theme === 'dark' || (state.settings.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);

export function applyStyle() {
  const root = document.documentElement, s = state.settings;
  root.classList.toggle('dark', dark());
  root.classList.toggle('compact', Boolean(s.compact));
  root.style.setProperty('--a', (ACCENTS[s.accent] ?? ACCENTS.orange)[0]);
  root.style.fontSize = { small: '15px', normal: '16px', large: '18px' }[s.size] ?? '16px';
  document.querySelector('meta[name=theme-color]').content = dark() ? '#191a1f' : '#f8f8f7';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { applyStyle(); refresh(); });

const SIDE = [
  [null, [['', 'home', 'Главная'], ['library', 'library', 'Библиотека'], ['import', 'import', 'Импорт тестов']]],
  ['Мои занятия', [['review', 'review', 'Повторение'], ['list/errors', 'errors', 'Ошибки'], ['list/fav', 'fav', 'Избранное'], ['list/flag', 'flag', 'Отмеченные'], ['list/memo', 'notes', 'Заметки'], ['stats', 'stats', 'Статистика']]],
  [null, [['look', 'look', 'Оформление'], ['settings', 'settings', 'Настройки']]],
];
const TABS = [['', 'home', 'Главная'], ['library', 'library', 'Тесты'], ['review', 'review', 'Повторение'], ['stats', 'stats', 'Статистика'], ['settings', 'settings', 'Настройки']];
const PARENT = { folder: 'library', test: 'library', result: 'library' };
const TAB_OF = { list: 'review', look: 'settings', import: 'library' };

export function navigation(name, arg) {
  const here = name === 'list' ? `list/${arg}` : PARENT[name] ?? name;
  const tab = PARENT[name] ?? TAB_OF[name] ?? name;
  const link = (active) => ([path, ico, text]) => h('a.nav', { href: `#/${path}`, 'aria-current': path === active ? 'page' : null }, icon(ico), h('span', text));
  return [
    h('nav.side', { 'aria-label': 'Главное меню' }, h('a.logo', { href: '#/' }, svg(LOGO, 'logo-mark'), 'Testora'),
      SIDE.map(([title, links]) => h('.group', title && h('p', title), links.map(link(here)))),
      h('a.profile', { href: '#/settings' }, h('span.avatar', (state.settings.name.trim()[0] ?? 'T').toUpperCase()), h('span', h('strong', state.settings.name.trim() || 'Мой профиль'), h('small', 'Данные на устройстве')))),
    h('nav.tabs', { 'aria-label': 'Разделы' }, TABS.map(link(tab))),
  ];
}

let wantSearch = false;
export function openSearch() { wantSearch = true; go('/library'); }
export const takeSearch = () => { const w = wantSearch; wantSearch = false; return w; };

export function top(title, { back } = {}) {
  return h('header.top', back && h('a.icon-btn', { href: `#${back}`, 'aria-label': 'Назад' }, icon('back')), h('h1', title),
    h('button.search-btn', { type: 'button', 'aria-label': 'Поиск вопросов', onclick: openSearch }, icon('search'), h('span', 'Поиск вопросов'), h('kbd', 'Ctrl K')),
    h('a.icon-btn.boxed.wide', { href: '#/look', 'aria-label': 'Оформление', title: 'Оформление' }, icon('look')),
    iconBtn(dark() ? 'sun' : 'moon', dark() ? 'Светлая тема' : 'Тёмная тема', () => { state.settings.theme = dark() ? 'light' : 'dark'; save('settings'); applyStyle(); refresh(); }, { cls: 'boxed' }));
}
