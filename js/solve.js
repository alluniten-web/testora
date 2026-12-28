import { state, save } from './store.js';
import * as M from './model.js';
import { pick, check, finish, isMulti } from './session.js';
import { h, icon, sheet, letter, clock, confirmBox, nQuestions } from './ui.js';
import { go, refresh } from './nav.js';
import { startSession } from './dialogs.js';
import { missing } from './library.js';

let timer = null;
export const stopTimer = () => { clearInterval(timer); timer = null; };

function complete() {
  const s = state.session;
  if (!s || s.finishedAt) return;
  const exam = s.mode === 'exam';
  const result = finish(s);
  if (exam) for (const it of s.items) M.applyAnswer(state.data, it.id, it.ok, s.finishedAt);
  if (result.total) M.addSession(state.data, result);
  else state.session = null;
  save('progress', 'session');
  go(result.total ? '/result' : '/');
}
async function askFinish() {
  const s = state.session, exam = s.mode === 'exam';
  const left = s.items.filter((i) => (exam ? !i.picked.length : i.ok === null)).length;
  if (left && !await confirmBox('Завершить?', exam ? `Без ответа: ${nQuestions(left)}. Они засчитаются как ошибки.` : `Осталось: ${nQuestions(left)}. Они не попадут в результат.`, 'Завершить', false)) return;
  complete();
}
function move(i) {
  const s = state.session;
  if (i < 0 || i >= s.items.length) return;
  s.index = i;
  save('session');
  refresh();
  scrollTo(0, 0);
}
function settle(it) {
  if (it.ok !== null || !it.picked.length) return;
  M.applyAnswer(state.data, it.id, check(it));
  save('progress', 'session');
  refresh();
  document.querySelector('#next')?.focus({ preventScroll: true });
  (document.querySelector('.solve .note') ?? document.querySelector('.verdict'))?.scrollIntoView({ block: 'nearest' });
}
function choose(i) {
  const s = state.session, it = s.items[s.index];
  if (it.ok !== null || i >= it.options.length) return;
  pick(it, i);
  if (s.mode === 'train' && !isMulti(it)) { settle(it); return; }
  save('session');
  refresh();
  document.querySelectorAll('.solve .opt')[i]?.focus({ preventScroll: true });
}
function forward() {
  const s = state.session, it = s.items[s.index];
  if (s.mode === 'train' && it.ok === null && it.picked.length) settle(it);
  else if (s.index < s.items.length - 1) move(s.index + 1);
  else askFinish();
}

export function onKey(e) {
  if (!state.session || state.session.finishedAt || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^[1-9]$/.test(e.key)) choose(Number(e.key) - 1);
  else if (e.key === 'ArrowRight') move(state.session.index + 1);
  else if (e.key === 'ArrowLeft') move(state.session.index - 1);
  else if (e.key === 'Enter' && !e.target.closest?.('button, a')) forward();
}

export function solve() {
  const s = state.session;
  if (!s) return missing('Сейчас ничего не решается.');
  if (s.finishedAt) { queueMicrotask(() => go('/result')); return []; }
  const exam = s.mode === 'exam', it = s.items[s.index], done = it.ok !== null, multi = isMulti(it);
  const fav = M.progressOf(state.data, it.id).fav;
  const time = h('span.time', { role: 'timer' });
  stopTimer();
  if (s.endsAt) {
    const tick = () => { const left = s.endsAt - Date.now(); time.textContent = clock(left); time.classList.toggle('low', left < 60000); if (left <= 0) { stopTimer(); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); complete(); } };
    timer = setInterval(tick, 500);
    if (s.endsAt <= Date.now()) { queueMicrotask(tick); return []; }
    tick();
  }
  const states = s.items.map((x) => (x.ok === true ? 'right' : x.ok === false ? 'wrong' : x.picked.length ? 'filled' : 'new'));
  const bar = sheet(states, { onpick: move, current: s.index });
  requestAnimationFrame(() => { const c = bar.children[s.index]; if (c) bar.scrollLeft = c.offsetLeft - bar.clientWidth / 2; });
  const last = s.index === s.items.length - 1;
  const label = !exam && !done && it.picked.length ? 'Ответить' : last ? 'Завершить' : done || (exam && it.picked.length) ? 'Дальше' : 'Пропустить';
  return [h('section.solve',
    h('header.solve-head', h('a.icon-btn', { href: '#/', 'aria-label': 'Выйти, решение сохранится' }, icon('close')), h('span.solve-title', s.title), time, h('button.btn.small', { type: 'button', onclick: askFinish }, 'Завершить')),
    bar,
    h('.q-top', h('h1.question', it.text), h('button.icon-btn', { type: 'button', 'aria-label': fav ? 'Убрать из избранного' : 'В избранное', 'aria-pressed': String(fav), onclick: () => { M.toggleFav(state.data, it.id); save('progress'); refresh(); } }, icon('star', fav))),
    multi && h('p.muted', `Правильных ответов: ${it.correct.length}`),
    h('ul.opts', it.options.map((o, i) => {
      const chosen = it.picked.includes(i), right = done && it.correct.includes(i), wrong = done && chosen && !right;
      return h('li', h('button', { type: 'button', class: `opt${chosen ? ' chosen' : ''}${right ? ' right' : ''}${wrong ? ' wrong' : ''}`, 'aria-pressed': String(chosen), 'aria-disabled': done ? 'true' : null, onclick: () => choose(i) },
        h('span.bubble', wrong ? '×' : right ? '✓' : letter(i)), h('span', o)));
    })),
    h('div', { 'aria-live': 'polite' }, done && h(it.ok ? 'p.verdict.ok' : 'p.verdict.bad', it.ok ? 'Верно' : `Неверно. Правильно: ${it.correct.map((c) => it.options[c]).join('; ')}`), done && it.note && h('p.note', it.note)),
    h('.sticky.solve-foot', h('button.btn', { type: 'button', disabled: s.index === 0, onclick: () => move(s.index - 1) }, 'Назад'), h(`button.btn.grow${label === 'Пропустить' ? '' : '.primary'}`, { id: 'next', type: 'button', onclick: forward }, label)))];
}

export function result() {
  const s = state.session;
  if (!s?.finishedAt) return missing('Результата пока нет.');
  const items = s.items.filter((i) => i.ok !== null), right = items.filter((i) => i.ok).length, wrong = items.filter((i) => !i.ok);
  const index = M.questionIndex(state.data);
  const again = wrong.map((i) => index.get(i.id)?.q).filter(Boolean);
  return [h('header.head', h('h1', `${right} из ${items.length} верно`)),
    h('p.muted', `${s.title}. ${Math.round(right / items.length * 100)}%, время ${clock(s.finishedAt - s.startedAt)}.`),
    sheet(items.map((i) => (i.ok ? 'right' : 'wrong'))),
    h('.row', again.length > 0 && h('button.btn.primary', { type: 'button', onclick: () => startSession(again, { mode: 'train', title: 'Работа над ошибками' }) }, `Решать ошибки: ${again.length}`), h('a.btn', { href: '#/' }, 'К тестам')),
    wrong.length ? [h('h2', 'Разбор ошибок'), h('ul.qlist', wrong.map((i) => h('li.q', h('.q-body', h('p', i.text), h('p.mine', i.picked.length ? i.picked.map((c) => i.options[c]).join('; ') : 'Нет ответа'), h('p.answer', i.correct.map((c) => i.options[c]).join('; ')), i.note && h('p.note', i.note)))))] : h('p', 'Ни одной ошибки.')];
}
