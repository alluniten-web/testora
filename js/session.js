// Одно решение теста. Хранит копию вопросов, поэтому правка теста его не ломает.
import { uid } from './model.js';

export function shuffle(list, random = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function createSession(questions, { mode = 'train', title = '', count = 0, shuffleQuestions = true, shuffleOptions = true, minutes = 0, now = Date.now(), random = Math.random } = {}) {
  let list = shuffleQuestions ? shuffle(questions, random) : [...questions];
  if (count > 0) list = list.slice(0, count);
  return {
    id: uid(), mode, title, startedAt: now, endsAt: mode === 'exam' && minutes > 0 ? now + minutes * 60000 : null, index: 0,
    items: list.map((q) => {
      const order = q.options.map((_, i) => i);
      const o = shuffleOptions ? shuffle(order, random) : order;
      return { id: q.id, text: q.text, note: q.note ?? '', options: o.map((i) => q.options[i]), correct: o.flatMap((i, at) => (q.correct.includes(i) ? [at] : [])), picked: [], ok: null };
    }),
  };
}

export const isMulti = (item) => item.correct.length > 1;

export function isRight(item) {
  // Сравниваем по тексту: одинаковые варианты равнозначны.
  const key = (ids) => [...new Set(ids.map((i) => item.options[i].trim().toLowerCase()))].sort().join('\n');
  return item.picked.length > 0 && key(item.picked) === key(item.correct);
}

export function pick(item, i) {
  if (item.ok !== null) return;
  if (!isMulti(item)) item.picked = [i];
  else item.picked = item.picked.includes(i) ? item.picked.filter((x) => x !== i) : [...item.picked, i];
}

// Тренировка: фиксирует ответ на один вопрос.
export function check(item) {
  if (item.ok === null && item.picked.length) item.ok = isRight(item);
  return item.ok;
}

// В экзамене пропущенный вопрос считается ошибкой; в тренировке нерешённые не учитываются.
export function finish(session, now = Date.now()) {
  if (session.mode === 'exam') for (const it of session.items) it.ok = isRight(it);
  session.finishedAt = Math.min(now, session.endsAt ?? now);
  const done = session.items.filter((i) => i.ok !== null);
  return { id: session.id, date: session.finishedAt, mode: session.mode, title: session.title, total: done.length, right: done.filter((i) => i.ok).length, ms: Math.max(0, session.finishedAt - session.startedAt) };
}
