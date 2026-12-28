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

function makeItem(q, mix, random) {
  const order = q.options.map((_, i) => i);
  const o = mix ? shuffle(order, random) : order;
  return { id: q.id, text: q.text, note: q.note ?? '', img: q.img ?? null, options: o.map((i) => q.options[i]), correct: o.flatMap((i, at) => (q.correct.includes(i) ? [at] : [])), picked: [], struck: [], mark: null, ok: null };
}

export function createSession(questions, { mode = 'train', title = '', count = 0, shuffleQuestions = true, shuffleOptions = true, minutes = 0, now = Date.now(), random = Math.random } = {}) {
  let list = shuffleQuestions ? shuffle(questions, random) : [...questions];
  if (count > 0) list = list.slice(0, count);
  return {
    id: uid(), mode, title, startedAt: now, endsAt: mode === 'exam' && minutes > 0 ? now + minutes * 60000 : null, index: 0, pausedAt: null, pausedMs: 0,
    items: list.map((q) => {
      return makeItem(q, shuffleOptions, random);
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
  item.struck = (item.struck ?? []).filter((x) => x !== i);
  if (!isMulti(item)) item.picked = [i];
  else item.picked = item.picked.includes(i) ? item.picked.filter((x) => x !== i) : [...item.picked, i];
}

export function strike(item, i) {
  if (item.ok !== null) return;
  const on = (item.struck ?? []).includes(i);
  item.struck = on ? item.struck.filter((x) => x !== i) : [...(item.struck ?? []), i];
  if (!on) item.picked = item.picked.filter((x) => x !== i);
}

// «До победы»: неверный вопрос возвращается в конец очереди с новым порядком вариантов.
export function requeue(session, item, random = Math.random) {
  if (session.mode === 'win' && item.ok === false) session.items.push({ ...makeItem(item, true, random), repeat: true });
}
export const firstTries = (session) => session.items.filter((i) => !i.repeat);

export function pause(session, now = Date.now()) {
  if (!session.pausedAt && !session.finishedAt) session.pausedAt = now;
}
export function unpause(session, now = Date.now()) {
  if (!session.pausedAt) return;
  const gap = now - session.pausedAt;
  session.pausedMs = (session.pausedMs ?? 0) + gap;
  if (session.endsAt) session.endsAt += gap;
  session.pausedAt = null;
}
export const elapsed = (s, now = Date.now()) => Math.max(0, (s.finishedAt ?? s.pausedAt ?? now) - s.startedAt - (s.pausedMs ?? 0));

// Тренировка: фиксирует ответ на один вопрос.
export function check(item) {
  if (item.ok === null && item.picked.length) item.ok = isRight(item);
  return item.ok;
}

// В экзамене пропущенный вопрос считается ошибкой; в тренировке нерешённые не учитываются.
export function finish(session, now = Date.now()) {
  unpause(session, now);
  if (session.mode === 'exam') for (const it of session.items) it.ok = isRight(it);
  session.finishedAt = Math.min(now, session.endsAt ?? now);
  const done = firstTries(session).filter((i) => i.ok !== null);
  return { id: session.id, date: session.finishedAt, mode: session.mode, title: session.title, total: done.length, right: done.filter((i) => i.ok).length, ms: elapsed(session) };
}
