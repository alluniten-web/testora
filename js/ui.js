// Мелкие помощники для разметки. Текст пользователя всегда вставляется как текст, не как HTML.
import { ICONS } from './icons.js';

const add = (el, kids) => {
  for (const k of kids.flat(Infinity)) if (k !== null && k !== undefined && k !== false) el.append(k instanceof Node ? k : String(k));
};
const setProps = (el, props) => {
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'selected') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
};
const isProps = (x) => x !== null && typeof x === 'object' && !(x instanceof Node) && !Array.isArray(x);

export function h(spec, ...args) {
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (isProps(args[0])) setProps(el, args.shift());
  add(el, args);
  return el;
}

export function svg(markup, cls) {
  // Только для рисунков из самого приложения, не для данных пользователя.
  const box = document.createElement('span');
  box.className = cls;
  box.innerHTML = markup;
  return box;
}
export function icon(name, filled = false) {
  const el = svg(`<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] ?? ICONS.folder}</svg>`, 'icon' + (filled ? ' filled' : ''));
  return el;
}
export const badge = (name, color) => h('span.badge', { style: `--c:${color}` }, icon(name));
export const iconBtn = (name, label, onclick, { on, cls = '' } = {}) => h('button', { type: 'button', class: `icon-btn ${cls}${on ? ' on' : ''}`, 'aria-label': label, title: label, 'aria-pressed': on === undefined ? null : String(on), onclick }, icon(name, on));
export const btn = (text, onclick, { ico, cls = '', ...rest } = {}) => h('button', { type: 'button', class: `btn ${cls}`, onclick, ...rest }, ico && icon(ico), text);

export const plural = (n, one, few, many) => {
  const a = n % 100, b = n % 10;
  return `${n} ${a > 10 && a < 20 ? many : b === 1 ? one : b >= 2 && b <= 4 ? few : many}`;
};
export const nQuestions = (n) => plural(n, 'вопрос', 'вопроса', 'вопросов');
export const letter = (i) => 'ABCDEFGHIJKLMNOPQRST'[i] ?? String(i + 1);
export const clock = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const hrs = Math.floor(s / 3600), mm = String(Math.floor(s / 60) % 60), ss = String(s % 60).padStart(2, '0');
  return hrs ? `${hrs}:${mm.padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
};

export function modal(title, build) {
  const dlg = h('dialog', { 'aria-label': title });
  const close = () => dlg.close();
  dlg.append(h('header.dlg-head', h('h2', title), h('button.icon-btn', { type: 'button', 'aria-label': 'Закрыть', onclick: close }, icon('close'))));
  add(dlg, [build(close)]);
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}

export const confirmBox = (title, text, action, danger = true) => new Promise((done) => {
  let ok = false;
  const dlg = modal(title, (close) => [
    h('p', text),
    h('.row.end', h('button.btn', { type: 'button', onclick: close }, 'Отмена'),
      h(danger ? 'button.btn.danger' : 'button.btn.primary', { type: 'button', onclick: () => { ok = true; close(); } }, action)),
  ]);
  dlg.addEventListener('close', () => done(ok));
});

export function toast(text, action) {
  document.querySelector('.toast')?.remove();
  const el = h('.toast', { role: 'status' }, text, action && h('button', { type: 'button', onclick: () => { el.remove(); action.run(); } }, action.label));
  document.body.append(el);
  if (!action) setTimeout(() => el.remove(), 3500);
}

export function segmented(label, options, value, onchange) {
  const name = 'seg' + Math.random().toString(36).slice(2);
  return h('fieldset.seg', h('legend', label), h('.seg-row', options.map(([v, text]) =>
    h('label', h('input', { type: 'radio', name, checked: v === value, onchange: () => onchange(v) }), h('span', text)))));
}
export const field = (label, input, hint) => h('label.field', h('span', label), input, hint && h('small', hint));
export const toggle = (label, checked, onchange) => h('label.toggle', h('input', { type: 'checkbox', checked, onchange: (e) => onchange(e.target.checked) }), h('span', label));

// Сетка номеров: по одному на вопрос.
const STATE_WORD = { new: 'не решён', wrong: 'ошибка', right: 'верно', filled: 'есть ответ' };
export function sheet(states, { onpick, current, flags } = {}) {
  return h('ol.sheet', states.map((s, i) => {
    const props = { class: `bubble ${s}${i === current ? ' current' : ''}${flags?.[i] ? ' flagged' : ''}`, 'aria-label': `Вопрос ${i + 1}: ${STATE_WORD[s]}`, 'aria-current': i === current ? 'step' : null };
    const face = i + 1;
    return h('li', onpick ? h('button', { ...props, type: 'button', onclick: () => onpick(i) }, face) : h('span', { ...props, role: 'img' }, face));
  }));
}
// Узкая полоска точек для списков; длинный тест сжимается до 40 точек.
export function strip(states) {
  const max = 40;
  const dots = states.length <= max ? states : Array.from({ length: max }, (_, i) => {
    const part = states.slice(Math.floor(i * states.length / max), Math.floor((i + 1) * states.length / max));
    return part.includes('wrong') ? 'wrong' : part.every((s) => s === 'right') ? 'right' : 'new';
  });
  const right = states.filter((s) => s === 'right').length, wrong = states.filter((s) => s === 'wrong').length;
  return h('.strip', { role: 'img', 'aria-label': `Верно ${right}, ошибок ${wrong}, всего ${states.length}` }, dots.map((s) => h(`i.${s}`)));
}
