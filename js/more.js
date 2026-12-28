// Статистика и настройки.
import { state, save } from './store.js';
import * as M from './model.js';
import { h, icon, btn, field, toggle, segmented, toast, confirmBox, modal, plural, nQuestions, clock, letter } from './ui.js';
import { top, applyStyle, ACCENTS } from './shell.js';
import { statCards } from './library.js';
import { MODES } from './dialogs.js';
import { refresh } from './nav.js';

export function stats() {
  const d = state.data, qs = M.questionsOf(d.tests);
  const count = (list) => list.reduce((a, q) => { a[M.stateOf(d, q.id)]++; return a; }, { right: 0, wrong: 0, new: 0 });
  const all = count(qs), days = M.dayStreak(d);
  const bar = (c, n) => h('.bar', { role: 'img', 'aria-label': `Верно ${c.right}, ошибок ${c.wrong}, не решено ${c.new}` }, ['right', 'wrong', 'new'].map((k) => c[k] > 0 && h(`i.${k}`, { style: `flex-grow:${c[k] / n}` })));
  const line = (name, list) => { const c = count(list); return h('li.line.part', h('.between', h('strong', name), h('small', `верно ${c.right} из ${list.length}${c.wrong ? `, ошибок ${c.wrong}` : ''}`)), bar(c, list.length)); };
  const groups = [...M.childFolders(d, null).map((f) => [f.name, M.questionsOf(M.folderTests(d, f.id))]), ...M.childTests(d, null).map((t) => [t.name, t.questions])].filter(([, l]) => l.length);
  if (!qs.length) return [top('Статистика'), statCards(), h('p.empty', 'Статистика появится, когда добавишь и решишь первый тест.')];
  const week = M.activity(d), peak = Math.max(1, ...week.map((w) => w.count));
  return [top('Статистика'), statCards(),
    h('.split', h('section.box', h('h2', 'Активность за неделю'), h('.week', { role: 'img', 'aria-label': week.map((w) => `${new Date(w.day).toLocaleDateString('ru', { weekday: 'long' })}: ${w.count}`).join(', ') }, week.map((w) => h('div', h('b', w.count), h('i', { style: `height:${w.count ? Math.max(4, w.count / peak * 100) : 1.5}%` }), h('small', new Date(w.day).toLocaleDateString('ru', { weekday: 'short' }))))),
      h('p.muted', days > 1 ? `Занятия ${plural(days, 'день', 'дня', 'дней')} подряд.` : 'Решай каждый день, и здесь появится серия.')), calendar(d)),
    h('section.box', h('h2', 'По разделам'), bar(all, qs.length), h('.legend', h('span', h('i.right'), `верно ${all.right}`), h('span', h('i.wrong'), `в ошибках ${all.wrong}`), h('span', h('i.new'), `не решено ${all.new}`)), h('ul.lines', groups.map(([n, l]) => line(n, l)))),
    d.sessions.length > 0 && h('section.box', h('h2', 'История'), h('.table', h('table', h('thead', h('tr', ['Дата', 'Тест', 'Верно', 'Время'].map((x) => h('th', x)))), h('tbody', d.sessions.slice(-30).reverse().map((s) => h('tr', h('td', new Date(s.date).toLocaleDateString('ru', { day: 'numeric', month: 'short' })), h('td', s.title, h('small', MODES[s.mode][0])), h('td', `${s.right}/${s.total}`), h('td', clock(s.ms))))))))];
}

function calendar(d) {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth(), counts = {};
  for (const s of d.sessions) { const t = new Date(s.date); if (t.getFullYear() === y && t.getMonth() === m) counts[t.getDate()] = (counts[t.getDate()] ?? 0) + s.total; }
  return h('section.box', h('h2', `Календарь: ${now.toLocaleDateString('ru', { month: 'long' })}`), h('.calendar', ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((x) => h('small', x)), Array.from({ length: (new Date(y, m, 1).getDay() + 6) % 7 }, () => h('span')),
    Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => h('span', { class: `day${counts[i + 1] ? ' on' : ''}${i + 1 === now.getDate() ? ' now' : ''}`, title: counts[i + 1] ? `Решено: ${counts[i + 1]}` : null }, i + 1))));
}

