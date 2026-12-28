// Несколько файлов сразу: каждый становится тестом, раздел и правило ответа подбираются сами.
import { state, save } from './store.js';
import * as M from './model.js';
import { checkQuestion } from './parse.js';
import { AUTO_MARK } from './docx.js';
import { readTest, toDataUrl, ACCEPT } from './files.js';
import { detectRule, parseWith, suggestFolder, titleOf } from './sort.js';
import { top } from './shell.js';
import { h, icon, btn, iconBtn, field, segmented, modal, nQuestions, plural, toast, letter, confirmBox } from './ui.js';
import { go, refresh } from './nav.js';
import { folderSelect, folderDialog, questionDialog, problemText, isBlocking, guess, COLORS } from './dialogs.js';

const ERRORS = {
  'old-office': 'Это старый формат. Открой файл в Word или Excel и сохрани как .docx или .xlsx.',
  type: 'Такой файл не подходит. Нужен Word, PDF, Excel, CSV, TXT или фото.',
  'need-web': 'PDF и фото читает только установленное приложение, не файл Testora.html.',
};
const nTests = (n) => plural(n, 'тест', 'теста', 'тестов');

// Читает файлы по очереди. Ошибка одного файла не мешает остальным.
export async function readAll(files, status) {
  const out = [], sorted = files.length > 1 ? [...files].sort((a, b) => a.name.localeCompare(b.name, 'ru', { numeric: true })) : files;
  for (const [i, file] of sorted.entries()) {
    const say = (t) => status(`${sorted.length > 1 ? `${i + 1} из ${sorted.length}. ` : ''}${file.name}${t ? `: ${t}` : ''}`);
    say('');
    try {
      const r = await readTest(file, say), images = {};
      for (const [n, blob] of Object.entries(r.images ?? {})) images[n] = await toDataUrl(blob).catch(() => null);
      out.push({ id: M.uid(), file: file.name, text: r.text, marked: Boolean(r.marked), images, media: Boolean(r.hasMedia), scanned: Boolean(r.scanned), photo: file.type.startsWith('image/') || /\.(?:jpe?g|png|heic|webp)$/i.test(file.name), error: r.text.trim() ? null : 'Текст в файле не найден.' });
    } catch (e) {
      if (!ERRORS[e.message]) console.warn(e);
      out.push({ id: M.uid(), file: file.name, text: '', images: {}, error: ERRORS[e.message] ?? 'Файл не читается. Проверь интернет или сохрани файл заново и попробуй ещё раз.' });
    }
  }
  return out;
}

// Метка [рис. N] превращается в картинку вопроса.
export function attachImages(questions, images) {
  const TOKEN = /\s*\[рис\. (\d+)\]/g;
  for (const q of questions) {
    const n = [...q.text.matchAll(TOKEN)].map((m) => m[1]).find((k) => images[k]);
    if (n) q.img = images[n];
    q.text = q.text.replace(TOKEN, (all, k) => (k in images ? '' : all)).trim();
  }
  return questions;
}

// Карточки вопросов для проверки. Меняет переданный список.
export function questionCards(questions, changed = () => {}) {
  const done = () => { changed(); refresh(); };
  return h('ol.verify', questions.map((q, i) => {
    const warnings = checkQuestion(q);
    const edit = () => questionDialog(q, { onsave: (n) => { questions[i] = n; done(); }, ondelete: () => { questions.splice(i, 1); done(); } });
    return h(warnings.length ? 'li.box.card.flagged' : 'li.box.card', h('.q-top', h('p.q-text', q.text || 'Без текста'), h('button.icon-btn', { type: 'button', 'aria-label': `Изменить вопрос ${i + 1}`, onclick: edit }, icon('edit'))),
      q.img && h('img.pic', { src: q.img, alt: 'Картинка к вопросу' }), warnings.map((w) => h('p.warn', problemText(w))),
      h('ul.opts', q.options.map((o, j) => h('li', h('button.opt', { type: 'button', 'aria-pressed': String(q.correct.includes(j)), class: q.correct.includes(j) ? 'opt right' : 'opt', onclick: () => {
        q.correct = q.correct.length > 1 ? (q.correct.includes(j) ? q.correct.filter((c) => c !== j) : [...q.correct, j]) : [j];
        done();
      } }, h('span.letter', letter(j)), h('span', o))))));
  }));
}

