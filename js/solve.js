import { state, save } from './store.js';
import * as M from './model.js';
import { pick, check, finish, isMulti, strike, requeue, firstTries, pause, unpause, elapsed } from './session.js';
import { h, icon, btn, iconBtn, badge, sheet, letter, clock, confirmBox, nQuestions, toast } from './ui.js';
import { calculator } from './calculator.js';
import { top } from './shell.js';
import { go, refresh } from './nav.js';
import { startSession, memoDialog, zoom, MODES } from './dialogs.js';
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
  if (left && !await confirmBox('Завершить?', exam ? `Без ответа: ${nQuestions(left)}. Они засчитаются как ошибки.` : `Осталось: ${nQuestions(left)}. В результат они не попадут.`, 'Завершить', false)) return;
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
  requeue(state.session, it);
  save('progress', 'session');
  refresh();
  document.querySelector('#next')?.focus({ preventScroll: true });
  (document.querySelector('.solve .note') ?? document.querySelector('.verdict'))?.scrollIntoView({ block: 'nearest' });
}
function choose(i) {
  const s = state.session, it = s.items[s.index];
  if (it.ok !== null || i >= it.options.length) return;
  pick(it, i);
  if (s.mode !== 'exam' && !isMulti(it)) { settle(it); return; }
  save('session');
  refresh();
  document.querySelectorAll('.solve .opt')[i]?.focus({ preventScroll: true });
}
function forward() {
  const s = state.session, it = s.items[s.index];
  if (s.mode !== 'exam' && it.ok === null && it.picked.length) settle(it);
  else if (s.index < s.items.length - 1) move(s.index + 1);
  else askFinish();
}

export function onKey(e) {
  if (!state.session || state.session.finishedAt || state.session.pausedAt || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^[1-9]$/.test(e.key)) choose(Number(e.key) - 1);
  else if (e.key === 'ArrowRight') move(state.session.index + 1);
  else if (e.key === 'ArrowLeft') move(state.session.index - 1);
  else if (e.key === 'Enter' && !e.target.closest?.('button, a')) forward();
}

// Выделение текста вопроса маркером.
function markText() {
  const it = state.session.items[state.session.index], sel = getSelection(), box = document.querySelector('.question');
  if (sel.rangeCount && !sel.isCollapsed && box.contains(sel.anchorNode) && box.contains(sel.focusNode)) {
    const range = sel.getRangeAt(0), before = range.cloneRange();
    before.selectNodeContents(box);
    before.setEnd(range.startContainer, range.startOffset);
    const start = before.toString().length;
    it.mark = [start, start + range.toString().length];
    sel.removeAllRanges();
  } else if (it.mark) it.mark = null;
  else { toast('Сначала выдели слова в вопросе'); return; }
  save('session');
  refresh();
}
const withMark = (it) => (it.mark ? [it.text.slice(0, it.mark[0]), h('mark', it.text.slice(...it.mark)), it.text.slice(it.mark[1])] : it.text);

