// Окна: раздел, тест, вопрос, запуск решения.
import { state, save } from './store.js';
import * as M from './model.js';
import { createSession } from './session.js';
import { checkQuestion } from './parse.js';
import { h, icon, badge, btn, modal, field, segmented, toggle, confirmBox, nQuestions, toast } from './ui.js';
import { go, refresh } from './nav.js';
import { toDataUrl } from './files.js';

export const COLORS = ['#8c5bed', '#ee5f42', '#0c9c83', '#2f7fe0', '#d2376b', '#b97a00'];
const FOLDER_ICONS = ['folder', 'heart', 'brain', 'dna', 'micro', 'flask', 'atom', 'book', 'lang', 'globe', 'scale', 'calc'];
const GUESS = [[/физиол|кардио|терап|сердц|kardio|fiziol/i, 'heart'], [/анатом|невро|псих|anatom/i, 'brain'], [/биохим|генет|biokim/i, 'dna'], [/гист|микроб|биолог|biolog/i, 'micro'], [/хим|фарм|kimyo/i, 'flask'], [/физик|fizika/i, 'atom'], [/англ|язык|рус|til/i, 'lang'], [/географ|истор|tarix/i, 'globe'], [/прав|huquq/i, 'scale'], [/матем|алгебр|matem/i, 'calc']];
export const guess = (name) => GUESS.find(([re]) => re.test(name))?.[1] ?? 'folder';
export const folderBadge = (f) => badge(f.icon ?? 'folder', COLORS[f.color ?? 0] ?? COLORS[0]);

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
    let ico = folder?.icon ?? 'folder', color = folder?.color ?? state.data.folders.length % COLORS.length, touched = Boolean(folder);
    const looks = h('.looks');
    const draw = () => looks.replaceChildren(
      h('.swatches', COLORS.map((c, i) => h('button', { type: 'button', class: `swatch${i === color ? ' on' : ''}`, style: `--c:${c}`, 'aria-label': `Цвет ${i + 1}`, 'aria-pressed': String(i === color), onclick: () => { color = i; draw(); } }))),
      h('.swatches', FOLDER_ICONS.map((n, i) => h('button', { type: 'button', class: `pick${n === ico ? ' on' : ''}`, style: `--c:${COLORS[color]}`, 'aria-label': `Значок ${i + 1}`, 'aria-pressed': String(n === ico), onclick: () => { ico = n; touched = true; draw(); } }, icon(n)))));
    draw();
    name.addEventListener('input', () => { if (!touched && guess(name.value) !== ico) { ico = guess(name.value); draw(); } });
    const parent = folderSelect(folder ? folder.parentId : parentId, { exclude: folder ? M.folderIds(state.data, folder.id) : [] });
    return h('form', { onsubmit: (e) => {
      e.preventDefault();
      if (!name.value.trim()) return;
      const id = M.saveFolder(state.data, { id: folder?.id, name: name.value.trim(), parentId: parent.value || null, icon: ico, color });
      save('library'); close(); onsaved ? onsaved(id) : refresh();
    } },
    field('Название', name), field('Внутри раздела', parent), h('.field', h('span', 'Цвет и значок'), looks),
    h('.row.end', folder && h('button.btn.danger-text', { type: 'button', onclick: async () => {
      const n = M.folderTests(state.data, folder.id).length;
      if (!await confirmBox('Удалить раздел?', `«${folder.name}» удалится вместе с подразделами. Тестов внутри: ${n}.`, 'Удалить')) return;
      M.removeFolder(state.data, folder.id); save('library'); close();
      go(folder.parentId ? `/folder/${folder.parentId}` : '/library');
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
      go(test.folderId ? `/folder/${test.folderId}` : '/library');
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
    const photo = h('.photo-edit');
    const drawPhoto = () => photo.replaceChildren(...[draft.img && h('img.pic', { src: draft.img, alt: 'Картинка к вопросу' }),
      h('.row', h('label.btn.small.file', icon('image'), draft.img ? 'Заменить картинку' : 'Добавить картинку', h('input', { type: 'file', accept: 'image/*', onchange: async (e) => {
        try { draft.img = await toDataUrl(e.target.files[0]); drawPhoto(); } catch { error.textContent = 'Картинка не открывается. Выбери JPG или PNG.'; }
      } })), draft.img && btn('Убрать', () => { delete draft.img; drawPhoto(); }, { cls: 'small' }))].filter(Boolean));
    drawPhoto();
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
    photo, h('p.label', 'Варианты. Отметь правильный'), list,
    h('button.btn.small', { type: 'button', onclick: () => { draft.options.push(''); draw(); list.lastChild.querySelector('textarea').focus(); } }, icon('plus'), 'Вариант'),
    field('Пояснение', h('textarea', { rows: 2, value: draft.note ?? '', oninput: (e) => { draft.note = e.target.value; } }), 'Покажется после ответа. Можно оставить пустым.'),
    error,
    h('.row.end', ondelete && h('button.btn.danger-text', { type: 'button', onclick: async () => {
      if (await confirmBox('Удалить вопрос?', draft.text, 'Удалить')) { ondelete(); close(); }
    } }, 'Удалить'), h('button.btn.primary', 'Сохранить')));
  });
}

export const MODES = {
  train: ['Тренировка', 'Ответ виден сразу.'],
  win: ['До победы', 'Вопрос с ошибкой возвращается, пока не ответишь верно.'],
  exam: ['Экзамен', 'Ответы видны только в конце.'],
};

export function memoDialog(id, title, done = refresh) {
  modal('Заметка', (close) => {
    const area = h('textarea', { rows: 5, value: M.progressOf(state.data, id).memo, 'aria-label': 'Заметка', placeholder: 'Как запомнить, где искать, на чём ошибка' });
    return h('form', { onsubmit: (e) => { e.preventDefault(); M.setMark(state.data, id, 'memo', area.value.trim()); save('progress'); close(); done(); } }, h('p.muted', title), area, h('.row.end', h('button.btn.primary', 'Сохранить')));
  });
}
export const zoom = (src) => modal('Картинка', () => h('img.full', { src, alt: 'Картинка к вопросу' }));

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
    const about = h('p.muted', MODES[o.mode][1]);
    const counts = [10, 20, 30, 50].filter((n) => n < questions.length);
    return h('form', { onsubmit: (e) => {
      e.preventDefault();
      state.settings.start = o; save('settings'); close();
      startSession(questions, { ...o, title });
    } },
    segmented('Режим', Object.entries(MODES).map(([k, [t]]) => [k, t]), o.mode, (v) => { o.mode = v; minutes.hidden = v !== 'exam'; about.textContent = MODES[v][1]; }),
    about,
    minutes,
    counts.length > 0 && segmented('Сколько вопросов', [...counts.map((n) => [n, n]), [0, `Все ${questions.length}`]], o.count, (v) => { o.count = v; }),
    toggle('Перемешать вопросы', o.shuffleQuestions, (v) => { o.shuffleQuestions = v; }),
    toggle('Перемешать варианты', o.shuffleOptions, (v) => { o.shuffleOptions = v; }),
    h('.row.end', h('button.btn.primary', 'Начать')));
  });
}
