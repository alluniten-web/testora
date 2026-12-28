// Данные приложения: разделы, тесты, прогресс. Без DOM.

export const DAY = 864e5;
export const EXIT_STREAK = 3;
export const STEPS = [1, 3, 7];
const MAX_SESSIONS = 500;

export const uid = () => crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
export const emptyData = () => ({ folders: [], tests: [], progress: {}, sessions: [], deleted: {} });
const newProgress = () => ({ right: 0, wrong: 0, streak: 0, inErrors: false, step: 0, due: null, last: 0, fav: false, favAt: 0 });
export const startOfDay = (t) => new Date(t).setHours(0, 0, 0, 0);
const addDays = (t, n) => { const d = new Date(startOfDay(t)); d.setDate(d.getDate() + n); return d.getTime(); };

export const progressOf = (data, id) => data.progress[id] ?? newProgress();

// ---- разделы и тесты
const byName = (a, b) => a.name.localeCompare(b.name, 'ru', { numeric: true });
export const childFolders = (data, id) => data.folders.filter((f) => f.parentId === id).sort(byName);
export const childTests = (data, id) => data.tests.filter((t) => t.folderId === id).sort(byName);
export const folderPath = (data, id) => {
  const path = [];
  for (let f = data.folders.find((x) => x.id === id); f; f = data.folders.find((x) => x.id === f.parentId)) path.unshift(f);
  return path;
};
export const folderIds = (data, id) => [id, ...data.folders.filter((f) => f.parentId === id).flatMap((f) => folderIds(data, f.id))];
export const folderTests = (data, id) => {
  if (id === null) return data.tests;
  const ids = new Set(folderIds(data, id));
  return data.tests.filter((t) => ids.has(t.folderId));
};
export const questionsOf = (tests) => tests.flatMap((t) => t.questions);
export const questionIndex = (data) => new Map(data.tests.flatMap((t) => t.questions.map((q) => [q.id, { q, test: t }])));

export function saveFolder(data, { id = uid(), name, parentId = null }, now = Date.now()) {
  const old = data.folders.find((f) => f.id === id);
  if (old) Object.assign(old, { name, parentId, updatedAt: now });
  else data.folders.push({ id, name, parentId, updatedAt: now });
  return id;
}
export function saveTest(data, { id = uid(), name, folderId = null, questions }, now = Date.now()) {
  const list = questions.map((q) => ({ id: q.id ?? uid(), text: q.text.trim(), options: q.options.map((o) => o.trim()), correct: [...q.correct].sort((a, b) => a - b), note: q.note ?? '' }));
  const old = data.tests.find((t) => t.id === id);
  if (old) Object.assign(old, { name, folderId, questions: list, updatedAt: now });
  else data.tests.push({ id, name, folderId, questions: list, updatedAt: now });
  return id;
}
export function removeTest(data, id, now = Date.now()) {
  data.tests = data.tests.filter((t) => t.id !== id);
  data.deleted[id] = now;
}
export function removeFolder(data, id, now = Date.now()) {
  const ids = folderIds(data, id);
  for (const t of folderTests(data, id)) removeTest(data, t.id, now);
  data.folders = data.folders.filter((f) => !ids.includes(f.id));
  for (const f of ids) data.deleted[f] = now;
}

// ---- прогресс
export function applyAnswer(data, id, ok, now = Date.now()) {
  const p = { ...progressOf(data, id), last: now };
  if (ok) {
    p.right++;
    p.streak++;
    if (p.streak >= EXIT_STREAK) p.inErrors = false;
    if (p.due !== null && p.due <= now) {
      p.step++;
      p.due = p.step < STEPS.length ? addDays(now, STEPS[p.step]) : null;
    }
  } else {
    Object.assign(p, { wrong: p.wrong + 1, streak: 0, inErrors: true, step: 0, due: addDays(now, STEPS[0]) });
  }
  data.progress[id] = p;
  return p;
}
export function toggleFav(data, id, now = Date.now()) {
  const p = progressOf(data, id);
  data.progress[id] = { ...p, fav: !p.fav, favAt: now };
}
export const errorsIn = (data, qs) => qs.filter((q) => progressOf(data, q.id).inErrors);
export const dueIn = (data, qs, now = Date.now()) => qs.filter((q) => { const d = progressOf(data, q.id).due; return d !== null && d <= now; });
export const favsIn = (data, qs) => qs.filter((q) => progressOf(data, q.id).fav);

