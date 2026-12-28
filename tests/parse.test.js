import test from 'node:test';
import assert from 'node:assert/strict';
import { parseText } from '../js/parse.js';
const first = { rule: 'first' }, plus = { rule: 'mark', mark: '+' };

test('правильный всегда первый, пустая строка между вопросами', () => {
  const { questions: q } = parseText('Столица Франции?\nПариж\nЛион\nНица.\n \nДва плюс два:\n4\n5\n6.', first);
  assert.equal(q.length, 2);
  assert.deepEqual(q[0], { text: 'Столица Франции?', options: ['Париж', 'Лион', 'Ница'], correct: [0], warnings: [] });
});
test('точка у последнего варианта убирается, у всех остаётся', () => {
  assert.deepEqual(parseText('В?\nа.\nб.\nв.', first).questions[0].options, ['а.', 'б.', 'в.']);
  assert.deepEqual(parseText('В?\nдва\nтри...', first).questions[0].options, ['два', 'три...']);
});
test('вопросы без пустой строки между ними делятся', () => {
  const { questions: q } = parseText('Первый?\nа1\nб1\nв1.\nВторой?\nа2\nб2\nв2.', first);
  assert.deepEqual(q.map((x) => x.options.length), [3, 3]);
});
test('весь текст без пустых строк, вопросы с номерами', () => {
  const { questions: q } = parseText('1. Вопрос один\nа\nб\n2. Вопрос два\nв\nг', first);
  assert.deepEqual(q.map((x) => x.text), ['Вопрос один', 'Вопрос два']);
});
test('пустая строка после каждой строки', () => {
  const { questions: q } = parseText('Один?\n\nа\n\nб\n\nДва?\n\nв\n\nг', first);
  assert.deepEqual(q.map((x) => x.options), [['а', 'б'], ['в', 'г']]);
});
test('пустая строка между вопросом и вариантами', () => {
  const { questions: q } = parseText('Один?\n\nа\nб\n\nДва?\n\nв\nг', first);
  assert.deepEqual(q.map((x) => x.options), [['а', 'б'], ['в', 'г']]);
});
test('условие в отдельной строке присоединяется к вопросу', () => {
  const { questions: q } = parseText('Пациенту 40 лет.\nКакой диагноз?\nА) грипп\nБ) ангина', first);
  assert.equal(q[0].text, 'Пациенту 40 лет.\nКакой диагноз?');
  assert.deepEqual(q[0].options, ['грипп', 'ангина']);
});
test('знак до и после буквы варианта, несколько правильных', () => {
  const { questions: q } = parseText('В?\nA) один\n+B) два\nC) +три\nD) четыре +', plus);
  assert.deepEqual(q[0].options, ['один', 'два', 'три', 'четыре']);
  assert.deepEqual(q[0].correct, [1, 2, 3]);
});
test('минусы у неверных убираются, ионы не считаются меткой', () => {
  const { questions: q } = parseText('Ион?\n- Na+\n+ K+\n- Cl', plus);
  assert.deepEqual(q[0].options, ['Na+', 'K+', 'Cl']);
  assert.deepEqual(q[0].correct, [1]);
});
test('E. coli не теряет букву', () => {
  assert.deepEqual(parseText('Кто?\nE. coli\nS. aureus\nB. subtilis', first).questions[0].options, ['E. coli', 'S. aureus', 'B. subtilis']);
});
test('нет метки или мало вариантов: предупреждение', () => {
  assert.deepEqual(parseText('В?\nа\nб', plus).questions[0].warnings, ['no-correct']);
  assert.deepEqual(parseText('В?\nа', first).questions[0].warnings, ['few-options']);
  assert.deepEqual(parseText('В?\nа\nб\nб.', first).questions[0].warnings, ['duplicate']);
});
test('формат ==== ++++ #', () => {
  const { questions: q } = parseText('Вопрос\nв две строки\n====\n# да\n====\nнет\n++++\nЕщё\n====\nа\n====\n#б\n++++', { rule: 'mark', mark: '#' });
  assert.equal(q.length, 2);
  assert.equal(q[0].text, 'Вопрос\nв две строки');
  assert.deepEqual(q[1].correct, [1]);
});
test('числовые варианты не режут вопрос', () => {
  const { questions: q } = parseText('1) Сколько?\n1) два\n2) три\n3) пять\n\n2) Где?\n1) тут\n2) там', first);
  assert.deepEqual(q.map((x) => [x.text, x.options.length]), [['Сколько?', 3], ['Где?', 2]]);
});
test('пустой текст', () => assert.deepEqual(parseText(' \n\n', first).questions, []));
test('дробное число в начале вопроса не считается номером', () => {
  const { questions: q } = parseText('1.5 литра это сколько?\n1.5 кг\n2.5 кг', first);
  assert.equal(q[0].text, '1.5 литра это сколько?');
  assert.deepEqual(q[0].options, ['1.5 кг', '2.5 кг']);
});
test('строка «Ответ:» главнее правила', () => {
  const { questions: q } = parseText('1. Один?\nA) а\nB) б\nC) в\nОтвет: В\n2. Два?\nA) г\nB) д\nC) е\n\nОтвет: A, C\nПояснение: потому что\n\nТри?\nж\nз\nПравильный ответ: з', first);
  assert.deepEqual(q.map((x) => x.correct), [[1], [0, 2], [1]]);
  assert.equal(q[1].note, 'потому что');
  assert.deepEqual(q.map((x) => x.options.length), [3, 3, 2]);
});
test('русские буквы, номера и слитная запись в «Ответ:»', () => {
  const ans = (body) => parseText(body, first).questions[0].correct;
  assert.deepEqual(ans('В?\nа) 1\nб) 2\nв) 3\nОтвет: б и в'), [1, 2]);
  assert.deepEqual(ans('В?\nраз\nдва\nтри\nJavob: 3'), [2]);
  assert.deepEqual(ans('В?\nA) x\nB) y\nC) z\nD) w\nAnswer: BD'), [1, 3]);
  assert.deepEqual(ans('В?\nраз\nдва\nОтвет: что-то'), []);
});
test('распознанное фото: русские А, В, С вместо латинских', () => {
  const { questions: q } = parseText('1. Орган?\nА) сердце\n\nВ) печень\n\nС) лёгкие\n\nD) почка\n\n2. Сколько?\nА) две\n\nВ) три', first);
  assert.deepEqual(q.map((x) => x.options), [['сердце', 'печень', 'лёгкие', 'почка'], ['две', 'три']]);
});