export function solve() {
  const s = state.session;
  if (!s) return missing('Сейчас ничего не решается.');
  if (s.finishedAt) { queueMicrotask(() => go('/result')); return []; }
  stopTimer();
  const head = (time) => h('header.solve-head', h('a.icon-btn.boxed', { href: '#/', 'aria-label': 'Выйти, решение сохранится', title: 'Выйти, решение сохранится' }, icon('close')), h('.grow', h('strong', s.title), h('small', MODES[s.mode]?.[0])), time);
  if (s.pausedAt) {
    return [head(h('span.time', icon('timer'), clock(s.endsAt ? s.endsAt - s.pausedAt : elapsed(s)))), h('section.box.paused', badge('pause', 'var(--a)'), h('h2', 'Пауза'), h('p.muted', 'Время остановлено.'), btn('Продолжить', () => { unpause(s); save('session'); refresh(); }, { ico: 'play', cls: 'primary' }))];
  }
  const exam = s.mode === 'exam', it = s.items[s.index], done = it.ok !== null, multi = isMulti(it), p = M.progressOf(state.data, it.id);
  if (s.endsAt && s.endsAt <= Date.now()) { queueMicrotask(complete); return []; }
  const text = h('span'), time = h('span.time', { role: 'timer' }, icon('timer'), text);
  const tick = () => {
    const left = s.endsAt ? s.endsAt - Date.now() : null;
    text.textContent = clock(left ?? elapsed(s));
    time.classList.toggle('low', left !== null && left < 60000);
    if (left !== null && left <= 0) { stopTimer(); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); complete(); }
  };
  timer = setInterval(tick, 500);
  tick();
  const states = s.items.map((x) => (x.ok === true ? 'right' : x.ok === false ? 'wrong' : x.picked.length ? 'filled' : 'new'));
  const flags = s.items.map((x) => M.progressOf(state.data, x.id).flag);
  const bar = sheet(states, { onpick: move, current: s.index, flags });
  requestAnimationFrame(() => { const c = bar.children[s.index]; if (c) { bar.scrollLeft = c.offsetLeft - bar.clientWidth / 2; bar.scrollTop = c.offsetTop - bar.clientHeight / 2; } });
  const last = s.index === s.items.length - 1;
  const label = !exam && !done && it.picked.length ? 'Ответить' : last ? 'Завершить' : done || (exam && it.picked.length) ? 'Дальше' : 'Пропустить';
  const mark = (key) => () => { M.toggleMark(state.data, it.id, key); save('progress'); refresh(); };
  const answered = s.items.filter((x) => (exam ? x.picked.length : x.ok !== null)).length;
  return [head(h('.row.tight', time, iconBtn('pause', 'Пауза', () => { pause(s); save('session'); refresh(); }), iconBtn('calc', 'Калькулятор', calculator))),
    h('.quiz', h('section.box.solve',
      h('.between', h('strong', `Вопрос ${s.index + 1} из ${s.items.length}`, it.repeat && h('span.tag', 'ещё раз')), h('.tools', iconBtn('mark', 'Выделить слова маркером', markText, { on: Boolean(it.mark) }), iconBtn('fav', 'Избранное', mark('fav'), { on: p.fav, cls: 'star' }), iconBtn('flag', 'Отметить', mark('flag'), { on: p.flag, cls: 'flagged' }), iconBtn('notes', 'Заметка', () => memoDialog(it.id, it.text), { on: Boolean(p.memo) }))),
      h('h1.question', withMark(it)),
      it.img && h('button.pic-btn', { type: 'button', 'aria-label': 'Увеличить картинку', onclick: () => zoom(it.img) }, h('img.pic', { src: it.img, alt: 'Картинка к вопросу' })),
      multi && h('p.muted', `Правильных ответов: ${it.correct.length}`),
      h('ul.opts', it.options.map((o, i) => {
        const chosen = it.picked.includes(i), right = done && it.correct.includes(i), wrong = done && chosen && !right, struck = !done && it.struck?.includes(i);
        return h('li', h('button', { type: 'button', class: `opt${chosen ? ' chosen' : ''}${right ? ' right' : ''}${wrong ? ' wrong' : ''}${struck ? ' struck' : ''}`, 'aria-pressed': String(chosen), 'aria-disabled': done ? 'true' : null, onclick: () => choose(i) },
          h('span.letter', letter(i)), h('span.grow', o), right ? icon('check') : wrong ? icon('close') : null),
        !done && iconBtn('strike', struck ? `Вернуть вариант ${letter(i)}` : `Зачеркнуть вариант ${letter(i)}`, () => { strike(it, i); save('session'); refresh(); }, { on: struck }));
      })),
      h('div', { 'aria-live': 'polite' }, done && h(it.ok ? 'p.verdict.ok' : 'p.verdict.bad', it.ok ? 'Верно' : `Неверно. Правильно: ${it.correct.map((c) => it.options[c]).join('; ')}`), done && it.note && h('p.note', it.note), done && p.memo && h('p.memo', p.memo)),
      h('.solve-foot', btn('Назад', () => move(s.index - 1), { disabled: s.index === 0 }), btn(label, forward, { id: 'next', cls: `grow${label === 'Пропустить' ? '' : ' primary'}` }))),
    h('aside.box.numbers', h('h2', 'Навигация'), bar, h('small', `С ответом: ${answered} из ${s.items.length}`), btn('Завершить', askFinish, { ico: 'done' })))];
}

export function result() {
  const s = state.session;
  if (!s?.finishedAt) return missing('Результата пока нет.');
  const items = firstTries(s).filter((i) => i.ok !== null), right = items.filter((i) => i.ok).length, wrong = items.filter((i) => !i.ok);
  const index = M.questionIndex(state.data), percent = Math.round(right / items.length * 100);
  const again = wrong.map((i) => index.get(i.id)?.q).filter(Boolean), all = s.items.length > 0 ? firstTries(s).map((i) => index.get(i.id)?.q).filter(Boolean) : [];
  return [top('Результат'),
    h('section.box.score', h('.ring', { style: `--p:${percent}`, role: 'img', 'aria-label': `${percent}% верно` }, h('strong', `${percent}%`)), h('.grow', h('h2', `${right} из ${items.length} верно`), h('p.muted', `${s.title}. ${MODES[s.mode]?.[0] ?? ''}, время ${clock(elapsed(s))}.`), s.mode === 'win' && h('p.muted', 'Считаются первые попытки.'),
      h('.row', again.length > 0 && btn(`Решать ошибки: ${again.length}`, () => startSession(again, { mode: 'win', title: 'Работа над ошибками' }), { ico: 'review', cls: 'primary' }), all.length > 0 && btn('Повторить тест', () => startSession(all, { mode: s.mode, title: s.title, minutes: state.settings.start?.minutes ?? 30 })), h('a.btn', { href: '#/' }, 'На главную')))),
    h('section.box', h('h2', 'Ответы'), sheet(items.map((i) => (i.ok ? 'right' : 'wrong')))),
    h('section.box', h('h2', 'Разбор ошибок'), wrong.length ? h('ul.lines', wrong.map((i) => h('li.line', h('.grow', h('p.q-text', i.text), i.img && h('img.thumb', { src: i.img, alt: 'Картинка к вопросу' }), h('p.bad', i.picked.length ? i.picked.map((c) => i.options[c]).join('; ') : 'Нет ответа'), h('p.good', i.correct.map((c) => i.options[c]).join('; ')), i.note && h('p.note', i.note))))) : h('p.muted', 'Ни одной ошибки.'))];
}
