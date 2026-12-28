// Мелкие помощники для разметки. Текст всегда вставляется как текст, не как HTML.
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

const PATHS = {
  tests: 'M5 4h14v16H5zM8.5 9h7M8.5 13h7M8.5 17h4',
  review: 'M4.5 12a7.5 7.5 0 1 1 2.4 5.5M4.5 12V7.5M4.5 12H9',
  stats: 'M5 20V11M12 20V4M19 20v-6',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  folder: 'M3.5 6.5h6l2 2.5h9v10h-17z',
  star: 'M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8L7 19l1.1-5.5L4 9.7 9.6 9z',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M14.5 5.5L8 12l6.5 6.5',
  edit: 'M5 19l1-4L16 5l3 3L9 18z',
  plus: 'M12 5v14M5 12h14',
  trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7',
};
export function icon(name, filled = false) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon' + (filled ? ' filled' : ''));
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', PATHS[name]);
  svg.append(p);
  return svg;
}

export const plural = (n, one, few, many) => {
  const a = n % 100, b = n % 10;
  return `${n} ${a > 10 && a < 20 ? many : b === 1 ? one : b >= 2 && b <= 4 ? few : many}`;
};
export const nQuestions = (n) => plural(n, 'вопрос', 'вопроса', 'вопросов');
export const letter = (i) => 'АБВГДЕЖЗИКЛМНОПРСТ'[i] ?? String(i + 1);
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

// Бланк: по кружку на вопрос.
const STATE_WORD = { new: 'не решён', wrong: 'ошибка', right: 'верно', filled: 'есть ответ' };
export function sheet(states, { onpick, current } = {}) {
  return h('ol.sheet', states.map((s, i) => {
    const props = { class: `bubble ${s}${i === current ? ' current' : ''}`, 'aria-label': `Вопрос ${i + 1}: ${STATE_WORD[s]}`, 'aria-current': i === current ? 'step' : null };
    const face = s === 'wrong' ? '×' : i + 1;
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
