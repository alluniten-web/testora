// Добавление теста: текст → правило → проверка → сохранение.
import { state, save } from './store.js';
import * as M from './model.js';
import { parseText, checkQuestion, hasKeys } from './parse.js';
import { AUTO_MARK } from './docx.js';
import { readTest, toDataUrl, ACCEPT } from './files.js';
import { top } from './shell.js';
import { h, icon, btn, field, segmented, nQuestions, toast, letter, confirmBox } from './ui.js';
import { go, refresh } from './nav.js';
import { folderSelect, folderDialog, questionDialog, problemText, isBlocking } from './dialogs.js';

let draft = null;
export function newDraft(init = {}) {
  draft = { testId: null, folderId: null, name: '', text: '', rule: 'first', mark: '+', custom: '', step: 1, questions: [], media: false, scanned: false, images: {}, ...init };
}
const markOf = () => (draft.mark === 'custom' ? draft.custom.trim() : draft.mark);
const parse = () => (draft.rule === 'first'
  ? parseText(draft.text.replace(new RegExp(`^${AUTO_MARK}\\s*`, 'gm'), ''), { rule: 'first' })
  : parseText(draft.text, { rule: 'mark', mark: markOf() })).questions;

const ERRORS = {
  'old-office': 'Это старый формат. Открой файл в Word или Excel и сохрани как .docx или .xlsx.',
  type: 'Такой файл не подходит. Нужен Word, PDF, Excel, CSV, TXT или фото.',
  'need-web': 'PDF и фото читает только установленное приложение, не файл Testora.html.',
};
let busy = false;
async function readFiles(files) {
  if (busy || !files.length) return;
  busy = true;
  const mine = draft, status = (t) => { const el = document.querySelector('.drop strong'); if (el) el.textContent = t; };
  document.querySelector('.drop')?.classList.add('busy');
  const texts = [];
  let marked = false;
  try {
    for (const file of files) {
      status(`Читаю: ${file.name}`);
      const r = await readTest(file, status);
      let text = r.text;
      // Номера картинок из разных файлов не должны совпадать.
      const shift = Object.keys(mine.images).length;
      for (const [n, blob] of Object.entries(r.images ?? {})) mine.images[Number(n) + shift] = await toDataUrl(blob).catch(() => null);
      if (shift && r.images) text = text.replace(/\[рис\. (\d+)\]/g, (_, n) => `[рис. ${Number(n) + shift}]`);
      texts.push(text);
      marked ||= Boolean(r.marked);
      mine.media ||= Boolean(r.hasMedia);
      mine.scanned ||= Boolean(r.scanned);
    }
    if (!texts.join('').trim()) toast('Текст в файле не найден.');
    mine.text = [mine.text.trim(), ...texts].filter(Boolean).join('\n\n');
    if (marked) Object.assign(mine, { rule: 'mark', mark: AUTO_MARK });
    if (!mine.name.trim()) mine.name = files[0].name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  } catch (e) {
    console.warn(e);
    toast(ERRORS[e.message] ?? 'Файл не читается. Проверь интернет или сохрани файл заново и попробуй ещё раз.');
  }
  busy = false;
  if (draft === mine && location.hash.startsWith('#/import')) refresh();
}

// Метка [рис. N] превращается в картинку вопроса.
function attachImages(questions) {
  const TOKEN = /\s*\[рис\. (\d+)\]/g;
  for (const q of questions) {
    const n = [...q.text.matchAll(TOKEN)].map((m) => m[1]).find((k) => draft.images[k]);
    if (n) q.img = draft.images[n];
    q.text = q.text.replace(TOKEN, (all, k) => (k in draft.images ? '' : all)).trim();
  }
  return questions;
}

export function importView() {
  if (!draft) newDraft();
  return draft.step === 1 ? source() : verify();
}