// ---- выбор раздела. place: {id} | {create} | {ask}
export function placeSelect(place, onpick, creates = []) {
  const sel = folderSelect(place.id ?? null), value = place.create ? `+${place.create}` : place.ask ? '?' : place.id ?? '';
  const names = [...new Set([place.create, ...creates].filter(Boolean))].filter((n) => !state.data.folders.some((f) => !f.parentId && f.name === n));
  sel.prepend(...names.map((n) => h('option', { value: `+${n}` }, `Создать «${n}»`)));
  if (place.ask) sel.prepend(h('option', { value: '?' }, 'Выбери раздел'));
  sel.append(h('option', { value: '*' }, 'Новый раздел…'));
  sel.value = value;
  if (sel.selectedIndex < 0) sel.value = '';
  sel.addEventListener('change', () => {
    const v = sel.value;
    if (v === '*') { sel.value = value; folderDialog({ onsaved: (id) => { onpick({ id }); refresh(); } }); return; }
    onpick(v === '?' ? { ask: true } : v.startsWith('+') ? { create: v.slice(1) } : { id: v || null });
    refresh();
  });
  return sel;
}
export function resolvePlace(place) {
  if (!place.create) return place.id ?? null;
  const ready = state.data.folders.find((f) => !f.parentId && f.name === place.create);
  return ready?.id ?? M.saveFolder(state.data, { name: place.create, icon: guess(place.create), color: state.data.folders.length % COLORS.length });
}
export const placeHint = (p) => (p.why === 'questions' ? 'Подобран по вопросам, проверь.' : p.why === 'name' && !p.ask ? 'Подобран по названию файла.' : null);

// ---- список файлов
export const newBatch = (folderId = null) => ({ files: [], group: null, items: new Map(), open: null, folderId });

function groupsOf(b) {
  const ok = b.files.filter((f) => !f.error), photos = ok.filter((f) => f.photo);
  if (b.group === 'all') return ok.length ? [ok] : [];
  if (b.group !== 'photos') return ok.map((f) => [f]);
  return ok.filter((f) => !f.photo || f === photos[0]).map((f) => (f.photo ? photos : [f]));
}

function parseItem(item) {
  const rules = [];
  item.questions = item.parts.flatMap((p) => {
    const auto = detectRule(p.text, p.marked);
    rules.push(auto.how);
    const rule = item.rule === 'auto' ? auto : item.rule === 'first' ? { rule: 'first' } : { rule: 'mark', mark: item.rule };
    return attachImages(parseWith(p.text, rule), p.images);
  });
  item.how = [...new Set(rules)];
  item.edited = false;
}

function makeItem(b, files) {
  const photos = files.length > 1 && files.every((f) => f.photo);
  // Страницы на фото продолжают друг друга, поэтому читаются как один текст.
  const parts = photos ? [{ text: files.map((f) => f.text).join('\n\n'), marked: false, images: {} }] : files.map((f) => ({ text: f.text, marked: f.marked, images: f.images }));
  const day = new Date().toLocaleDateString('ru', { day: 'numeric', month: 'long' });
  const item = { files, parts, rule: 'auto', name: files[0].photo ? `Фото, ${day}` : titleOf(files[0].file) || 'Новый тест' };
  parseItem(item);
  // В общем тесте раздел берётся, только если на нём сходятся все файлы.
  const guesses = photos ? [suggestFolder(state.data.folders, '', item.questions)] : files.map((f, i) => suggestFolder(state.data.folders, f.file, files.length > 1 ? parseWith(parts[i].text, detectRule(parts[i].text, parts[i].marked)) : item.questions));
  const agree = guesses.every((g) => g.id === guesses[0].id && g.create === guesses[0].create);
  item.place = b.folderId ? { id: b.folderId } : agree ? guesses[0] : { ask: true };
  return item;
}

