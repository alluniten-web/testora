import { state, save } from './store.js';
import * as M from './model.js';
import { h, icon, badge, btn, iconBtn, svg, strip, sheet, nQuestions, plural, toast, modal, field, segmented, confirmBox } from './ui.js';
import { MASCOT } from './mascot.js';
import { go, refresh } from './nav.js';
import { top, takeSearch } from './shell.js';
import { folderDialog, testDialog, questionDialog, startDialog, startSession, folderBadge, folderSelect, memoDialog, zoom, MODES } from './dialogs.js';
import { newDraft } from './import.js';

const statesOf = (tests) => M.questionsOf(tests).map((q) => M.stateOf(state.data, q.id));
const crumbs = (folderId, self = true) => {
  const path = M.folderPath(state.data, folderId);
  return h('nav.crumbs', { 'aria-label': 'Путь' }, h('a', { href: '#/library' }, 'Библиотека'), (self ? path : path.slice(0, -1)).map((f) => [h('span', '/'), h('a', { href: `#/folder/${f.id}` }, f.name)]));
};
const addTest = (folderId = null) => { newDraft({ folderId }); go('/import'); };
const playBtn = (qs, title) => h('button.play', { type: 'button', 'aria-label': `Решать: ${title}`, onclick: () => startDialog(qs, title) }, icon('play'));

function row(href, title, meta, tests, mark) {
  const qs = M.questionsOf(tests);
  return h('li.line', h('a.line-link', { href }, mark, h('.grow', h('strong', title), h('small', meta), qs.length > 0 && strip(statesOf(tests)))), qs.length > 0 && playBtn(qs, title));
}
const testRow = (t) => row(`#/test/${t.id}`, t.name, nQuestions(t.questions.length), [t], badge('book', 'var(--a)'));
const folderRow = (f) => {
  const inside = M.folderTests(state.data, f.id);
  return row(`#/folder/${f.id}`, f.name, `${plural(inside.length, 'тест', 'теста', 'тестов')}, ${nQuestions(M.questionsOf(inside).length)}`, inside, folderBadge(f));
};
function listing(folderId, limit = Infinity) {
  const rows = [...M.childFolders(state.data, folderId).map((f) => () => folderRow(f)), ...M.childTests(state.data, folderId).map((t) => () => testRow(t))];
  return rows.length ? h('ul.lines', rows.slice(0, limit).map((r) => r())) : null;
}

// ---- главная
export const statCards = () => {
  const d = state.data, qs = M.questionsOf(d.tests), acc = M.accuracy(d, qs);
  const solved = qs.filter((q) => { const p = M.progressOf(d, q.id); return p.right + p.wrong > 0; }).length;
  const card = (ico, color, label, value, href) => h(href ? 'a.box.stat' : '.box.stat', href ? { href } : {}, badge(ico, color), h('span', h('small', label), h('strong', value)));
  return h('.stats', card('layers', '#805aec', 'Всего вопросов', qs.length, '#/library'), card('done', '#0ba37f', 'Решено', solved, '#/stats'), card('target', '#2f7fe0', 'Точность', acc === null ? '–' : `${acc}%`, '#/stats'), card('errors', '#e5484d', 'Ошибки', M.errorsIn(d, qs).length, '#/list/errors'));
};

function today() {
  const qs = M.questionsOf(state.data.tests), s = state.session;
  const due = M.dueIn(state.data, qs), active = s && !s.finishedAt;
  if (!active && !due.length) return null;
  return h('.today', active && h('a.box.call', { href: '#/solve' }, badge('resume', 'var(--a)'), h('.grow', h('strong', 'Продолжить решение'), h('small', `${s.title}: вопрос ${s.index + 1} из ${s.items.length}`)), icon('next')),
    due.length > 0 && h('button.box.call', { type: 'button', onclick: () => startDialog(due, 'Повтор на сегодня') }, badge('review', '#0ba37f'), h('.grow', h('strong', 'Повторить сегодня'), h('small', nQuestions(due.length))), icon('next')));
}

