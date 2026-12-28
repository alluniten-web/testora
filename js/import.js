// Добавление теста: текст → правило → проверка → сохранение.
import { state, save } from './store.js';
import * as M from './model.js';
import { parseText, checkQuestion } from './parse.js';
import { docxToText, decodeText, AUTO_MARK } from './docx.js';
import { h, icon, field, segmented, nQuestions, toast, letter, confirmBox } from './ui.js';
import { go, refresh } from './nav.js';
import { folderSelect, folderDialog, questionDialog, problemText, isBlocking } from './dialogs.js';

let draft = null;
export function newDraft(init = {}) {
  draft = { testId: null, folderId: null, name: '', text: '', rule: 'first', mark: '+', custom: '', step: 1, questions: [], media: false, ...init };
}
const markOf = () => (draft.mark === 'custom' ? draft.custom.trim() : draft.mark);
const parse = () => (draft.rule === 'first'
  ? parseText(draft.text.replace(new RegExp(`^${AUTO_MARK}\\s*`, 'gm'), ''), { rule: 'first' })
  : parseText(draft.text, { rule: 'mark', mark: markOf() })).questions;

async function readFile(file) {
  try {
    const buffer = await file.arrayBuffer();
    const ext = file.name.toLowerCase().split('.').pop();
    if (ext === 'doc') throw new Error('old-doc');
    if (!['docx', 'txt'].includes(ext)) throw new Error('type');
    if (ext === 'docx') {
      const r = await docxToText(buffer);
      Object.assign(draft, { text: r.text, media: r.hasMedia }, r.marked ? { rule: 'mark', mark: AUTO_MARK } : draft.mark === AUTO_MARK ? { rule: 'first', mark: '+' } : {});
    } else Object.assign(draft, { text: decodeText(buffer), media: false });
    if (!draft.name.trim()) draft.name = file.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
    refresh();
  } catch (e) {
    console.error(e);
    toast(e.message === 'old-doc' ? 'Это старый формат .doc. Открой файл в Word и сохрани как .docx.'
      : e.message === 'type' ? 'Подходят только файлы .docx и .txt.' : 'Файл не читается. Сохрани его заново как .docx или вставь текст.');
  }
}

export function importView() {
  if (!draft) newDraft();
  return draft.step === 1 ? source() : verify();
}

function source() {
  const summary = h('p.summary', { role: 'status' });
  const next = h('button.btn.primary', { type: 'button', onclick: () => { draft.questions = parse(); draft.step = 2; refresh(); scrollTo(0, 0); } }, 'Проверить вопросы');
  const update = () => {
    const qs = parse(), bad = qs.filter((q) => q.warnings.length).length;
    summary.textContent = !draft.text.trim() ? '' : !qs.length ? 'Вопросы не найдены.' : `Распознано: ${nQuestions(qs.length)}.${bad ? ` Стоит проверить: ${bad}.` : ''}`;
    next.disabled = !qs.length;
  };
  const area = h('textarea.paste', { rows: 12, spellcheck: 'false', value: draft.text, placeholder: 'Столица Франции?\nПариж\nЛион\nНицца\n\nСледующий вопрос?\n…', oninput: (e) => { draft.text = e.target.value; update(); } });
  const marks = [['+', '+'], ['*', '*'], ['#', '#'], ['custom', 'Свой']];
  if (draft.mark === AUTO_MARK) marks.unshift([AUTO_MARK, AUTO_MARK]);
  const custom = field('Свой знак', h('input', { value: draft.custom, maxlength: 5, oninput: (e) => { draft.custom = e.target.value; update(); } }));
  const markRow = h('div', segmented('Какой знак', marks, draft.mark, (v) => { draft.mark = v; custom.hidden = v !== 'custom'; update(); }), custom);
  custom.hidden = draft.mark !== 'custom';
  markRow.hidden = draft.rule !== 'mark';
  const file = h('input', { type: 'file', accept: '.docx,.txt', onchange: (e) => e.target.files[0] && readFile(e.target.files[0]) });
  const drop = h('label.drop', { ondragover: (e) => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'), ondrop: (e) => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]); } },
    file, h('strong', 'Выбрать файл Word или TXT'), h('small', 'На компьютере можно перетащить его сюда'));
  update();
  return [h('header.head', h('h1', draft.testId ? 'Добавить вопросы' : 'Добавить тест')), drop,
    draft.media && h('p.warn', 'В файле есть картинки или формулы. Они не переносятся, проверь такие вопросы.'),
    field('Или вставь текст', area, 'Сначала вопрос, под ним варианты, каждый с новой строки. Между вопросами пустая строка.'),
    segmented('Где правильный ответ', [['first', 'Всегда первый'], ['mark', 'Помечен знаком']], draft.rule, (v) => { draft.rule = v; markRow.hidden = v !== 'mark'; update(); }),
    markRow, draft.mark === AUTO_MARK && h('p.muted', `В файле правильные варианты выделены, поэтому у них стоит знак ${AUTO_MARK}.`),
    h('.sticky', summary, h('.row', h('button.btn', { type: 'button', onclick: () => { newDraft({ testId: draft.testId, folderId: draft.folderId, name: draft.name, step: 2 }); refresh(); } }, 'Ввести вручную'), next))];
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
  return [h('header.head', h('h1', 'Проверка')), !draft.testId && [field('Название теста', name), folderBox],
    h('p.muted', draft.questions.length ? `${nQuestions(draft.questions.length)}. Нажми на кружок, чтобы сменить правильный ответ.${flagged ? ` Проверь отмеченные: ${flagged}.` : ''}` : 'Добавь первый вопрос.'),
    h('ol.verify', draft.questions.map((q, i) => {
      const warnings = checkQuestion(q);
      return h(warnings.length ? 'li.card.flagged' : 'li.card', h('.q-top', h('p.q-text', q.text || 'Без текста'), h('button.icon-btn', { type: 'button', 'aria-label': `Изменить вопрос ${i + 1}`, onclick: () => edit(i) }, icon('edit'))),
        warnings.map((w) => h('p.warn', problemText(w))),
        h('ul.opts', q.options.map((o, j) => h('li', h('button.opt', { type: 'button', 'aria-pressed': String(q.correct.includes(j)), class: q.correct.includes(j) ? 'opt right' : 'opt', onclick: () => {
          const multi = q.correct.length > 1;
          q.correct = multi ? (q.correct.includes(j) ? q.correct.filter((c) => c !== j) : [...q.correct, j]) : [j];
          refresh();
        } }, h('span.bubble', letter(j)), h('span', o))))));
    })),
    h('.sticky', h('.row', h('button.btn', { type: 'button', onclick: () => { draft.step = 1; refresh(); scrollTo(0, 0); } }, 'К тексту'), h('button.btn', { type: 'button', onclick: () => edit(null) }, 'Ещё вопрос'), h('button.btn.primary', { type: 'button', onclick: store }, 'Сохранить')))];
}
