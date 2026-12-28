// Добавление теста: текст → правило → проверка → сохранение.
import { state, save } from './store.js';
import * as M from './model.js';
import { checkQuestion, hasKeys } from './parse.js';
import { AUTO_MARK } from './docx.js';
import { ACCEPT } from './files.js';
import { detectRule, parseWith, suggestFolder, titleOf } from './sort.js';
import { readAll, attachImages, questionCards, placeSelect, placeHint, resolvePlace, newBatch, addFiles, batchView } from './batch.js';
import { top } from './shell.js';
import { h, icon, btn, field, segmented, nQuestions, toast, confirmBox } from './ui.js';
import { go, refresh } from './nav.js';
import { questionDialog, isBlocking } from './dialogs.js';

let draft = null;
export function newDraft(init = {}) {
  draft = { testId: null, folderId: null, place: null, file: '', batch: null, name: '', text: '', rule: 'first', mark: '+', custom: '', step: 1, questions: [], media: false, scanned: false, images: {}, ...init };
}
const markOf = () => (draft.mark === 'custom' ? draft.custom.trim() : draft.mark);
const parse = () => parseWith(draft.text, { rule: draft.rule, mark: markOf() });

let busy = false;
async function readFiles(files) {
  if (busy || !files.length) return;
  busy = true;
  const mine = draft;
  document.querySelectorAll('.drop, .drop-more').forEach((el) => el.classList.add('busy'));
  const got = await readAll(files, (t) => { const el = document.querySelector('.drop strong, .drop-more span:not(.icon)'); if (el) el.textContent = `Читаю ${t}`; });
  busy = false;
  if (mine.batch) addFiles(mine.batch, got);
  else if (!mine.testId && (got.length > 1 || (mine.text.trim() && !got[0].error))) {
    // Уже загруженный или вставленный текст становится первым в списке.
    mine.batch = newBatch(mine.folderId);
    const first = mine.text.trim() && { id: M.uid(), file: mine.file || mine.name || 'Вставленный текст', text: mine.text, marked: mine.rule === 'mark' && mine.mark === AUTO_MARK, images: mine.images, media: mine.media, scanned: mine.scanned, photo: mine.scanned, error: null };
    addFiles(mine.batch, [first, ...got].filter(Boolean));
  } else mergeInto(mine, got);
  if (draft === mine && location.hash.startsWith('#/import')) refresh();
}

// Один файл или добавление в готовый тест: всё складывается в один текст.
function mergeInto(mine, got) {
  const ok = got.filter((f) => !f.error), failed = got.find((f) => f.error);
  if (failed) toast(got.length > 1 ? `${failed.file}: ${failed.error}` : failed.error);
  if (!ok.length) return;
  const fresh = !mine.text.trim(), texts = [];
  for (const f of ok) {
    // Номера картинок из разных файлов не должны совпадать.
    const shift = Object.keys(mine.images).length;
    for (const [n, img] of Object.entries(f.images)) mine.images[Number(n) + shift] = img;
    texts.push(shift ? f.text.replace(/\[рис\. (\d+)\]/g, (_, n) => `[рис. ${Number(n) + shift}]`) : f.text);
    mine.media ||= f.media;
    mine.scanned ||= f.scanned;
  }
  mine.text = [mine.text.trim(), ...texts].filter(Boolean).join('\n\n');
  mine.file ||= ok[0].file;
  if (fresh || ok.some((f) => f.marked)) {
    const found = detectRule(mine.text, ok.some((f) => f.marked));
    if (found.how !== 'first') Object.assign(mine, { rule: found.rule, mark: found.mark });
  }
  if (!mine.name.trim()) mine.name = ok[0].photo ? '' : titleOf(ok[0].file);
}

export function importView() {
  if (!draft) newDraft();
  if (draft.batch && !draft.batch.files.length) newDraft({ folderId: draft.folderId });
  if (draft.batch) return batchView(draft.batch, { onfiles: readFiles, finish: () => { draft = null; } });
  return draft.step === 1 ? source() : verify();
}

