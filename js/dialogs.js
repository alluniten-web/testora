// Окна: раздел, тест, вопрос, запуск решения.
import { state, save } from './store.js';
import * as M from './model.js';
import { createSession } from './session.js';
import { checkQuestion } from './parse.js';
import { h, icon, modal, field, segmented, toggle, confirmBox, nQuestions, toast } from './ui.js';
import { go, refresh } from './nav.js';

export function folderSelect(value, { exclude = [], onchange } = {}) {
  const opts = [h('option', { value: '' }, 'Без раздела')];
  const walk = (parent, depth) => {
    for (const f of M.childFolders(state.data, parent)) {
      if (exclude.includes(f.id)) continue;
      opts.push(h('option', { value: f.id }, '\u2003'.repeat(depth) + f.name));
      walk(f.id, depth + 1);
    }
  };
  walk(null, 0);
  const sel = h('select', { onchange: (e) => onchange?.(e.target.value || null) }, opts);
  sel.value = value ?? '';
  return sel;
}

export function folderDialog({ folder, parentId = null, onsaved } = {}) {
  modal(folder ? 'Изменить раздел' : 'Новый раздел', (close) => {
    const name = h('input', { value: folder?.name ?? '', required: true, maxlength: 80, placeholder: 'Например, Физиология' });
    const parent = folderSelect(folder ? folder.parentId : parentId, { exclude: folder ? M.folderIds(state.data, folder.id) : [] });
    return h('form', { onsubmit: (e) => {
      e.preventDefault();
      if (!name.value.trim()) return;
      const id = M.saveFolder(state.data, { id: folder?.id, name: name.value.trim(), parentId: parent.value || null });
      save('library'); close(); onsaved ? onsaved(id) : refresh();
    } },
    field('Название', name), field('Внутри раздела', parent),
    h('.row.end', folder && h('button.btn.danger-text', { type: 'button', onclick: async () => {
      const n = M.folderTests(state.data, folder.id).length;
      if (!await confirmBox('Удалить раздел?', `«${folder.name}» удалится вместе с подразделами. Тестов внутри: ${n}.`, 'Удалить')) return;
      M.removeFolder(state.data, folder.id); save('library'); close();
      go(folder.parentId ? `/folder/${folder.parentId}` : '/');
    } }, 'Удалить'), h('button.btn.primary', 'Сохранить')));
  });
}

export function testDialog(test) {
  modal('Изменить тест', (close) => {
    const name = h('input', { value: test.name, required: true, maxlength: 120 });
    const folder = folderSelect(test.folderId);
    return h('form', { onsubmit: (e) => {
      e.preventDefault();
      if (!name.value.trim()) return;
      M.saveTest(state.data, { ...test, name: name.value.trim(), folderId: folder.value || null });
      save('library'); close(); refresh();
    } },
    field('Название', name), field('Раздел', folder),
    h('.row.end', h('button.btn.danger-text', { type: 'button', onclick: async () => {
      if (!await confirmBox('Удалить тест?', `«${test.name}», ${nQuestions(test.questions.length)}.`, 'Удалить')) return;
      M.removeTest(state.data, test.id); save('library'); close();
      go(test.folderId ? `/folder/${test.folderId}` : '/');
    } }, 'Удалить'), h('button.btn.primary', 'Сохранить')));
  });
}

const PROBLEMS = {
  'no-text': 'Нет текста вопроса', 'few-options': 'Нужно хотя бы два заполненных варианта',
  'no-correct': 'Не отмечен правильный ответ', duplicate: 'Есть одинаковые варианты',
};
export const problemText = (w) => PROBLEMS[w];
export const isBlocking = (q) => checkQuestion(q).some((w) => w !== 'duplicate');

