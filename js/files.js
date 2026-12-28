// Чтение всех форматов. Тяжёлые части (PDF, распознавание) загружаются, только когда нужны.
import { docxToText, decodeText, linesToText, readZipText, unescapeXml } from './docx.js';

const vendor = (path) => new URL(`vendor/${path}`, document.baseURI).href;
const PHOTO = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'bmp', 'gif'];
export const ACCEPT = '.docx,.txt,.pdf,.xlsx,.csv,image/*';

// ---- таблицы
export function parseCsv(text) {
  const head = text.slice(0, text.indexOf('\n') >>> 0);
  const sep = [';', '\t', ','].map((c) => [c, head.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [[]];
  let cell = '', quoted = false;
  const end = () => { rows[rows.length - 1].push(cell); cell = ''; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === sep) end();
    else if (c === '\n') { end(); rows.push([]); } else if (c !== '\r') cell += c;
  }
  end();
  return rows;
}

const joinText = (xml) => [...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unescapeXml(m[1])).join('');
const column = (ref) => [...ref.replace(/\d/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
export async function xlsxRows(buffer) {
  const book = await readZipText(buffer, 'xl/workbook.xml');
  const rels = await readZipText(buffer, 'xl/_rels/workbook.xml.rels');
  const rid = book.match(/<sheet\s[^>]*r:id="([^"]+)"/)?.[1];
  const target = [...rels.matchAll(/<Relationship\s[^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${rid}"`))?.match(/Target="([^"]+)"/)[1] ?? 'worksheets/sheet1.xml';
  const sheet = await readZipText(buffer, target.startsWith('/') ? target.slice(1) : `xl/${target}`);
  const strings = [...(await readZipText(buffer, 'xl/sharedStrings.xml').catch(() => '')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => joinText(m[1]));
  return [...sheet.matchAll(/<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/g)].map(([, row]) => {
    const cells = [];
    for (const [, attrs, body = ''] of row.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const type = attrs.match(/\bt="(\w+)"/)?.[1], v = body.match(/<v[^>]*>([\s\S]*?)<\/v>/)?.[1] ?? '';
      const ref = attrs.match(/\br="([A-Z]+\d+)"/)?.[1];
      cells[ref ? column(ref) : cells.length] = type === 's' ? strings[Number(v)] ?? '' : type === 'inlineStr' ? joinText(body) : unescapeXml(v);
    }
    return Array.from(cells, (c) => c ?? '');
  });
}

// Строка таблицы: вопрос, варианты, необязательный столбец с ответом.
export function rowsToText(rows) {
  const list = rows.map((r) => r.map((c) => String(c).replace(/\s+/g, ' ').trim())).filter((r) => r.some(Boolean));
  if (!list.length) return '';
  const head = list[0].map((c) => c.toLowerCase());
  const find = (...names) => head.findIndex((c) => names.includes(c));
  const key = find('ответ', 'правильный ответ', 'верный ответ', 'ключ', 'answer', 'correct', 'correct answer', 'key', 'javob');
  const note = find('пояснение', 'объяснение', 'explanation', 'izoh');
  let ask = find('вопрос', 'question', 'savol');
  const number = find('№', 'n', '#', 'номер');
  if (key >= 0 || ask >= 0) list.shift();
  if (ask < 0) ask = [0, 1, 2].find((i) => i !== number && i !== key) ?? 0;
  return list.map((r) => [r[ask], ...r.filter((c, i) => c && ![ask, key, note, number].includes(i)), r[key] && `Ответ: ${r[key]}`, r[note] && `Пояснение: ${r[note]}`].filter(Boolean).join('\n')).join('\n\n');
}

// ---- PDF
const STARTS = /^(?:\(?[A-Za-zА-Яа-яЁё\d]{1,3}[).]\s|[+*#✓✔•–-]\s?|(?:ответ|javob|answer|пояснение)\b)/i;
// items: [{ str, x, y, w, h, bold }] одной страницы → строки с учётом переносов и пустых промежутков.
export function layoutLines(items) {
  const rows = [];
  for (const it of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
    if (!it.str) continue;
    const row = rows[rows.length - 1];
    if (row && Math.abs(row.y - it.y) < Math.max(3, it.h * 0.45)) row.items.push(it);
    else rows.push({ y: it.y, h: it.h, items: [it] });
  }
  const lines = rows.map((r) => {
    r.items.sort((a, b) => a.x - b.x);
    let text = '', end = null;
    for (const it of r.items) {
      if (end !== null && it.x - end > it.h * 0.15 && !/\s$/.test(text) && !/^\s/.test(it.str)) text += ' ';
      text += it.str;
      end = it.x + it.w;
    }
    const solid = r.items.filter((i) => i.str.trim());
    return { text: text.replace(/\s+/g, ' ').trim(), y: r.y, end, bold: solid.length > 0 && solid.every((i) => i.bold), level: null, on: [] };
  }).filter((l) => l.text);
  if (!lines.length) return [];
  const right = Math.max(...lines.map((l) => l.end)), left = Math.min(...items.map((i) => i.x));
  const gaps = lines.slice(1).map((l, i) => lines[i].y - l.y).sort((a, b) => a - b);
  const usual = gaps[Math.floor(gaps.length * 0.3)] ?? 0;
  const out = [];
  lines.forEach((l, i) => {
    const prev = lines[i - 1], last = out[out.length - 1];
    const gap = prev ? prev.y - l.y : 0;
    // Перенос был, только если первое слово не поместилось бы в строку выше. С заглавной обычно начинается новый вариант.
    const width = (s) => s.length * (prev.end - left) / prev.text.length;
    const full = prev && prev.end + width(` ${l.text.split(' ')[0]}`) > right && (!/^[A-ZА-ЯЁ][^A-ZА-ЯЁ]/.test(l.text) || /[,(-]$/.test(prev.text));
    if (prev && full && gap < usual * 1.5 && !STARTS.test(l.text) && !/[?:;]$/.test(prev.text) && prev.bold === l.bold) {
      last.text = last.text.endsWith('-') ? last.text.slice(0, -1) + l.text : `${last.text} ${l.text}`;
      return;
    }
    if (prev && gap > usual * 1.6) out.push({ text: '', level: null, on: [] });
    out.push({ text: l.text, level: null, on: l.bold ? ['b'] : [] });
  });
  return out;
}

async function readPdf(buffer, status) {
  const pdf = await import(vendor('pdf/pdf.min.mjs'));
  pdf.GlobalWorkerOptions.workerSrc = vendor('pdf/pdf.worker.min.mjs');
  const doc = await pdf.getDocument({ data: buffer, isEvalSupported: false }).promise;
  const lines = [];
  let hasMedia = false, scanned = false;
  for (let n = 1; n <= doc.numPages; n++) {
    status(`Страница ${n} из ${doc.numPages}`);
    const page = await doc.getPage(n);
    const ops = await page.getOperatorList();
    const pictures = ops.fnArray.some((f) => [pdf.OPS.paintImageXObject, pdf.OPS.paintInlineImageXObject].includes(f));
    const { items } = await page.getTextContent();
    if (items.some((i) => i.str?.trim())) {
      hasMedia ||= pictures;
      const bold = (font) => { try { return /bold|black|heavy/i.test(page.commonObjs.get(font).name); } catch { return false; } };
      lines.push(...layoutLines(items.filter((i) => i.transform).map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || i.height || 10, bold: bold(i.fontName) }))));
    } else if (pictures) {
      scanned = true;
      const viewport = page.getViewport({ scale: 2 });
      const canvas = Object.assign(document.createElement('canvas'), { width: viewport.width, height: viewport.height });
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      const text = await recognize(canvas, (p) => status(`Страница ${n} из ${doc.numPages}: ${p}`));
      lines.push(...text.split('\n').map((t) => ({ text: t.trim(), level: null, on: [] })));
    }
    page.cleanup();
  }
  await doc.destroy();
  return { ...linesToText(lines), hasMedia, scanned };
}

// ---- фото
let engine = null, progress = () => {};
async function recognize(image, status) {
  progress = status;
  status('загрузка распознавания');
  engine ??= (async () => {
    if (!globalThis.Tesseract) {
      await new Promise((ok, fail) => {
        const s = Object.assign(document.createElement('script'), { src: vendor('tesseract/tesseract.min.js'), onload: ok, onerror: () => { s.remove(); fail(new Error('load')); } });
        document.head.append(s);
      });
    }
    return Tesseract.createWorker(['rus', 'eng'], 1, {
      workerPath: vendor('tesseract/worker.min.js'), corePath: vendor('tesseract').replace(/\/$/, ''), langPath: vendor('tesseract').replace(/\/$/, ''),
      workerBlobURL: false, cacheMethod: 'none', logger: (m) => { if (m.status === 'recognizing text') progress(`распознано ${Math.round(m.progress * 100)}%`); },
    });
  })().catch((e) => { engine = null; throw e; });
  return (await (await engine).recognize(image)).data.text;
}

// Уменьшает картинку, чтобы копия данных не разрасталась.
export async function toDataUrl(blob, max = 1280) {
  const canvas = await toCanvas(blob, max);
  return canvas.toDataURL('image/jpeg', 0.85);
}
async function toCanvas(blob, max) {
  const url = URL.createObjectURL(blob);
  try {
    const img = Object.assign(new Image(), { src: url });
    await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(img.naturalWidth * k)), height: Math.max(1, Math.round(img.naturalHeight * k)) });
    const c = canvas.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally { URL.revokeObjectURL(url); }
}

export async function readTest(file, status) {
  const ext = file.name.toLowerCase().split('.').pop();
  const photo = file.type.startsWith('image/') || PHOTO.includes(ext);
  if ((ext === 'pdf' || photo) && location.protocol === 'file:') throw new Error('need-web');
  if (ext === 'doc' || ext === 'xls') throw new Error('old-office');
  if (photo) return { text: (await recognize(await toCanvas(file, 2400), status)).trim(), scanned: true };
  const buffer = await file.arrayBuffer();
  if (ext === 'docx') return docxToText(buffer);
  if (ext === 'txt') return { text: decodeText(buffer) };
  if (ext === 'csv') return { text: rowsToText(parseCsv(decodeText(buffer).replace(/^\ufeff/, ''))) };
  if (ext === 'xlsx') return { text: rowsToText(await xlsxRows(buffer)) };
  if (ext === 'pdf') return readPdf(buffer, status);
  throw new Error('type');
}