function source() {
  const keys = h('p.muted', 'В тексте есть строки «Ответ:». Для этих вопросов они важнее правила.');
  const summary = h('p.summary', { role: 'status' });
  const next = h('button.btn.primary', { type: 'button', onclick: () => { draft.questions = attachImages(parse(), draft.images); draft.step = 2; refresh(); scrollTo(0, 0); } }, 'Проверить вопросы');
  const update = () => {
    const qs = parse(), bad = qs.filter((q) => q.warnings.length).length;
    summary.textContent = !draft.text.trim() ? '' : !qs.length ? 'Вопросы не найдены.' : `Распознано: ${nQuestions(qs.length)}.${bad ? ` Стоит проверить: ${bad}.` : ''}`;
    next.disabled = !qs.length;
    keys.hidden = !hasKeys(draft.text);
  };
  const area = h('textarea.paste', { rows: 12, spellcheck: 'false', value: draft.text, placeholder: 'Столица Франции?\nПариж\nЛион\nНицца\n\nСледующий вопрос?\n…', oninput: (e) => { draft.text = e.target.value; update(); } });
  const marks = [['+', '+'], ['*', '*'], ['#', '#'], ['custom', 'Свой']];
  if (draft.mark === AUTO_MARK) marks.unshift([AUTO_MARK, AUTO_MARK]);
  const custom = field('Свой знак', h('input', { value: draft.custom, maxlength: 5, oninput: (e) => { draft.custom = e.target.value; update(); } }));
  const markRow = h('div', segmented('Какой знак', marks, draft.mark, (v) => { draft.mark = v; custom.hidden = v !== 'custom'; update(); }), custom);
  custom.hidden = draft.mark !== 'custom';
  markRow.hidden = draft.rule !== 'mark';
  const file = h('input', { type: 'file', accept: ACCEPT, multiple: true, onchange: (e) => readFiles([...e.target.files]) });
  const drop = h('label.drop', { ondragover: (e) => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'), ondrop: (e) => { e.preventDefault(); drop.classList.remove('over'); readFiles([...e.dataTransfer.files]); } },
    file, icon('file'), h('strong', { 'aria-live': 'polite' }, 'Выбрать файлы или фото'), h('small', 'Word, PDF, Excel, CSV, TXT, фото. Несколько файлов разложу по тестам и разделам'));
  update();
  return [top(draft.testId ? 'Добавить вопросы' : 'Импорт тестов'),
    h('.split', h('section.box', h('h2', 'Источник вопросов'), drop,
      draft.media && h('p.warn', 'В файле есть картинки или формулы, которые не перенеслись. Проверь такие вопросы.'),
      draft.scanned && h('p.warn', 'Текст распознан с фото. Сверь его: буквы и цифры могли прочитаться неверно.'),
      field('Или вставь текст', area, 'Вопрос, под ним варианты, каждый с новой строки. Между вопросами пустая строка. Можно добавить строку «Ответ: B».')),
    h('section.box', h('h2', 'Правила импорта'), segmented('Где правильный ответ', [['first', 'Всегда первый'], ['mark', 'Помечен знаком']], draft.rule, (v) => { draft.rule = v; markRow.hidden = v !== 'mark'; update(); }),
      markRow, draft.mark === AUTO_MARK && h('p.muted', `В файле правильные варианты выделены, поэтому у них стоит знак ${AUTO_MARK}.`), keys, summary,
      h('.stack', next, btn('Ввести вручную', () => { newDraft({ testId: draft.testId, folderId: draft.folderId, name: draft.name, step: 2 }); refresh(); }))))];
}

function verify() {
  // Раздел подбирается один раз, дальше решает человек.
  if (!draft.testId) draft.place ??= draft.folderId ? { id: draft.folderId } : draft.file ? suggestFolder(state.data.folders, draft.file, draft.questions) : { id: null };
  if (draft.place?.ask) draft.place = { id: null };
  const folderBox = !draft.testId && field('Раздел', placeSelect(draft.place, (p) => { draft.place = p; }), placeHint(draft.place));
  const name = h('input', { value: draft.name, maxlength: 120, placeholder: 'Например, Тема 20. Сосуды', oninput: (e) => { draft.name = e.target.value; } });
  const add = () => questionDialog(null, { onsave: (q) => { draft.questions.push(q); refresh(); } });
  const flagged = draft.questions.filter((q) => checkQuestion(q).length).length;
  const store = async () => {
    const good = draft.questions.filter((q) => !isBlocking(q)), bad = draft.questions.length - good.length;
    if (!draft.testId && !name.value.trim()) { toast('Напиши название теста'); name.focus(); return; }
    if (!good.length) { toast('Нет ни одного готового вопроса'); return; }
    if (bad && !await confirmBox('Сохранить без них?', `${nQuestions(bad)} с ошибками не сохранятся. Можно вернуться и исправить.`, 'Сохранить', false)) return;
    const old = state.data.tests.find((t) => t.id === draft.testId);
    const id = M.saveTest(state.data, old ? { ...old, questions: [...old.questions, ...good] } : { name: name.value.trim(), folderId: resolvePlace(draft.place), questions: good });
    save('library');
    toast(`Сохранено: ${nQuestions(good.length)}`);
    draft = null;
    go(`/test/${id}`);
  };
  return [top('Проверка'), !draft.testId && h('section.box', field('Название теста', name), folderBox),
    h('p.muted', draft.questions.length ? `${nQuestions(draft.questions.length)}. Нажми на вариант, чтобы сменить правильный ответ.${flagged ? ` Проверь отмеченные: ${flagged}.` : ''}` : 'Добавь первый вопрос.'),
    questionCards(draft.questions),
    h('.sticky', h('.row', h('button.btn', { type: 'button', onclick: () => { draft.step = 1; refresh(); scrollTo(0, 0); } }, 'К тексту'), h('button.btn', { type: 'button', onclick: add }, 'Ещё вопрос'), h('button.btn.primary', { type: 'button', onclick: store }, 'Сохранить')))];
}
