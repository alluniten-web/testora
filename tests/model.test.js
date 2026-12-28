import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/model.js';
import * as S from '../js/session.js';
const now = new Date(2026, 0, 10, 15).getTime();
const Q = (id) => ({ id, text: id, options: ['да', 'нет', 'может'], correct: [0] });
const make = () => { const d = M.emptyData(); M.saveFolder(d, { id: 'f', name: 'Ф' }, 1); M.saveFolder(d, { id: 'g', name: 'Г', parentId: 'f' }, 1); M.saveTest(d, { id: 't', name: 'Т', folderId: 'g', questions: [Q('q1'), Q('q2')] }, 1); return d; };

test('ошибка уходит после 3 верных подряд', () => {
  const d = make();
  M.applyAnswer(d, 'q1', false, now);
  for (const ok of [true, true, false, true, true]) M.applyAnswer(d, 'q1', ok, now);
  assert.equal(M.progressOf(d, 'q1').inErrors, true);
  M.applyAnswer(d, 'q1', true, now);
  assert.equal(M.progressOf(d, 'q1').inErrors, false);
});
test('повтор через 1, 3 и 7 дней', () => {
  const d = make(), qs = M.questionsOf(d.tests);
  M.applyAnswer(d, 'q1', false, now);
  assert.equal(M.dueIn(d, qs, now).length, 0);
  M.applyAnswer(d, 'q1', true, now); // раньше срока шаг не двигается
  let t = now;
  for (const days of [1, 3, 7]) {
    assert.equal(M.dueIn(d, qs, t + (days - 1) * M.DAY).length, 0);
    t += days * M.DAY;
    assert.equal(M.dueIn(d, qs, t).length, 1);
    M.applyAnswer(d, 'q1', true, t);
  }
  assert.equal(M.progressOf(d, 'q1').due, null);
});
test('раздел включает вложенные и удаляется целиком', () => {
  const d = make();
  assert.equal(M.folderTests(d, 'f').length, 1);
  M.removeFolder(d, 'f', 5);
  assert.deepEqual([d.folders.length, d.tests.length], [0, 0]);
});
test('объединение: свежий прогресс, избранное, удалённое не возвращается', () => {
  const a = make(), b = make();
  M.applyAnswer(a, 'q1', false, 100); M.applyAnswer(b, 'q1', true, 200); M.toggleMark(a, 'q1', 'fav', 300); M.setMark(b, 'q1', 'memo', 'запомнить', 250);
  M.saveTest(b, { id: 't2', name: 'Новый', questions: [Q('q9')] }, 50);
  let m = M.mergeData(a, b);
  assert.equal(m.progress.q1.right, 1); assert.equal(m.progress.q1.fav, true); assert.equal(m.progress.q1.memo, 'запомнить'); assert.equal(m.tests.length, 2);
  M.removeTest(a, 't', 400);
  m = M.mergeData(a, b);
  assert.deepEqual(m.tests.map((t) => t.id), ['t2']);
});
test('объединение не создаёт кольцо из разделов', () => {
  const a = make(), b = make();
  M.saveFolder(a, { id: 'f', name: 'Ф', parentId: 'g' }, 9); M.saveFolder(a, { id: 'g', name: 'Г', parentId: null }, 9);
  const m = M.mergeData({ ...a, folders: [a.folders[0]] }, { ...b, folders: [b.folders[1]] });
  assert.equal(m.folders.some((f) => f.parentId === null), true);
  M.folderPath(m, 'g');
});
test('чужой файл отвергается, битые вопросы отбрасываются', () => {
  assert.throws(() => M.normalize({ a: 1 })); assert.throws(() => M.normalize(null));
  const d = M.normalize({ folders: [], tests: [{ id: 't', name: 5, folderId: 'нет', questions: [Q('q'), { id: 'x', options: ['а'], correct: [7] }, null] }], progress: { q: { right: 'x' } } });
  assert.equal(d.tests[0].questions.length, 1); assert.equal(d.tests[0].folderId, null); assert.equal(d.progress.q.right, 0);
  assert.deepEqual(M.normalize(JSON.parse(JSON.stringify(d))), d);
});
test('перемешивание сохраняет правильный ответ', () => {
  for (let i = 0; i < 50; i++) {
    const s = S.createSession([Q('a'), Q('b')]);
    for (const it of s.items) assert.deepEqual(it.correct.map((c) => it.options[c]), ['да']);
  }
});
test('экзамен: пропуск это ошибка, время не больше лимита', () => {
  const s = S.createSession([Q('a'), Q('b')], { mode: 'exam', minutes: 10, now });
  S.pick(s.items[0], s.items[0].correct[0]);
  const r = S.finish(s, now + M.DAY);
  assert.deepEqual([r.total, r.right, r.ms], [2, 1, 600000]);
});
test('тренировка: несколько правильных, ответ фиксируется', () => {
  const s = S.createSession([{ ...Q('a'), correct: [0, 1] }, Q('b')], { shuffleOptions: false, shuffleQuestions: false });
  const it = s.items[0];
  S.pick(it, 0); S.pick(it, 1); assert.equal(S.check(it), true);
  S.pick(it, 2); assert.deepEqual(it.picked, [0, 1]);
  assert.equal(S.finish(s).total, 1);
});
test('до победы: ошибка возвращается, результат по первым попыткам', () => {
  const s = S.createSession([Q('a'), Q('b')], { mode: 'win', shuffleQuestions: false });
  const answer = (i, ok) => { const it = s.items[i]; S.pick(it, ok ? it.correct[0] : it.options.findIndex((_, k) => !it.correct.includes(k))); S.check(it); S.requeue(s, it); };
  answer(0, false); answer(1, true);
  assert.equal(s.items.length, 3); assert.equal(s.items[2].id, 'a');
  answer(2, true);
  assert.equal(s.items.length, 3);
  const r = S.finish(s);
  assert.deepEqual([r.total, r.right], [2, 1]);
});
test('пауза сдвигает конец экзамена и не входит во время', () => {
  const s = S.createSession([Q('a')], { mode: 'exam', minutes: 1, now });
  S.pause(s, now + 10000); S.unpause(s, now + 500000);
  assert.equal(s.endsAt, now + 60000 + 490000);
  assert.equal(S.finish(s, now + 505000).ms, 15000);
});
test('зачёркивание снимает выбор, выбор снимает зачёркивание', () => {
  const it = S.createSession([Q('a')]).items[0];
  S.pick(it, 1); S.strike(it, 1); assert.deepEqual([it.picked, it.struck], [[], [1]]);
  S.pick(it, 1); assert.deepEqual([it.picked, it.struck], [[1], []]);
});
test('перенос вопросов сохраняет прогресс и картинку', () => {
  const d = make(); M.saveTest(d, { id: 't2', name: 'Б', questions: [{ ...Q('z'), img: 'data:image/png;base64,AAAA' }] }, 1);
  M.applyAnswer(d, 'q1', false, now); M.moveQuestions(d, new Set(['q1']), 't2', now);
  assert.deepEqual(d.tests.find((t) => t.id === 't2').questions.map((q) => q.id), ['z', 'q1']);
  assert.equal(M.progressOf(d, 'q1').inErrors, true);
  assert.equal(M.normalize(JSON.parse(JSON.stringify(d))).tests.find((t) => t.id === 't2').questions[0].img, 'data:image/png;base64,AAAA');
});