export function look() {
  const s = state.settings;
  const set = (key, value) => { s[key] = value; save('settings'); applyStyle(); };
  return [top('Оформление', { back: '/settings' }), h('.split', h('section.box',
    segmented('Тема', [['auto', 'Как в системе'], ['light', 'Светлая'], ['dark', 'Тёмная']], s.theme, (v) => { set('theme', v); refresh(); }),
    h('.field', h('span', 'Цвет акцента'), h('.swatches', Object.entries(ACCENTS).map(([k, [c, name]]) => h('button', { type: 'button', class: `swatch${k === s.accent ? ' on' : ''}`, style: `--c:${c}`, 'aria-label': name, title: name, 'aria-pressed': String(k === s.accent), onclick: () => { set('accent', k); refresh(); } })))),
    segmented('Размер текста', [['small', 'Мелкий'], ['normal', 'Обычный'], ['large', 'Крупный']], s.size, (v) => set('size', v)),
    toggle('Компактные отступы', s.compact, (v) => set('compact', v))),
  h('section.box', h('h2', 'Как это выглядит'), h('p.q-text', 'Какой вариант ответа верный?'), h('ul.opts', ['Первый вариант', 'Второй вариант'].map((o, i) => h('li', h('span', { class: i ? 'opt' : 'opt chosen' }, h('span.letter', letter(i)), h('span', o))))), h('a.btn.primary', { href: '#/' }, 'На главную')))];
}

async function exportData() {
  const name = `testora-${new Date().toLocaleDateString('sv')}.json`;
  const file = new File([JSON.stringify({ app: 'testora', version: 1, ...state.data })], name, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = h('a', { href: URL.createObjectURL(file), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
async function importData(file) {
  let data;
  try { data = M.normalize(JSON.parse(await file.text())); } catch { toast('Это не копия Testora или файл повреждён.'); return; }
  const apply = (next, text) => { Object.assign(state.data, next); save('library', 'progress'); refresh(); toast(text); };
  modal('Загрузить копию', (close) => [h('p', `В файле: ${plural(data.tests.length, 'тест', 'теста', 'тестов')}, ${nQuestions(M.questionsOf(data.tests).length)}.`),
    h('p.muted', 'Объединение добавит новое и оставит самый свежий прогресс. Замена сотрёт то, что есть на этом устройстве.'),
    h('.row.end', h('button.btn.danger-text', { type: 'button', onclick: async () => { if (await confirmBox('Заменить всё?', 'Тесты и прогресс на этом устройстве будут стёрты.', 'Заменить')) { close(); apply(data, 'Данные заменены'); } } }, 'Заменить всё'),
      h('button.btn.primary', { type: 'button', onclick: () => { close(); apply(M.mergeData(state.data, data), 'Данные объединены'); } }, 'Объединить'))]);
}

let installEvent = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; if (location.hash === '#/settings') refresh(); });

export function settings() {
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const web = location.protocol.startsWith('http');
  return [top('Настройки'),
    h('section.box', h('h2', 'Профиль'), field('Имя для приветствия', h('input', { value: state.settings.name, maxlength: 30, placeholder: 'Как к тебе обращаться', oninput: (e) => { state.settings.name = e.target.value; }, onchange: () => { save('settings'); refresh(); } })), h('.row', h('a.btn', { href: '#/look' }, icon('look'), 'Оформление'))),
    h('section.box', h('h2', 'Перенос и копия'), h('p.muted', 'Тесты и прогресс хранятся только на этом устройстве. Чтобы перенести их между iPhone и компьютером, сохрани файл здесь и загрузи его там.'),
      h('.row', btn('Сохранить копию', exportData, { ico: 'save', cls: 'primary' }), h('label.btn.file', icon('import'), 'Загрузить копию', h('input', { type: 'file', accept: '.json,application/json', onchange: (e) => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ''; } })))),
    !installed && web && h('section.box', h('h2', 'Установка'), ios ? h('p', 'Открой эту страницу в Safari, нажми «Поделиться», затем «На экран „Домой“». Сделай это до добавления тестов: у иконки своё хранилище.')
      : installEvent ? btn('Установить на компьютер', async () => { const e = installEvent; installEvent = null; await e.prompt(); refresh(); }, { cls: 'primary' }) : h('p', 'В Chrome или Edge нажми значок установки справа в адресной строке.')),
    h('section.box', h('h2', 'Клавиши'), h('p', h('kbd', '1'), '–', h('kbd', '9'), ' выбрать вариант, ', h('kbd', 'Enter'), ' дальше, ', h('kbd', '←'), ' ', h('kbd', '→'), ' между вопросами, ', h('kbd', 'Ctrl K'), ' поиск.'))];
}
