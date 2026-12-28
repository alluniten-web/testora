import { state, save } from './store.js';
import * as M from './model.js';
import { h, icon, strip, sheet, nQuestions, plural, toast } from './ui.js';
import { go, refresh } from './nav.js';
import { folderDialog, testDialog, questionDialog, startDialog } from './dialogs.js';
import { newDraft } from './import.js';

const statesOf = (tests) => M.questionsOf(tests).map((q) => M.stateOf(state.data, q.id));
export const crumbs = (folderId, self = true) => {
  const path = M.folderPath(state.data, folderId);
  return h('nav.crumbs', { 'aria-label': 'Путь' }, h('a', { href: '#/' }, 'Тесты'), (self ? path : path.slice(0, -1)).map((f) => [h('span', '/'), h('a', { href: `#/folder/${f.id}` }, f.name)]));
};
const addTest = (folderId) => { newDraft({ folderId }); go('/import'); };

function row(href, title, meta, tests, ico) {
  const st = statesOf(tests);
  return h('li', h('a.item', { href }, ico && icon(ico), h('.item-main', h('strong', title), h('small', meta), st.length > 0 && strip(st))));
}
function listing(folderId) {
  const d = state.data;
  const folders = M.childFolders(d, folderId), tests = M.childTests(d, folderId);
  if (!folders.length && !tests.length) return null;
  return h('ul.list', folders.map((f) => {
    const inside = M.folderTests(d, f.id);
    return row(`#/folder/${f.id}`, f.name, `${plural(inside.length, 'тест', 'теста', 'тестов')}, ${nQuestions(M.questionsOf(inside).length)}`, inside, 'folder');
  }), tests.map((t) => row(`#/test/${t.id}`, t.name, nQuestions(t.questions.length), [t])));
}

function today() {
  const qs = M.questionsOf(state.data.tests), s = state.session;
  const due = M.dueIn(state.data, qs), errors = M.errorsIn(state.data, qs);
  const active = s && !s.finishedAt;
  if (!active && !due.length && !errors.length) return null;
  return h('section.today', active && h('a.item.resume', { href: '#/solve' }, h('.item-main', h('strong', 'Продолжить решение'), h('small', `${s.title}: вопрос ${s.index + 1} из ${s.items.length}`))),
    due.length > 0 && h('button.item', { type: 'button', onclick: () => startDialog(due, 'Повтор на сегодня') }, h('.item-main', h('strong', 'Повторить сегодня'), h('small', nQuestions(due.length)))),
    errors.length > 0 && h('button.item', { type: 'button', onclick: () => startDialog(errors, 'Работа над ошибками') }, h('.item-main', h('strong', 'Работа над ошибками'), h('small', nQuestions(errors.length)))));
}

let query = '';
function results(q) {
  const needle = q.toLowerCase();
  const tests = state.data.tests.filter((t) => t.name.toLowerCase().includes(needle));
  const found = state.data.tests.flatMap((t) => t.questions.filter((x) => [x.text, ...x.options].some((s) => s.toLowerCase().includes(needle))).map((x) => ({ t, x })));
  if (!tests.length && !found.length) return h('p.empty', `Ничего не найдено по запросу «${q}».`);
  return [
    tests.length > 0 && h('ul.list', tests.map((t) => row(`#/test/${t.id}`, t.name, nQuestions(t.questions.length), [t]))),
    found.length > 0 && [h('h2', `Вопросы: ${found.length}`), h('ul.qlist', found.slice(0, 100).map(({ t, x }) => questionItem(t, x, t.name)))],
    found.length > 100 && h('p.muted', 'Показаны первые 100. Уточни запрос.'),
  ].filter(Boolean).flat();
}

export function home() {
  const body = h('.home');
  const draw = () => {
    if (query.trim()) { body.replaceChildren(...[results(query.trim())].flat()); return; }
    const list = listing(null);
    body.replaceChildren(...[today(), list, !list && h('.empty',
      h('.empty-sheet', { 'aria-hidden': 'true' }, sheet(['right', 'right', 'new', 'right', 'wrong', 'right', 'new', 'new', 'new', 'new'])),
      h('h2', 'Тестов пока нет'), h('p', 'Вставь текст или выбери файл Word. Testora сама разберёт вопросы и правильные ответы.'),
      h('button.btn.primary', { type: 'button', onclick: () => addTest(null) }, 'Добавить первый тест'))].filter(Boolean));
  };
  draw();
  const empty = !state.data.tests.length && !state.data.folders.length;
  return [h('header.head', h('h1', 'Тесты'), h('.row', h('button.btn', { type: 'button', onclick: () => folderDialog() }, 'Новый раздел'), !empty && h('button.btn.primary', { type: 'button', onclick: () => addTest(null) }, 'Добавить тест'))),
    !empty && h('input.search', { type: 'search', placeholder: 'Найти тест или вопрос', 'aria-label': 'Поиск', value: query, oninput: (e) => { query = e.target.value; draw(); } }), body];
}