function quickStart() {
  const o = { mode: 'train', count: 10, minutes: 30, ...state.settings.start };
  let folder = null;
  return h('section.box', h('h2.with-icon', icon('zap'), 'Быстрый старт'),
    field('Раздел', (() => { const s = folderSelect(null, { onchange: (v) => { folder = v; } }); s.options[0].textContent = 'Все разделы'; return s; })()),
    segmented('Количество вопросов', [[10, '10'], [20, '20'], [50, '50'], [0, 'Все']], [10, 20, 50, 0].includes(o.count) ? o.count : 10, (v) => { o.count = v; }),
    segmented('Режим', Object.entries(MODES).map(([k, [t]]) => [k, t]), o.mode, (v) => { o.mode = v; }),
    btn('Начать тест', () => {
      const qs = M.questionsOf(M.folderTests(state.data, folder));
      if (!qs.length) { toast('В этом разделе пока нет вопросов'); return; }
      state.settings.start = { ...state.settings.start, mode: o.mode, count: o.count };
      save('settings');
      startSession(qs, { ...o, ...state.settings.start, title: folder ? M.folderPath(state.data, folder).at(-1).name : 'Все разделы' });
    }, { ico: 'play', cls: 'primary' }));
}

export function home() {
  const name = state.settings.name.trim(), has = state.data.tests.length > 0;
  return [top('Главная'),
    h('section.hero', h('.hero-text', h('h2', name ? `Привет, ${name}!` : 'Привет!'), h('p', has ? 'Решай тесты и закрывай ошибки.' : 'Загрузи свой первый тест из Word, PDF, Excel или по фото.'),
      h('.row', btn('Добавить тест', () => addTest(), { ico: 'plus', cls: 'primary' }), btn('Новый раздел', () => folderDialog(), { ico: 'folder' }))), svg(MASCOT, 'mascot')),
    today(), statCards(),
    h('.split', h('section.box', h('.between', h('h2', 'Моя библиотека'), h('a.link', { href: '#/library' }, 'Все разделы')), listing(null, 6) ?? h('p.empty', 'Здесь появятся твои разделы и тесты.')), quickStart())];
}

// ---- библиотека
let query = '';
function results(q) {
  const needle = q.toLowerCase();
  const tests = state.data.tests.filter((t) => t.name.toLowerCase().includes(needle));
  const found = state.data.tests.flatMap((t) => t.questions.filter((x) => [x.text, ...x.options, M.progressOf(state.data, x.id).memo].some((s) => s.toLowerCase().includes(needle))).map((x) => ({ t, x })));
  if (!tests.length && !found.length) return [h('p.empty', `Ничего не найдено по запросу «${q}».`)];
  return [tests.length > 0 && h('section.box', h('h2', 'Тесты'), h('ul.lines', tests.map(testRow))),
    found.length > 0 && h('section.box', h('h2', `Вопросы: ${found.length}`), h('ul.lines', found.slice(0, 100).map(({ t, x }) => questionItem(t, x, t.name))), found.length > 100 && h('p.muted', 'Показаны первые 100. Уточни запрос.'))].filter(Boolean);
}
export function library() {
  const body = h('.stack');
  const draw = () => body.replaceChildren(...(query.trim() ? results(query.trim()) : [h('section.box', h('.between', h('h2', 'Разделы и тесты'), h('.row', btn('Раздел', () => folderDialog(), { ico: 'folder', cls: 'small' }), btn('Импорт', () => addTest(), { ico: 'import', cls: 'small primary' }))),
    listing(null) ?? h('p.empty', 'Тестов пока нет. Нажми «Импорт» и выбери файл или вставь текст.'))]));
  draw();
  const input = h('input', { type: 'search', placeholder: 'Искать в вопросах, ответах и заметках', 'aria-label': 'Поиск', value: query, oninput: (e) => { query = e.target.value; draw(); } });
  if (takeSearch()) requestAnimationFrame(() => input.focus());
  return [top('Библиотека'), h('.search-field', icon('search'), input), body];
}

export function folder(id) {
  const f = state.data.folders.find((x) => x.id === id);
  if (!f) return missing('Такого раздела нет.');
  const qs = M.questionsOf(M.folderTests(state.data, id)), errors = M.errorsIn(state.data, qs);
  return [top(f.name, { back: f.parentId ? `/folder/${f.parentId}` : '/library' }), crumbs(id, false),
    h('.row', qs.length > 0 && btn(`Решать весь раздел: ${qs.length}`, () => startDialog(qs, f.name), { ico: 'play', cls: 'primary' }), errors.length > 0 && btn(`Ошибки: ${errors.length}`, () => startDialog(errors, `Ошибки: ${f.name}`), { ico: 'errors' }), btn('Изменить', () => folderDialog({ folder: f }), { ico: 'edit' })),
    h('section.box', h('.between', h('h2', 'В разделе'), h('.row', btn('Подраздел', () => folderDialog({ parentId: id }), { ico: 'folder', cls: 'small' }), btn('Тест', () => addTest(id), { ico: 'plus', cls: 'small' }))), listing(id) ?? h('p.empty', 'В разделе пусто. Добавь тест или подраздел.'))];
}