// Состояние вопроса для сетки кружков: new | wrong | right
export const stateOf = (data, id) => {
  const p = progressOf(data, id);
  return p.inErrors ? 'wrong' : p.right ? 'right' : 'new';
};
export function addSession(data, s) {
  data.sessions = [...data.sessions, s].slice(-MAX_SESSIONS);
}
export function dayStreak(data, now = Date.now()) {
  const days = new Set(data.sessions.map((s) => startOfDay(s.date)));
  let day = startOfDay(now);
  if (!days.has(day)) day = addDays(day, -1);
  let n = 0;
  while (days.has(day)) { n++; day = addDays(day, -1); }
  return n;
}

// ---- копия и перенос
const str = (v, d = '') => (typeof v === 'string' ? v : d);
const num = (v) => (Number.isFinite(v) ? v : 0);

// Приводит данные из файла к верному виду; чужой файл отвергается.
export function normalize(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.tests) || !Array.isArray(raw.folders)) throw new Error('bad-file');
  const data = emptyData();
  data.folders = raw.folders.filter((f) => f && str(f.id)).map((f) => ({ id: f.id, name: str(f.name, 'Без названия'), parentId: str(f.parentId) || null, updatedAt: num(f.updatedAt) }));
  data.tests = raw.tests.filter((t) => t && str(t.id) && Array.isArray(t.questions)).map((t) => ({
    id: t.id, name: str(t.name, 'Без названия'), folderId: str(t.folderId) || null, updatedAt: num(t.updatedAt),
    questions: t.questions.filter((q) => q && str(q.id) && Array.isArray(q.options) && Array.isArray(q.correct)).map((q) => ({
      id: q.id, text: str(q.text), options: q.options.map((o) => str(o)), note: str(q.note),
      correct: q.correct.filter((c) => Number.isInteger(c) && c >= 0 && c < q.options.length),
    })).filter((q) => q.options.length >= 2 && q.correct.length),
  }));
  for (const [id, p] of Object.entries(raw.progress ?? {})) {
    if (!p || typeof p !== 'object') continue;
    data.progress[id] = {
      right: num(p.right), wrong: num(p.wrong), streak: num(p.streak), inErrors: p.inErrors === true,
      step: num(p.step), due: Number.isFinite(p.due) ? p.due : null, last: num(p.last), fav: p.fav === true, favAt: num(p.favAt),
    };
  }
  data.sessions = (Array.isArray(raw.sessions) ? raw.sessions : []).filter((s) => s && str(s.id) && num(s.total) > 0)
    .map((s) => ({ id: s.id, date: num(s.date), mode: s.mode === 'exam' ? 'exam' : 'train', title: str(s.title), total: num(s.total), right: num(s.right), ms: num(s.ms) }));
  for (const [id, t] of Object.entries(raw.deleted ?? {})) data.deleted[id] = num(t);
  return repairTree(data);
}

function repairTree(data) {
  const ids = new Map(data.folders.map((f) => [f.id, f]));
  for (const f of data.folders) {
    if (!ids.has(f.parentId)) f.parentId = null;
    const seen = new Set([f.id]);
    for (let up = ids.get(f.parentId); up; up = ids.get(up.parentId)) {
      if (seen.has(up.id)) { f.parentId = null; break; }
      seen.add(up.id);
    }
  }
  for (const t of data.tests) if (!ids.has(t.folderId)) t.folderId = null;
  return data;
}

export function mergeData(a, b) {
  const out = emptyData();
  for (const [id, t] of [...Object.entries(a.deleted), ...Object.entries(b.deleted)]) out.deleted[id] = Math.max(out.deleted[id] ?? 0, t);
  const newest = (x, y) => {
    const map = new Map();
    for (const it of [...x, ...y]) if (!map.has(it.id) || map.get(it.id).updatedAt < it.updatedAt) map.set(it.id, it);
    return structuredClone([...map.values()].filter((it) => !(out.deleted[it.id] >= it.updatedAt)));
  };
  out.folders = newest(a.folders, b.folders);
  out.tests = newest(a.tests, b.tests);
  for (const id of new Set([...Object.keys(a.progress), ...Object.keys(b.progress)])) {
    const x = progressOf(a, id), y = progressOf(b, id);
    const fav = x.favAt >= y.favAt ? x : y;
    out.progress[id] = { ...(x.last >= y.last ? x : y), fav: fav.fav, favAt: fav.favAt };
  }
  const sessions = new Map([...a.sessions, ...b.sessions].map((s) => [s.id, s]));
  out.sessions = [...sessions.values()].sort((x, y) => x.date - y.date).slice(-MAX_SESSIONS);
  return repairTree(out);
}
