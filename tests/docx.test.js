import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { docxToText, xmlToText, decodeText } from '../js/docx.js';
import { parseText } from '../js/parse.js';
const p = (t, rpr = '', ppr = '') => `<w:p>${ppr}<w:r><w:rPr>${rpr}</w:rPr><w:t>${t}</w:t></w:r></w:p>`;

test('жирный правильный вариант получает знак', () => {
  const r = xmlToText(p('Где?') + p('там') + p('тут', '<w:b/>') + '<w:p/>' + p('Кто &amp; как?') + p('я', '<w:b/>') + p('ты', '<w:b w:val="0"/>'));
  assert.equal(r.marked, true);
  const { questions: q } = parseText(r.text, { rule: 'mark', mark: '✔' });
  assert.deepEqual(q.map((x) => x.correct), [[1], [0]]);
  assert.equal(q[1].text, 'Кто & как?');
});
test('жирные вопросы не считаются ответами', () => {
  assert.equal(xmlToText(p('Где?', '<w:b/>') + p('там') + p('тут') + '<w:p/>' + p('Кто?', '<w:b/>') + p('я') + p('ты')).marked, false);
});
test('границы вопросов из уровней списка Word', () => {
  const l = (n) => `<w:pPr><w:numPr><w:ilvl w:val="${n}"/><w:numId w:val="1"/></w:numPr></w:pPr>`;
  const r = xmlToText(p('Раз', '', l(0)) + p('а', '', l(1)) + p('б', '', l(1)) + p('Два', '', l(0)) + p('в', '', l(1)) + p('г', '', l(1)));
  assert.equal(r.text, 'Раз\nа\nб\n\nДва\nв\nг');
});
test('читает сжатый zip', async () => {
  const name = Buffer.from('word/document.xml');
  const data = zlib.deflateRawSync(Buffer.from(p('Привет')));
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(data.length, 18); local.writeUInt16LE(name.length, 26);
  const cd = Buffer.alloc(46); cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(8, 10); cd.writeUInt32LE(data.length, 20); cd.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + name.length + data.length, 16);
  const all = Uint8Array.from(Buffer.concat([local, name, data, cd, name, end]));
  assert.equal((await docxToText(all.buffer)).text, 'Привет');
  await assert.rejects(docxToText(new Uint8Array(40).buffer));
});
test('txt в кодировке Windows-1251', () => {
  assert.equal(decodeText(Uint8Array.from([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2]).buffer), 'Привет');
});
test('картинка Word попадает к своему вопросу', () => {
  const img = '<w:p><w:r><w:drawing><a:blip r:embed="r1"/></w:drawing></w:r></w:p>';
  const r = xmlToText(p('Что на рисунке?') + img + p('сердце') + p('почка'), { r1: 'X' });
  assert.equal(r.text, 'Что на рисунке? [рис. 1]\nсердце\nпочка');
  assert.deepEqual(r.images, { 1: 'X' });
  assert.equal(r.hasMedia, false);
});