export const missing = (text) => [top('Testora'), h('p.empty', text), h('a.btn', { href: '#/' }, 'На главную')];

// ---- вопросы
export function questionItem(test, q, source, picking) {
  const p = M.progressOf(state.data, q.id);
  const mark = (key) => () => { M.toggleMark(state.data, q.id, key); save('progress'); refresh(); };
  return h('li.line.q', picking && h('input', { type: 'checkbox', checked: picking.has(q.id), 'aria-label': 'Выбрать вопрос', onchange: (e) => { if (e.target.checked) picking.add(q.id); else picking.delete(q.id); picking.changed(); } }),
    h('.grow', source && h('small', source), h('p.q-text', q.text), q.img && h('button.pic-btn', { type: 'button', 'aria-label': 'Увеличить картинку', onclick: () => zoom(q.img) }, h('img.thumb', { src: q.img, alt: '' })), h('p.good', q.correct.map((c) => q.options[c]).join('; ')), p.memo && h('p.memo', p.memo)),
    h('.tools', iconBtn('fav', 'Избранное', mark('fav'), { on: p.fav, cls: 'star' }), iconBtn('flag', 'Отметить', mark('flag'), { on: p.flag, cls: 'flagged' }), iconBtn('notes', 'Заметка', () => memoDialog(q.id, q.text), { on: Boolean(p.memo) }), iconBtn('edit', 'Изменить вопрос', () => editQuestion(test, q))));
}
function editQuestion(test, q) {
  const store = (questions) => { M.saveTest(state.data, { ...test, questions }); save('library'); refresh(); };
  questionDialog(q, { onsave: (n) => store(q ? test.questions.map((x) => (x.id === q.id ? { ...n, id: q.id } : x)) : [...test.questions, n]), ondelete: q && (() => store(test.questions.filter((x) => x.id !== q.id))) });
}

let picking = null;
function bulkDialog(test) {
  const ids = new Set(picking);
  const each = (key, value) => { for (const id of ids) M.setMark(state.data, id, key, value); save('progress'); };
  modal(`Выбрано: ${ids.size}`, (close) => {
    const done = (text) => { picking = null; close(); refresh(); toast(text); };
    const others = state.data.tests.filter((t) => t.id !== test.id);
    const target = h('select', others.map((t) => h('option', { value: t.id }, t.name)));
    return h('.stack', btn('Решать выбранные', () => { close(); picking = null; startDialog(test.questions.filter((q) => ids.has(q.id)), 'Подборка'); }, { ico: 'play', cls: 'primary' }),
      btn('В избранное', () => { each('fav', true); done('Добавлено в избранное'); }, { ico: 'fav' }), btn('Отметить флажком', () => { each('flag', true); done('Отмечено'); }, { ico: 'flag' }),
      others.length > 0 && h('.row.grow', field('Перенести в тест', target), btn('Перенести', () => { M.moveQuestions(state.data, ids, target.value); save('library'); done('Перенесено'); })),
      btn('Удалить', async () => { if (await confirmBox('Удалить вопросы?', `Будет удалено: ${nQuestions(ids.size)}.`, 'Удалить')) { M.removeQuestions(state.data, ids); save('library'); done('Удалено'); } }, { ico: 'trash', cls: 'danger-text' }));
  });
}
export const resetPicking = () => { picking = null; };

