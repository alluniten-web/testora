import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, rowsToText, layoutLines } from '../js/files.js';
import { parseText } from '../js/parse.js';
test('CSV с кавычками и столбцом ответа', () => {
  const text = rowsToText(parseCsv('№;Вопрос;A;B;C;Ответ\n1;"Где; ""там""?";да;нет;;B\n2;Кто?;я;ты;он;3\n'));
  const { questions: q } = parseText(text, { rule: 'first' });
  assert.deepEqual(q.map((x) => [x.text, x.options.length, x.correct]), [['Где; "там"?', 2, [1]], ['Кто?', 3, [2]]]);
});
test('таблица без заголовка: первый вариант', () => {
  const { questions: q } = parseText(rowsToText([['Столица', 'Париж', 'Лион'], ['Река', 'Сена', 'Рона']]), { rule: 'first' });
  assert.deepEqual(q.map((x) => [x.text, x.options, x.correct]), [['Столица', ['Париж', 'Лион'], [0]], ['Река', ['Сена', 'Рона'], [0]]]);
});
test('PDF: перенос строки склеивается, промежуток делит вопросы', () => {
  const l = (str, y, w, bold = false) => ({ str, x: 50, y, w, h: 12, bold });
  const out = layoutLines([l('Какой длинный вопрос не поместился в одну', 700, 500), l('строку документа?', 686, 120), l('да', 672, 20, true), l('нет', 658, 20), l('Второй?', 620, 60), l('а', 606, 10), l('б', 592, 10)]);
  assert.deepEqual(out.map((x) => x.text), ['Какой длинный вопрос не поместился в одну строку документа?', 'да', 'нет', '', 'Второй?', 'а', 'б']);
  assert.deepEqual(out[1].on, ['b']);
});
import { calcStep } from '../js/calculator.js';
test('калькулятор', () => {
  const run = (keys) => [...keys].reduce(calcStep, calcStep({}, 'C')).x;
  assert.equal(run('12+3×2='), '30'); assert.equal(run('0.1+0.2='), '0.3'); assert.equal(run('5÷0='), 'Ошибка'); assert.equal(run('5÷0=7'), '7');
});
