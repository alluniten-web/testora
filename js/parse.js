// Разбор текста в вопросы. Без DOM, проверяется в tests/parse.test.js.

const ALPHABETS = ['abcdefghij', 'абвгдежзик', 'абвгдеёжзи', '1234567890'];
const LABEL = /^\(?([A-Za-zА-Яа-яЁё]|\d{1,2})[).]\s*(?=[^\s\d]|(?<=[\s)])\d)/;
const NUMBER = /^(?:вопрос\s*)?№?\s*(\d{1,4})\s*[.)]\s*(?=[^\s\d]|(?<=\s)\d)/i;
const ASKS = /[?:]\s*$/;

function splitMark(line, mark) {
  if (!mark) return [line, false];
  if (line.startsWith(mark)) return [line.slice(mark.length).trim(), true];
  // В конце знак считается меткой только после пробела: «Na+» это не метка.
  if (line.endsWith(' ' + mark)) return [line.slice(0, -mark.length).trim(), true];
  return [line, false];
}

const labelOf = (line, mark) => {
  const m = splitMark(line, mark)[0].match(LABEL);
  return m ? m[1].toLowerCase() : null;
};

// Метки вариантов идут по порядку: а, б, в… Иначе это часть текста («E. coli»).
function labelled(lines, mark) {
  if (lines.length < 2) return false;
  const labels = lines.map((l) => labelOf(l, mark));
  return ALPHABETS.some((abc) => labels.every((l, i) => l !== null && (l === abc[i] || (l === '10' && i === 9))));
}

function splitBlock(lines, mark) {
  const out = [];
  let cur = [];
  let lastNumber = null;
  lines.forEach((line, i) => {
    const num = line.match(NUMBER);
    const n = num ? Number(num[1]) : null;
    const left = lines.length - i - 1;
    const prevLabel = cur.length > 1 ? labelOf(cur[cur.length - 1], mark) : null;
    const continuesOptions = n !== null && (prevLabel === String(n - 1) || (n === 1 && cur.length === 1));
    const numbered = n !== null && lastNumber !== null && n === lastNumber + 1 && !continuesOptions;
    const asks = ASKS.test(line) && !splitMark(line, mark)[1];
    if (cur.length >= 3 && left >= 2 && (numbered || asks)) {
      out.push(cur);
      cur = [];
    }
    if (!cur.length && n !== null) lastNumber = n;
    cur.push(line);
  });
  if (cur.length) out.push(cur);
  return out;
}

function toBlocks(lines, mark) {
  const raw = [];
  let cur = [];
  for (const line of lines) {
    if (line && !/^[-_=+*]{4,}$/.test(line)) cur.push(line);
    else if (cur.length) { raw.push(cur); cur = []; }
  }
  if (cur.length) raw.push(cur);

  const singles = raw.filter((b) => b.length === 1).length;
  let blocks;
  if (raw.length > 2 && singles / raw.length > 0.7) {
    blocks = [raw.flat()]; // пустая строка стоит после каждой строки
  } else {
    blocks = [];
    for (let i = 0; i < raw.length; i++) {
      const next = raw[i + 1];
      // Вопрос отделён от своих вариантов пустой строкой.
      if (raw[i].length === 1 && next && next.length >= 2 && !ASKS.test(next[0])) {
        blocks.push([...raw[i], ...next]);
        i++;
      } else blocks.push(raw[i]);
    }
  }
  return blocks.flatMap((b) => splitBlock(b, mark));
}

function evenDots(options) {
  const dotted = (s) => /[^.]\.$/.test(s);
  return options.every(dotted) ? options : options.map((s) => (dotted(s) ? s.slice(0, -1).trim() : s));
}

export function checkQuestion(q) {
  const w = [];
  const opts = q.options.map((o) => o.trim().toLowerCase());
  if (!q.text.trim()) w.push('no-text');
  if (opts.length < 2 || opts.some((o) => !o)) w.push('few-options');
  if (!q.correct.length) w.push('no-correct');
  if (new Set(opts).size < opts.length) w.push('duplicate');
  return w;
}

function build(textLines, optionLines, { rule, mark }) {
  const m = rule === 'mark' ? mark : '';
  const hasLabels = labelled(optionLines, m);
  const correct = [];
  let options = optionLines.map((line, i) => {
    let [s, hit] = splitMark(line, m);
    if (hasLabels) {
      s = s.replace(LABEL, '').trim();
      const again = splitMark(s, hit ? '' : m);
      s = again[0];
      hit = hit || again[1];
    }
    if (hit) correct.push(i);
    return s;
  });
  if (rule === 'first' && options.length) correct.push(0);
  const wrong = options.filter((_, i) => !correct.includes(i));
  if (m && wrong.length && wrong.every((s) => /^[-–—]\s*\S/.test(s))) {
    options = options.map((s, i) => (correct.includes(i) ? s : s.replace(/^[-–—]\s*/, '')));
  }
  const q = { text: textLines.join('\n').replace(NUMBER, '').trim(), options: evenDots(options), correct };
  return { ...q, warnings: checkQuestion(q) };
}

function parseSeparated(text, opts) {
  return text.split(/^\s*\+{3,}\s*$/m).map((part) => {
    const [head, ...options] = part.split(/^\s*={3,}\s*$/m).map((s) => s.trim());
    return { head, options: options.filter(Boolean) };
  }).filter((p) => p.head || p.options.length)
    .map((p) => build([p.head], p.options.map((o) => o.replace(/\s*\n\s*/g, ' ')), opts));
}

export function parseText(text, opts) {
  const clean = text.replace(/\r\n?/g, '\n').replace(/[\u00a0\t]/g, ' ').replace(/[\u200b\ufeff]/g, '');
  if (/^\s*={3,}\s*$/m.test(clean) && /^\s*\+{3,}\s*$/m.test(clean)) {
    return { questions: parseSeparated(clean, opts) };
  }
  const mark = opts.rule === 'mark' ? opts.mark : '';
  const lines = clean.split('\n').map((l) => l.trim());
  const questions = toBlocks(lines, mark).map((block) => {
    let start = 1;
    // Условие задачи может занимать несколько строк до первого варианта.
    for (let i = 1; i < block.length - 1; i++) {
      if (labelled(block.slice(i), mark)) { start = i; break; }
    }
    if (start === 1 && block.length > 3 && !ASKS.test(block[0]) && ASKS.test(block[1])) start = 2;
    return build(block.slice(0, start), block.slice(start), opts);
  });
  return { questions };
}