export function questionDialog(q, { onsave, ondelete }) {
  const draft = q ? structuredClone(q) : { text: '', options: ['', '', '', ''], correct: [0], note: '' };
  modal(q ? 'Изменить вопрос' : 'Новый вопрос', (close) => {
    const list = h('.options-edit');
    const error = h('p.error', { role: 'alert' });
    const draw = () => list.replaceChildren(...draft.options.map((o, i) => h('.option-edit',
      h('label.mark', { title: 'Правильный ответ' }, h('input', { type: 'checkbox', checked: draft.correct.includes(i), 'aria-label': `Вариант ${i + 1} правильный`, onchange: (e) => {
        draft.correct = e.target.checked ? [...draft.correct, i] : draft.correct.filter((c) => c !== i);
      } }), h('span')),
      h('textarea', { rows: 1, 'aria-label': `Вариант ${i + 1}`, value: o, oninput: (e) => { draft.options[i] = e.target.value; } }),
      h('button.icon-btn', { type: 'button', 'aria-label': `Убрать вариант ${i + 1}`, onclick: () => {
        draft.options.splice(i, 1);
        draft.correct = draft.correct.filter((c) => c !== i).map((c) => (c > i ? c - 1 : c));
        draw();
      } }, icon('close')))));
    draw();
    return h('form', { onsubmit: (e) => {
      e.preventDefault();
      const keep = draft.options.map((o, i) => i).filter((i) => draft.options[i].trim());
      const out = { ...draft, options: keep.map((i) => draft.options[i].trim()), correct: keep.flatMap((i, at) => (draft.correct.includes(i) ? [at] : [])) };
      const bad = checkQuestion(out).filter((w) => w !== 'duplicate');
      if (bad.length) { error.textContent = bad.map(problemText).join('. ') + '.'; return; }
      onsave(out); close();
    } },
    field('Вопрос', h('textarea', { rows: 3, value: draft.text, oninput: (e) => { draft.text = e.target.value; } })),
    h('p.label', 'Варианты. Закрась кружок у правильного'), list,
    h('button.btn.small', { type: 'button', onclick: () => { draft.options.push(''); draw(); list.lastChild.querySelector('textarea').focus(); } }, icon('plus'), 'Вариант'),
    field('Пояснение', h('textarea', { rows: 2, value: draft.note ?? '', oninput: (e) => { draft.note = e.target.value; } }), 'Покажется после ответа. Можно оставить пустым.'),
    error,
    h('.row.end', ondelete && h('button.btn.danger-text', { type: 'button', onclick: async () => {
      if (await confirmBox('Удалить вопрос?', draft.text, 'Удалить')) { ondelete(); close(); }
    } }, 'Удалить'), h('button.btn.primary', 'Сохранить')));
  });
}

export async function startSession(questions, options) {
  if (!questions.length) return;
  if (state.session && !state.session.finishedAt && state.session.items.some((i) => i.picked.length)
    && !await confirmBox('Начать заново?', `Незаконченное решение «${state.session.title}» пропадёт.`, 'Начать', false)) return;
  document.querySelector('.toast')?.remove();
  state.session = createSession(questions, options);
  save('session');
  go('/solve');
}

export function startDialog(questions, title) {
  if (!questions.length) { toast('Здесь пока нет вопросов'); return; }
  const saved = state.settings.start ?? {};
  const o = { mode: 'train', count: 0, minutes: 30, shuffleQuestions: true, shuffleOptions: true, ...saved };
  if (o.count >= questions.length) o.count = 0;
  modal(title, (close) => {
    const minutes = field('Время, минут', h('input', { type: 'number', min: 0, max: 600, inputmode: 'numeric', value: o.minutes, oninput: (e) => { o.minutes = Math.min(600, Math.max(0, Number(e.target.value) || 0)); } }), '0: без ограничения');
    minutes.hidden = o.mode !== 'exam';
    const counts = [10, 20, 30, 50].filter((n) => n < questions.length);
    return h('form', { onsubmit: (e) => {
      e.preventDefault();
      state.settings.start = o; save('settings'); close();
      startSession(questions, { ...o, title });
    } },
    segmented('Режим', [['train', 'Тренировка'], ['exam', 'Экзамен']], o.mode, (v) => { o.mode = v; minutes.hidden = v !== 'exam'; }),
    h('p.muted', 'В тренировке ответ виден сразу, в экзамене только в конце.'),
    minutes,
    counts.length > 0 && segmented('Сколько вопросов', [...counts.map((n) => [n, n]), [0, `Все ${questions.length}`]], o.count, (v) => { o.count = v; }),
    toggle('Перемешать вопросы', o.shuffleQuestions, (v) => { o.shuffleQuestions = v; }),
    toggle('Перемешать варианты', o.shuffleOptions, (v) => { o.shuffleOptions = v; }),
    h('.row.end', h('button.btn.primary', 'Начать')));
  });
}