function source() {
  const keys = h('p.muted', 'В тексте есть строки «Ответ:». Для этих вопросов они важнее правила.');
  const summary = h('p.summary', { role: 'status' });
  const next = h('button.btn.primary', { type: 'button', onclick: () => { draft.questions = attachImages(parse()); draft.step = 2; refresh(); scrollTo(0, 0); } }, 'Проверить вопросы');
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
    file, icon('file'), h('strong', { 'aria-live': 'polite' }, 'Выбрать файл или фото'), h('small', 'Word, PDF, Excel, CSV, TXT, фото. Можно несколько сразу'));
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
  const folderBox = h('.row.grow', field('Раздел', folderSelect(draft.folderId, { onchange: (v) => { draft.folderId = v; } })), h('button.btn', { type: 'button', onclick: () => folderDialog({ parentId: draft.folderId, onsaved: (id) => { draft.folderId = id; refresh(); } }) }, 'Новый раздел'));
  const name = h('input', { value: draft.name, maxlength: 120, placeholder: 'Например, Тема 20. Сосуды', oninput: (e) => { draft.name = e.target.value; } });
  const edit = (i) => questionDialog(i === null ? null : draft.questions[i], {
    onsave: (q) => { if (i === null) draft.questions.push(q); else draft.questions[i] = q; refresh(); },
    ondelete: i === null ? null : () => { draft.questions.splice(i, 1); refresh(); },
  });
  const flagged = draft.questions.filter((q) => checkQuestion(q).length).length;
  const store = async () => {
    const good = draft.questions.filter((q) => !isBlocking(q)), bad = draft.questions.length - good.length;
    if (!draft.testId && !name.value.trim()) { toast('Напиши название теста'); name.focus(); return; }
    if (!good.length) { toast('Нет ни одного готового вопроса'); return; }
    if (bad && !await confirmBox('Сохранить без них?', `${nQuestions(bad)} с ошибками не сохранятся. Можно вернуться и исправить.`, 'Сохранить', false)) return;
    const old = state.data.tests.find((t) => t.id === draft.testId);
    const id = M.saveTest(state.data, old ? { ...old, questions: [...old.questions, ...good] } : { name: name.value.trim(), folderId: draft.folderId, questions: good });
    save('library');
    toast(`Сохранено: ${nQuestions(good.length)}`);
    draft = null;
    go(`/test/${id}`);
  };
  return [top('Проверка'), !draft.testId && h('section.box', field('Название теста', name), folderBox),
    h('p.muted', draft.questions.length ? `${nQuestions(draft.questions.length)}. Нажми на вариант, чтобы сменить правильный ответ.${flagged ? ` Проверь отмеченные: ${flagged}.` : ''}` : 'Добавь первый вопрос.'),
    h('ol.verify', draft.questions.map((q, i) => {
      const warnings = checkQuestion(q);
      return h(warnings.length ? 'li.box.card.flagged' : 'li.box.card', h('.q-top', h('p.q-text', q.text || 'Без текста'), h('button.icon-btn', { type: 'button', 'aria-label': `Изменить вопрос ${i + 1}`, onclick: () => edit(i) }, icon('edit'))),
        q.img && h('img.pic', { src: q.img, alt: 'Картинка к вопросу' }), warnings.map((w) => h('p.warn', problemText(w))),
        h('ul.opts', q.options.map((o, j) => h('li', h('button.opt', { type: 'button', 'aria-pressed': String(q.correct.includes(j)), class: q.correct.includes(j) ? 'opt right' : 'opt', onclick: () => {
          const multi = q.correct.length > 1;
          q.correct = multi ? (q.correct.includes(j) ? q.correct.filter((c) => c !== j) : [...q.correct, j]) : [j];
          refresh();
        } }, h('span.letter', letter(j)), h('span', o))))));
    })),
    h('.sticky', h('.row', h('button.btn', { type: 'button', onclick: () => { draft.step = 1; refresh(); scrollTo(0, 0); } }, 'К тексту'), h('button.btn', { type: 'button', onclick: () => edit(null) }, 'Ещё вопрос'), h('button.btn.primary', { type: 'button', onclick: store }, 'Сохранить')))];
}