function itemsOf(b) {
  const items = groupsOf(b).map((files) => {
    const key = files.map((f) => f.id).join();
    // Готовые карточки хранятся, чтобы смена группировки не теряла правки.
    if (!b.items.has(key)) b.items.set(key, makeItem(b, files));
    return b.items.get(key);
  });
  for (const i of items) if (i.place.id && !state.data.folders.some((f) => f.id === i.place.id)) i.place = { ask: true };
  // Предложенный раздел уже мог появиться.
  for (const i of items) { const f = i.place.create && state.data.folders.find((x) => !x.parentId && x.name === i.place.create); if (f) i.place = { id: f.id }; }
  return items;
}

export function addFiles(b, files) {
  b.files.push(...files);
  const photos = b.files.filter((f) => f.photo && !f.error).length;
  b.group ??= photos > 1 ? 'photos' : null;
}

const HOW = { styled: 'выделен в файле', keys: 'строка «Ответ:»', first: 'первый вариант', '+': 'знак +', '*': 'знак *', '#': 'знак #' };

function textDialog(item) {
  modal('Текст файла', (close) => {
    const areas = item.parts.map((p) => h('textarea.paste', { spellcheck: 'false', value: p.text, 'aria-label': 'Текст' }));
    return h('form', { onsubmit: async (e) => {
      e.preventDefault();
      if (item.edited && !await confirmBox('Разобрать заново?', 'Исправления в вопросах этого теста пропадут.', 'Разобрать')) return;
      areas.forEach((a, i) => { item.parts[i].text = a.value; });
      parseItem(item); close(); refresh();
    } }, h('p.muted', 'Исправь текст, и вопросы разберутся заново.'), areas, h('.row.end', h('button.btn.primary', 'Разобрать')));
  });
}

function card(b, item, creates) {
  const bad = item.questions.filter((q) => checkQuestion(q).length).length;
  const twin = !item.place.create && !item.place.ask && state.data.tests.some((t) => (t.folderId ?? null) === (item.place.id ?? null) && t.name.trim().toLowerCase() === item.name.trim().toLowerCase());
  const rules = h('select', { onchange: async (e) => {
    const v = e.target.value;
    if (item.edited && !await confirmBox('Сменить правило?', 'Исправления в вопросах этого теста пропадут.', 'Сменить')) { refresh(); return; }
    item.rule = v; parseItem(item); refresh();
  } }, h('option', { value: 'auto' }, `Найден сам: ${item.how.map((x) => HOW[x]).join(', ')}`), h('option', { value: 'first' }, 'Всегда первый вариант'),
  item.parts.some((p) => p.marked) && h('option', { value: AUTO_MARK }, 'Выделен в файле'), ['+', '*', '#'].map((m) => h('option', { value: m }, `Со знаком ${m}`)));
  rules.value = item.rule;
  const names = item.files.map((f) => f.file);
  return h('li', { class: `box file-card${item.place.ask && item.questions.length ? ' flagged' : ''}` },
    h('.between', h('small.file-name', names.length > 2 ? `${names[0]} и ещё ${names.length - 1}` : names.join(', ')), iconBtn('close', `Убрать ${names[0]}`, () => {
      const before = b.files;
      b.files = b.files.filter((f) => !item.files.includes(f));
      refresh();
      toast('Убрано из списка', { label: 'Вернуть', run: () => { b.files = before; if (location.hash.startsWith('#/import')) refresh(); } });
    })),
    field('Название теста', h('input', { value: item.name, maxlength: 120, oninput: (e) => { item.name = e.target.value; } })),
    h('.pair', field('Раздел', placeSelect(item.place, (p) => { item.place = p; }, creates), item.place.ask ? 'Предмет не определился. Выбери раздел.' : placeHint(item.place)), field('Правильный ответ', rules)),
    twin && h('p.warn', 'В этом разделе уже есть тест с таким названием. Сохранится ещё один.'),
    item.files.some((f) => f.media) && h('p.warn', 'В файле есть картинки или формулы, которые не перенеслись.'),
    item.files.some((f) => f.scanned) && h('p.warn', 'Текст распознан с картинки. Сверь вопросы.'),
    h('.between', h('strong', item.questions.length ? nQuestions(item.questions.length) : 'Вопросы не найдены', bad > 0 && h('span.tag', `проверить: ${bad}`)),
      h('.row', btn('Текст', () => textDialog(item), { ico: 'edit', cls: 'small' }), item.questions.length > 0 && btn('Вопросы', () => { b.open = item; refresh(); scrollTo(0, 0); }, { ico: 'check', cls: 'small' }))));
}

