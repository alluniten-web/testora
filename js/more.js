// Статистика и настройки.
import { state, save } from './store.js';
import * as M from './model.js';
import { h, segmented, toast, confirmBox, modal, plural, nQuestions, clock } from './ui.js';
import { refresh } from './nav.js';

export function stats() {
  const d = state.data, qs = M.questionsOf(d.tests);
  const count = (list) => list.reduce((a, q) => { a[M.stateOf(d, q.id)]++; return a; }, { right: 0, wrong: 0, new: 0 });
  const all = count(qs), days = M.dayStreak(d);
  const bar = (c, n) => h('.bar', { role: 'img', 'aria-label': `Верно ${c.right}, ошибок ${c.wrong}, не решено ${c.new}` }, ['right', 'wrong', 'new'].map((k) => c[k] > 0 && h(`i.${k}`, { style: `flex-grow:${c[k] / n}` })));
  const line = (name, list) => { const c = count(list); return h('li.stat', h('.stat-top', h('strong', name), h('small', `верно ${c.right} из ${list.length}${c.wrong ? `, ошибок ${c.wrong}` : ''}`)), bar(c, list.length)); };
  const groups = [...M.childFolders(d, null).map((f) => [f.name, M.questionsOf(M.folderTests(d, f.id))]), ...M.childTests(d, null).map((t) => [t.name, t.questions])].filter(([, l]) => l.length);
  if (!qs.length) return [h('header.head', h('h1', 'Статистика')), h('p.empty', 'Статистика появится, когда добавишь и решишь первый тест.')];
  return [h('header.head', h('h1', 'Статистика')),
    h('section.block', h('p.lead', `Верно решено ${all.right} из ${nQuestions(qs.length)}. ${all.wrong ? `В ошибках ${all.wrong}. ` : ''}${days > 1 ? `Занятия ${plural(days, 'день', 'дня', 'дней')} подряд.` : ''}`), bar(all, qs.length),
      h('.legend', h('span', h('i.right'), 'верно'), h('span', h('i.wrong'), 'в ошибках'), h('span', h('i.new'), 'не решено'))),
    h('h2', 'По разделам'), h('ul.list.plain', groups.map(([n, l]) => line(n, l))),
    d.sessions.length > 0 && [h('h2', 'Последние решения'), h('.table', h('table', h('thead', h('tr', ['Дата', 'Тест', 'Верно', 'Время'].map((x) => h('th', x)))), h('tbody', d.sessions.slice(-20).reverse().map((s) => h('tr', h('td', new Date(s.date).toLocaleDateString('ru', { day: 'numeric', month: 'short' })), h('td', s.title, s.mode === 'exam' && h('small', 'экзамен')), h('td', `${s.right}/${s.total}`), h('td', clock(s.ms)))))))]];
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
  return [h('header.head', h('h1', 'Настройки')),
    h('section.block', segmented('Тема', [['auto', 'Как в системе'], ['light', 'Светлая'], ['dark', 'Тёмная']], state.settings.theme, (v) => { state.settings.theme = v; save('settings'); applyTheme(); })),
    h('section.block', h('h2', 'Перенос и копия'), h('p.muted', 'Тесты и прогресс хранятся только на этом устройстве. Чтобы перенести их между iPhone и компьютером, сохрани файл здесь и загрузи его там.'),
      h('.row', h('button.btn.primary', { type: 'button', onclick: exportData }, 'Сохранить копию'), h('label.btn.file', 'Загрузить копию', h('input', { type: 'file', accept: '.json,application/json', onchange: (e) => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ''; } })))),
    !installed && web && h('section.block', h('h2', 'Установка'), ios ? h('p', 'Открой эту страницу в Safari, нажми «Поделиться», затем «На экран „Домой“». Сделай это до добавления тестов: у иконки своё хранилище.')
      : installEvent ? h('button.btn.primary', { type: 'button', onclick: async () => { const e = installEvent; installEvent = null; await e.prompt(); refresh(); } }, 'Установить на компьютер') : h('p', 'В Chrome или Edge нажми значок установки справа в адресной строке.')),
    h('section.block', h('h2', 'Клавиши при решении'), h('p', h('kbd', '1'), '–', h('kbd', '9'), ' выбрать вариант, ', h('kbd', 'Enter'), ' дальше, ', h('kbd', '←'), ' ', h('kbd', '→'), ' между вопросами.'))];
}

export function applyTheme() {
  const t = state.settings.theme;
  if (t === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
}
