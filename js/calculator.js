import { h, modal } from './ui.js';

// Одно действие за раз, как в обычном калькуляторе.
export function calcStep(s, key) {
  const { x, v, op, fresh } = s;
  if (key === 'C') return { x: '0', v: 0, op: '', fresh: false };
  if (key === '⌫') return { ...s, x: fresh || x.length < 2 ? '0' : x.slice(0, -1), fresh: false };
  if (/^[\d.]$/.test(key)) {
    const cur = fresh || x === 'Ошибка' ? '0' : x;
    if (key === '.' && cur.includes('.')) return s;
    return { ...s, x: cur === '0' && key !== '.' ? key : cur + key, fresh: false };
  }
  let n = Number(x) || 0;
  if (op && !fresh) n = { '+': v + n, '−': v - n, '×': v * n, '÷': v / n }[op];
  if (!Number.isFinite(n)) return { x: 'Ошибка', v: 0, op: '', fresh: true };
  n = Number(n.toPrecision(12));
  return { x: String(n), v: n, op: key === '=' ? '' : key, fresh: true };
}
export function calculator() {
  let s = calcStep({}, 'C');
  modal('Калькулятор', () => {
    const out = h('output.calc-out', '0');
    const press = (k) => { s = calcStep(s, k); out.textContent = s.op && s.fresh ? `${s.x} ${s.op}` : s.x; };
    return h('.stack', out, h('.calc', ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '⌫', '+', 'C', '='].map((k) => h('button', { type: 'button', class: k === '=' ? 'btn primary eq' : 'btn', 'aria-label': k === '⌫' ? 'Стереть' : null, onclick: () => press(k) }, k))));
  });
}
