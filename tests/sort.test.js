import test from 'node:test';
import assert from 'node:assert/strict';
import { detectRule, parseWith, suggestFolder, subjectsIn, subjectOfQuestions, titleOf } from '../js/sort.js';

const F = (id, name, parentId = null) => ({ id, name, parentId });
const block = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('\n\n');

test('правило ответа для каждого файла своё', () => {
  assert.equal(detectRule(block(4, (i) => `Вопрос ${i}?\nда\nнет\nне знаю`)).how, 'first');
  assert.equal(detectRule(block(4, (i) => `Вопрос ${i}?\nда\n+нет\nне знаю`)).how, '+');
  assert.equal(detectRule(block(4, (i) => `Вопрос ${i}?\nда\n*нет\nне знаю`)).how, '*');
  assert.equal(detectRule(block(4, (i) => `Вопрос ${i}?\n====\n#да\n====\nнет\n++++`)).how, '#');
  assert.equal(detectRule(block(4, (i) => `Вопрос ${i}?\nA) да\nB) нет\nОтвет: B`)).how, 'keys');
  assert.equal(detectRule('Вопрос?\n✔ да\nнет', true).how, 'styled');
  // Звёздочка у каждого варианта это маркер списка, а не ответ.
  assert.equal(detectRule(block(4, (i) => `Вопрос ${i}?\n* да\n* нет\n* не знаю`)).how, 'first');
  // Вопрос без ключа среди вопросов с ключом остаётся без ответа, а не получает первый вариант.
  const t = 'Один?\nA) да\nB) нет\nОтвет: B\n\nДва?\nA) да\nB) нет\n\nТри?\nA) да\nB) нет\nОтвет: A';
  assert.deepEqual(parseWith(t, detectRule(t)).map((q) => q.correct), [[1], [], [0]]);
});

test('предмет в имени файла', () => {
  assert.deepEqual(subjectsIn('Биохимия тест 3.docx'), ['Биохимия']);
  assert.deepEqual(subjectsIn('МИКРОБИОЛОГИЯ_1'), ['Микробиология']);
  assert.deepEqual(subjectsIn('fiziologiya 20-mavzu.pdf'), ['Физиология']);
  assert.deepEqual(subjectsIn('правильные ответы'), []);
  assert.deepEqual(subjectsIn('20-тема_тест'), []);
  assert.deepEqual(subjectsIn('Физика и химия'), ['Химия', 'Физика']);
  assert.deepEqual(subjectsIn('Биология'.normalize('NFD') + ' Анатомия'), ['Анатомия', 'Биология']);
});

test('раздел: готовый, новый или вопрос человеку', () => {
  const folders = [F('p', 'Нормальная физиология'), F('p2', 'Тема 2', 'p'), F('a', 'Анатомия'), F('c', 'Сосуды и сердце')];
  assert.deepEqual(suggestFolder(folders, 'Физиология 20-тема.docx', []), { id: 'p', why: 'name' });
  assert.deepEqual(suggestFolder(folders, 'Анатомия тема 2.docx', []), { id: 'a', why: 'name' });
  assert.deepEqual(suggestFolder(folders, 'Физиология тема 2.docx', []), { id: 'p', why: 'name' });
  assert.deepEqual(suggestFolder(folders, 'сердце и сосуды.pdf', []), { id: 'c', why: 'name' });
  assert.deepEqual(suggestFolder(folders, 'Биохимия.xlsx', []), { create: 'Биохимия', why: 'name' });
  assert.deepEqual(suggestFolder(folders, '20-тема.docx', []), { ask: true });
  assert.deepEqual(suggestFolder(folders, 'Физика и химия.docx', []), { ask: true });
  const nested = [F('x', 'Физиология'), F('x2', 'Тема 2', 'x'), F('y', 'Анатомия'), F('y2', 'Тема 2', 'y')];
  assert.equal(suggestFolder(nested, 'Физиология Тема 2.docx', []).id, 'x2');
  assert.equal(suggestFolder(nested, 'Анатомия Тема 2.docx', []).id, 'y2');
  assert.deepEqual(suggestFolder(nested, 'Тема 2.docx', []), { ask: true });
  const two = [F('n', 'Нормальная физиология'), F('v', 'Возрастная физиология')];
  assert.equal(suggestFolder(two, 'Физиология.docx', []).ask, true);
});

test('предмет по вопросам, только когда ясно', () => {
  const q = (text) => ({ text, options: ['да', 'нет'], correct: [0] });
  const bio = ['Какой фермент расщепляет крахмал?', 'Где идёт гликолиз?', 'Какая аминокислота незаменима?', 'Что такое кофермент?'].map(q);
  assert.equal(subjectOfQuestions(bio), 'Биохимия');
  assert.equal(subjectOfQuestions(bio.slice(0, 2)), null);
  assert.equal(subjectOfQuestions([...bio, ...['Какая бактерия?', 'Какой вирус?', 'Кто возбудитель?'].map(q)]), null);
  assert.equal(subjectOfQuestions([]), null);
  assert.deepEqual(suggestFolder([F('b', 'Биохимия')], '3-тема.docx', bio), { id: 'b', why: 'questions' });
});

test('название из имени файла', () => assert.equal(titleOf('20-тема_тест.v2.docx'), '20-тема тест.v2'));