export function folder(id) {
  const f = state.data.folders.find((x) => x.id === id);
  if (!f) return missing('Такого раздела нет.');
  const tests = M.folderTests(state.data, id), qs = M.questionsOf(tests), errors = M.errorsIn(state.data, qs);
  return [crumbs(id, false), h('header.head', h('h1', f.name, h('button.icon-btn', { type: 'button', 'aria-label': 'Изменить раздел', onclick: () => folderDialog({ folder: f }) }, icon('edit'))),
    h('.row', h('button.btn', { type: 'button', onclick: () => folderDialog({ parentId: id }) }, 'Новый подраздел'), h('button.btn', { type: 'button', onclick: () => addTest(id) }, 'Добавить тест'))),
  qs.length > 0 && h('.row', h('button.btn.primary', { type: 'button', onclick: () => startDialog(qs, f.name) }, `Решать весь раздел: ${qs.length}`), errors.length > 0 && h('button.btn', { type: 'button', onclick: () => startDialog(errors, `Ошибки: ${f.name}`) }, `Ошибки: ${errors.length}`)),
  listing(id) ?? h('p.empty', 'В разделе пусто. Добавь тест или подраздел.')];
}

export const missing = (text) => [h('p.empty', text), h('a.btn', { href: '#/' }, 'К тестам')];

export function questionItem(test, q, source) {
  const p = M.progressOf(state.data, q.id);
  return h('li.q', h('.q-body', source && h('small', source), h('p', q.text), h('p.answer', q.correct.map((c) => q.options[c]).join('; '))),
    h('button.icon-btn', { type: 'button', 'aria-label': p.fav ? 'Убрать из избранного' : 'В избранное', 'aria-pressed': String(p.fav), onclick: () => { M.toggleFav(state.data, q.id); save('progress'); refresh(); } }, icon('star', p.fav)),
    h('button.icon-btn', { type: 'button', 'aria-label': 'Изменить вопрос', onclick: () => editQuestion(test, q) }, icon('edit')));
}
function editQuestion(test, q) {
  const store = (questions) => { M.saveTest(state.data, { ...test, questions }); save('library'); refresh(); };
  questionDialog(q, { onsave: (n) => store(q ? test.questions.map((x) => (x.id === q.id ? { ...n, id: q.id } : x)) : [...test.questions, n]), ondelete: q && (() => store(test.questions.filter((x) => x.id !== q.id))) });
}

export function test(id) {
  const t = state.data.tests.find((x) => x.id === id);
  if (!t) return missing('Такого теста нет.');
  const errors = M.errorsIn(state.data, t.questions);
  const items = t.questions.map((q) => questionItem(t, q));
  return [crumbs(t.folderId), h('header.head', h('h1', t.name, h('button.icon-btn', { type: 'button', 'aria-label': 'Изменить тест', onclick: () => testDialog(t) }, icon('edit')))),
    t.questions.length > 0 && sheet(t.questions.map((q) => M.stateOf(state.data, q.id)), { onpick: (i) => { items[i].scrollIntoView({ block: 'center' }); items[i].classList.add('flash'); setTimeout(() => items[i].classList.remove('flash'), 1200); } }),
    h('.row', t.questions.length > 0 && h('button.btn.primary', { type: 'button', onclick: () => startDialog(t.questions, t.name) }, 'Решать'), errors.length > 0 && h('button.btn', { type: 'button', onclick: () => startDialog(errors, `Ошибки: ${t.name}`) }, `Ошибки: ${errors.length}`)),
    h('header.head', h('h2', nQuestions(t.questions.length)), h('.row', h('button.btn.small', { type: 'button', onclick: () => editQuestion(t, null) }, 'Новый вопрос'), h('button.btn.small', { type: 'button', onclick: () => { newDraft({ testId: t.id, name: t.name, folderId: t.folderId }); go('/import'); } }, 'Добавить из файла'))),
    h('ul.qlist', items)];
}

export function review() {
  const d = state.data, qs = M.questionsOf(d.tests);
  const due = M.dueIn(d, qs), errors = M.errorsIn(d, qs), favs = M.favsIn(d, qs);
  const card = (title, list, text, name) => h('section.block', h('h2', title), h('p.muted', list.length ? text : 'Сейчас пусто.'),
    list.length > 0 && h('button.btn.primary', { type: 'button', onclick: () => startDialog(list, name) }, `Решать: ${list.length}`));
  const byTest = d.tests.map((t) => ({ t, e: M.errorsIn(d, t.questions) })).filter((x) => x.e.length).sort((a, b) => b.e.length - a.e.length);
  return [h('header.head', h('h1', 'Повторение')),
    card('На сегодня', due, 'После ошибки вопрос возвращается через 1, 3 и 7 дней.', 'Повтор на сегодня'),
    card('Ошибки', errors, `Вопрос уходит отсюда после ${M.EXIT_STREAK} верных ответов подряд.`, 'Работа над ошибками'),
    byTest.length > 1 && h('ul.list', byTest.map(({ t, e }) => h('li', h('button.item', { type: 'button', onclick: () => startDialog(e, `Ошибки: ${t.name}`) }, h('.item-main', h('strong', t.name), h('small', `Ошибок: ${e.length}`)))))),
    card('Избранное', favs, 'Вопросы, отмеченные звёздочкой.', 'Избранное')];
}