async function saveAll(items, finish) {
  const ready = items.filter((i) => i.questions.some((q) => !isBlocking(q)));
  if (!ready.length) { toast('Нет ни одного готового вопроса'); return; }
  const lost = items.indexOf(ready.find((i) => i.place.ask || !i.name.trim()));
  if (lost >= 0) {
    toast(items[lost].place.ask ? 'Выбери раздел для отмеченного теста' : 'Напиши название теста');
    const el = document.querySelectorAll('.file-card')[lost];
    el.scrollIntoView({ block: 'center' });
    el.querySelector(items[lost].place.ask ? 'select' : 'input').focus({ preventScroll: true });
    return;
  }
  const bad = items.reduce((n, i) => n + i.questions.filter(isBlocking).length, 0);
  if (bad && !await confirmBox('Сохранить без них?', `${nQuestions(bad)} с ошибками не сохранятся. Можно вернуться и исправить.`, 'Сохранить', false)) return;
  let count = 0;
  const places = new Set();
  for (const i of ready) {
    const questions = i.questions.filter((q) => !isBlocking(q)), folderId = resolvePlace(i.place);
    M.saveTest(state.data, { name: i.name.trim(), folderId, questions });
    count += questions.length;
    places.add(folderId);
  }
  save('library');
  finish();
  go(places.size === 1 && [...places][0] ? `/folder/${[...places][0]}` : '/library');
  toast(`Сохранено: ${nTests(ready.length)}, ${nQuestions(count)}`);
}

export function batchView(b, { onfiles, finish }) {
  const items = itemsOf(b), failed = b.files.filter((f) => f.error);
  if (b.open && !items.includes(b.open)) b.open = null;
  if (b.open) {
    const item = b.open, back = () => { b.open = null; refresh(); scrollTo(0, 0); };
    return [top('Проверка'), h('p.muted', `${item.name}. ${nQuestions(item.questions.length)}. Нажми на вариант, чтобы сменить правильный ответ.`),
      questionCards(item.questions, () => { item.edited = true; }), h('.sticky', h('.row', btn('К списку файлов', back, { ico: 'back', cls: 'primary' })))];
  }
  const good = b.files.filter((f) => !f.error), photos = good.filter((f) => f.photo).length;
  const modes = [['separate', 'Каждый файл отдельно'], photos > 1 && ['photos', photos === good.length ? 'Все фото в один тест' : 'Фото в один тест'], good.length > 1 && photos < good.length && ['all', 'Всё в один тест']].filter(Boolean);
  const creates = items.map((i) => i.place.create).filter(Boolean), ready = items.filter((i) => i.questions.length).length;
  const all = placeSelect({ ask: true }, (p) => { for (const i of items) i.place = p; }, creates);
  all.options[0].textContent = 'Не менять';
  return [top('Распределение'),
    h('p.muted', items.length ? 'Проверь разделы и названия, потом сохрани всё сразу.' : 'В списке нет готовых файлов.'),
    modes.length > 1 && h('section.box', segmented('Как разложить', modes, b.group ?? 'separate', (v) => { b.group = v; refresh(); }), items.length > 1 && field('Один раздел для всех', all)),
    failed.length > 0 && h('section.box', h('h2', `Не прочитались: ${failed.length}`), h('ul.lines', failed.map((f) => h('li.line', h('.grow', h('strong', f.file), h('small', f.error)), iconBtn('close', `Убрать ${f.file}`, () => { b.files = b.files.filter((x) => x !== f); refresh(); }))))),
    h('ul.verify', items.map((i) => card(b, i, creates))),
    h('.sticky', h('.row', btn('Отмена', async () => { if (await confirmBox('Убрать все файлы?', 'Сами файлы останутся на устройстве, в Testora они не сохранятся.', 'Убрать')) { finish(); refresh(); } }),
      h('label.btn.file.drop-more', icon('plus'), h('span', { 'aria-live': 'polite' }, 'Ещё файлы'), h('input', { type: 'file', accept: ACCEPT, multiple: true, onchange: (e) => onfiles([...e.target.files]) })),
      btn(`Сохранить: ${ready}`, () => saveAll(items, finish), { cls: 'primary', disabled: !ready })))];
}
