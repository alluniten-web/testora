// Чтение .docx и .txt без сторонних библиотек.
import { parseText } from './parse.js';

export const AUTO_MARK = '✔';

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export const readZipText = async (buffer, name) => new TextDecoder().decode(await readZipEntry(buffer, name));

export async function readZipEntry(buffer, name) {
  const v = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not-zip');
  let p = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0; i--) {
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true);
    const at = v.getUint32(p + 42, true);
    if (new TextDecoder().decode(new Uint8Array(buffer, p + 46, nameLen)) === name) {
      const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
      const data = new Uint8Array(buffer, start, size);
      return v.getUint16(p + 10, true) === 0 ? data : inflate(data);
    }
    p += 46 + nameLen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  throw new Error('no-entry');
}

const ENTITIES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
export const unescapeXml = (s) => s.replace(/&(#x?[\da-f]+|\w+);/gi, (all, e) => {
  if (e[0] !== '#') return ENTITIES[e] ?? all;
  return String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
});

const isOn = (xml, tag) => {
  const m = xml.match(new RegExp(`<w:${tag}(?:\\s[^>]*)?/?>`));
  return Boolean(m) && !/w:val="(?:0|false|none|auto|0{6})"/i.test(m[0]);
};
const STYLES = ['highlight', 'b', 'color'];

function readParagraph(xml, addImage) {
  const runs = [];
  for (const [, run] of xml.matchAll(/<w:r(?:\s[^>]*)?>([\s\S]*?)<\/w:r>/g)) {
    const props = run.match(/<w:rPr>([\s\S]*?)<\/w:rPr>/)?.[1] ?? '';
    let text = '';
    for (const m of run.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:(br|cr|tab)(?:\s[^>]*)?\/>|<a:blip\s[^>]*r:embed="([^"]+)"/g)) {
      if (m[3]) text += addImage(m[3]);
      else text += m[2] ? (m[2] === 'tab' ? ' ' : '\n') : unescapeXml(m[1]);
    }
    if (text) runs.push({ text, on: STYLES.filter((s) => isOn(props, s)) });
  }
  // Мягкие переносы внутри абзаца становятся отдельными строками.
  const lines = [[]];
  for (const r of runs) {
    r.text.split('\n').forEach((text, i) => {
      if (i) lines.push([]);
      lines[lines.length - 1].push({ text, on: r.on });
    });
  }
  const level = xml.match(/<w:numPr>[\s\S]*?<w:ilvl w:val="(\d+)"/);
  return lines.map((parts) => {
    const solid = parts.filter((r) => r.text.trim());
    return {
      text: parts.map((r) => r.text).join('').trim(),
      level: level ? Number(level[1]) : null,
      on: solid.length ? STYLES.filter((s) => solid.every((r) => r.on.includes(s))) : [],
    };
  });
}

// Выделение считается ответом, если почти в каждом вопросе выделена часть вариантов.
export function answerStyle(lines) {
  return STYLES.find((style) => {
    const marked = lines.map((l) => (l.on.includes(style) ? '\u0001' : '') + l.text).join('\n');
    if (!marked.includes('\u0001')) return false;
    const { questions } = parseText(marked, { rule: 'mark', mark: '\u0001' });
    const good = questions.filter((q) => !q.text.includes('\u0001') && q.correct.length && q.correct.length < q.options.length);
    return questions.length > 0 && good.length / questions.length >= 0.7;
  }) ?? null;
}

const PICTURE = /^(?:\[рис\. \d+\]\s*)+$/;
// Картинка отдельной строкой относится к строке над ней, а если выше пусто, к строке под ней.
function joinPictures(lines) {
  const out = [];
  let wait = '';
  for (const l of lines) {
    if (PICTURE.test(l.text)) {
      const prev = out[out.length - 1];
      if (prev?.text) prev.text += ' ' + l.text;
      else wait = l.text;
    } else if (l.text && wait) { out.push({ ...l, text: `${l.text} ${wait}` }); wait = ''; } else out.push(l);
  }
  return out;
}

// Общий выход для Word и PDF: выделенные варианты получают знак ✔.
export function linesToText(lines) {
  const style = answerStyle(lines);
  return { text: lines.map((l) => (style && l.text && l.on.includes(style) ? `${AUTO_MARK} ${l.text}` : l.text)).join('\n').trim(), marked: Boolean(style) };
}

export function xmlToText(source, pictures = {}) {
  const images = {};
  const addImage = (rid) => {
    if (!pictures[rid]) return '';
    const n = Object.keys(images).length + 1;
    images[n] = pictures[rid];
    return ` [рис. ${n}]`;
  };
  const xml = source.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '').replace(/<w:p(?:\s[^>]*)?\/>/g, '<w:p></w:p>');
  let lines = [];
  for (const m of xml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>|<\/w:tr>/g)) {
    if (m[1] === undefined) lines.push({ text: '', level: null, on: [] });
    else lines.push(...readParagraph(m[1], addImage));
  }
  lines = joinPictures(lines);
  // В списках Word номера не хранятся в тексте, поэтому границы вопросов берём из уровней.
  const levels = new Set(lines.filter((l) => l.text).map((l) => l.level));
  const top = levels.has(null) && levels.size > 1 ? null : levels.has(0) && levels.has(1) ? 0 : undefined;
  if (top !== undefined) {
    lines = lines.flatMap((l, i) => {
      const prev = lines[i - 1];
      return l.text && l.level === top && prev?.text && prev.level !== top ? [{ text: '', level: null, on: [] }, l] : [l];
    });
  }
  const drawings = xml.match(/<w:drawing|<w:pict/g)?.length ?? 0;
  return { ...linesToText(lines), images, hasMedia: /<m:oMath/.test(xml) || drawings > Object.keys(images).length };
}

export async function docxToText(buffer) {
  const rels = await readZipText(buffer, 'word/_rels/document.xml.rels').catch(() => '');
  const pictures = {};
  for (const [tag] of rels.matchAll(/<Relationship\s[^>]*>/g)) {
    const target = tag.match(/Target="([^"]+)"/)?.[1];
    const type = target?.match(/\.(png|jpe?g|gif|webp)$/i)?.[1].toLowerCase();
    if (type && !/TargetMode="External"/.test(tag)) pictures[tag.match(/\sId="([^"]+)"/)[1]] = { path: target.startsWith('/') ? target.slice(1) : `word/${target}`, type: type === 'jpg' ? 'jpeg' : type };
  }
  const result = xmlToText(await readZipText(buffer, 'word/document.xml'), pictures);
  for (const [n, p] of Object.entries(result.images)) result.images[n] = new Blob([await readZipEntry(buffer, p.path)], { type: `image/${p.type}` });
  return result;
}

export function decodeText(buffer) {
  const b = new Uint8Array(buffer);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1251').decode(b); }
}