export function test(id) {
  const t = state.data.tests.find((x) => x.id === id);
  if (!t) return missing('Такого теста нет.');
  const errors = M.errorsIn(state.data, t.questions);
  const act = btn('Действия', () => (picking.size ? bulkDialog(t) : toast('Отметь хотя бы один вопрос')), { cls: 'small primary' });
  if (picking) { picking.changed = () => { act.textContent = `Действия: ${picking.size}`; }; picking.changed(); }
  const items = t.questions.map((q) => questionItem(t, q, null, picking));
  return [top(t.name, { back: t.folderId ? `/folder/${t.folderId}` : '/library' }), crumbs(t.folderId),
    h('.row', t.questions.length > 0 && btn('Решать', () => startDialog(t.questions, t.name), { ico: 'play', cls: 'primary' }), errors.length > 0 && btn(`Ошибки: ${errors.length}`, () => startDialog(errors, `Ошибки: ${t.name}`), { ico: 'errors' }), btn('Изменить', () => testDialog(t), { ico: 'edit' })),
    t.questions.length > 0 && h('section.box', h('h2', 'Прогресс'), sheet(t.questions.map((q) => M.stateOf(state.data, q.id)), { flags: t.questions.map((q) => M.progressOf(state.data, q.id).flag), onpick: (i) => { items[i].scrollIntoView({ block: 'center' }); items[i].classList.add('flash'); setTimeout(() => items[i].classList.remove('flash'), 1200); } })),
    h('section.box', h('.between', h('h2', nQuestions(t.questions.length)), h('.row', picking ? [act, btn('Все', () => { const p = picking; t.questions.forEach((q) => p.add(q.id)); refresh(); }, { cls: 'small' }), btn('Отмена', () => { picking = null; refresh(); }, { cls: 'small' })]
      : [t.questions.length > 0 && btn('Выбрать', () => { picking = new Set(); refresh(); }, { ico: 'select', cls: 'small' }), btn('Вопрос', () => editQuestion(t, null), { ico: 'plus', cls: 'small' }), btn('Из файла', () => { newDraft({ testId: t.id, name: t.name, folderId: t.folderId }); go('/import'); }, { ico: 'import', cls: 'small' })])),
      h('ul.lines', items))];
}

// ---- занятия
const LISTS = {
  errors: ['Ошибки', 'Работа над ошибками', `Вопрос уходит отсюда после ${M.EXIT_STREAK} верных ответов подряд.`, 'Ошибок нет. Они появятся здесь после решения.'],
  fav: ['Избранное', 'Избранное', 'Вопросы со звёздочкой.', 'Нажми на звёздочку у вопроса, и он появится здесь.'],
  flag: ['Отмеченные', 'Отмеченные', 'Вопросы с флажком: в них есть сомнение.', 'Поставь флажок у вопроса, к которому хочешь вернуться.'],
  memo: ['Заметки', 'Вопросы с заметками', 'Вопросы, к которым есть заметка.', 'Добавь заметку к вопросу, и она появится здесь.'],
};
const listOf = (key, qs) => (key === 'errors' ? M.errorsIn(state.data, qs) : M.markedIn(state.data, qs, key));
export function list(key) {
  if (!LISTS[key]) return missing('Такой страницы нет.');
  const [title, session, about, empty] = LISTS[key];
  const all = listOf(key, M.questionsOf(state.data.tests)), index = M.questionIndex(state.data);
  return [top(title, { back: '/review' }), h('p.muted', all.length ? about : ''),
    all.length > 0 && h('.row', btn(`Решать: ${all.length}`, () => startDialog(all, session), { ico: 'play', cls: 'primary' }), key === 'errors' && btn('До победы', () => startSession(all, { mode: 'win', title: session }), { ico: 'trophy' })),
    h('section.box', all.length ? h('ul.lines', all.slice(0, 200).map((q) => questionItem(index.get(q.id).test, q, index.get(q.id).test.name))) : h('p.empty', empty), all.length > 200 && h('p.muted', 'Показаны первые 200.'))];
}
export function review() {
  const qs = M.questionsOf(state.data.tests), due = M.dueIn(state.data, qs);
  const card = (key, ico, color) => { const n = listOf(key, qs).length; return h('a.box.call', { href: `#/list/${key}` }, badge(ico, color), h('.grow', h('strong', LISTS[key][0]), h('small', n ? nQuestions(n) : 'Пусто')), icon('next')); };
  return [top('Повторение'),
    h('section.box.due', badge('review', '#0ba37f'), h('.grow', h('h2', due.length ? `На сегодня: ${nQuestions(due.length)}` : 'На сегодня всё'), h('p.muted', 'После ошибки вопрос возвращается через 1, 3 и 7 дней.')), due.length > 0 && btn('Повторить', () => startDialog(due, 'Повтор на сегодня'), { ico: 'play', cls: 'primary' })),
    h('.today', card('errors', 'errors', '#e5484d'), card('fav', 'fav', '#d99000'), card('flag', 'flag', '#ee5f42'), card('memo', 'notes', '#805aec'))];
}
