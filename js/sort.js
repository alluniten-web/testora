// Распределение файлов: где правильный ответ и в какой раздел положить. Без DOM, проверяется в tests/sort.test.js.
import { parseText, hasKeys } from './parse.js';
import { AUTO_MARK } from './docx.js';

export const titleOf = (fileName) => fileName.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();

export const parseWith = (text, { rule, mark }) => (rule === 'first'
  ? parseText(text.replace(new RegExp(`^${AUTO_MARK}\\s*`, 'gm'), ''), { rule })
  : parseText(text, { rule, mark })).questions;

// how: styled (выделен в файле), keys (строки «Ответ:»), знак или first.
export function detectRule(text, marked = false) {
  const byMark = { rule: 'mark', mark: AUTO_MARK };
  if (marked) return { ...byMark, how: 'styled' };
  // Знак считается найденным, если он выделяет часть вариантов хотя бы в 40% вопросов.
  const found = (mark) => {
    const qs = parseWith(text, { rule: 'mark', mark });
    const hit = qs.filter((q) => q.correct.length && q.correct.length < q.options.length).length;
    return hit > 0 && hit >= qs.length * 0.4;
  };
  if (hasKeys(text) && found(AUTO_MARK)) return { ...byMark, how: 'keys' };
  for (const mark of [AUTO_MARK, '+', '*', '#']) if (found(mark)) return { rule: 'mark', mark, how: mark === AUTO_MARK ? 'styled' : mark };
  return { rule: 'first', mark: '', how: 'first' };
}

// ---- предметы. Более точные стоят выше: «биохимия» раньше «химии».
const SUBJECTS = [
  ['Патофизиология', /патофизиол|патологическ[а-яё]*\s+физиол|patofiziol/],
  ['Патологическая анатомия', /патанатом|патологическ[а-яё]*\s+анатом/],
  ['Биохимия', /биохими|b[iy]okim|biochem/, /фермент|глик[оа]л|гликоген|аминокислот|нуклеотид|кофермент|кребс|метабол|липид|холестерин|биосинтез|окислит[а-яё]* фосфор|карбоксил|дегидрогеназ|трансамин|мочевин/],
  ['Микробиология', /микробиол|mikrobiol|microbiol/, /бактери|вирус|возбудител|микроорганизм|стафилокок|стрептокок|грамотриц|грамполож|питательн[а-яё]* сред|антиген|токсин|спор[ыа]\b|фаг/],
  ['Гистология', /гистол|цитолог|эмбриол|gistol|histol/, /эпители|окраск|базальн[а-яё]* мембран|соединительн[а-яё]* ткан|фибробласт|хондроцит|остеоцит|цитоплазм|микроскоп|гистолог/],
  ['Фармакология', /фармак|farmak|pharmac/, /препарат|лекарств|побочн|антагонист|агонист|дозировк|фармак|блокатор|передозиров/],
  ['Физиология', /физиол|f[iy]ziolog|physiol/, /потенциал[а-яё]* (?:действ|поко)|возбудимост|рефлекс|пульс|артериальн[а-яё]* давлен|давлени[а-яё]* кров|кровяно|скорост[а-яё]* (?:кров|движен)|кровоток|вазомотор|сердечн[а-яё]* (?:цикл|выброс)|систол|диастол|минутн[а-яё]* объ[её]м|лимфообраз|функци[а-яё]* лимф|тонус|секреци|жизненн[а-яё]* [её]мкост|гуморальн|фильтраци|газообмен|электрокардио|экг|синапс|гемодинам|микроциркул/],
  ['Анатомия', /анатом|anatom/, /кост[ьи](?![а-яё])|отрост|борозд|отверсти|ямк[аие]|иннервир|кровоснабж|связк|бугор|бугр|гребен|сустав|прикрепл|чем образован|границ/],
  ['Генетика', /генетик|genetik/, /аллел|генотип|фенотип|хромосом|наследован|мутаци|гомозигот|гетерозигот/],
  ['Биология', /биолог|b[iy]olog/, /фотосинтез|популяци|экосистем|эволюц|митоз|мейоз|классу? (?:млеко|птиц|рыб)|растени|хлоропласт/],
  ['Химия', /хими|k[iy]m[iy]yo|chemist/, /молярн|валентност|оксид|щ[её]лоч|раствор[а-яё]* кислот|изомер|алкан|реакци[а-яё]* (?:замещ|нейтрал|соедин)|периодическ|электроотриц/],
  ['Физика', /физик(?!альн)|fizika|physics/, /ускорени|сопротивлени[а-яё]* проводник|магнитн[а-яё]* пол|импульс[а-яё]* тел|сил[аы] ток|линз|кинетическ[а-яё]* энерг|ньютон|электрическ[а-яё]* пол|маятник/],
  ['Математика', /математ|алгебр|геометри|matemat|algebra|geometr/, /уравнени|логарифм|интеграл|производн[а-яё]* функц|треугольник|sin|cos|вектор|корен[ья] уравн|многочлен/],
  ['История', /истори(?!.{0,4}болезн)|tarix|history/, /в каком году|импери|революци|войн[аыу]|династи|правител|восстани|царств|амир|темур/],
  ['География', /географ|geograf/, /материк|океан|столиц|полуостров|климат|полезн[а-яё]* ископаем|рек[аи]|широт/],
  ['Право', /(?:^|[^а-яё])прав[оау](?![а-яё])|правовед|юрид|huquq/, /конституци|кодекс|уголовн|гражданск[а-яё]* прав|правонаруш|юридическ|законодател/],
  ['Английский язык', /англ|english|ingliz/, /\b(?:choose|the correct|which|sentence|verb|fill in|she|they|does)\b/],
  ['Русский язык', /русск|rus t[iy]li/, /подлежащ|сказуем|деепричаст|орфограмм|существительн|спряжени|запят/],
  ['Информатика', /информат|informat/, /алгоритм|байт|программирован|операционн[а-яё]* систем|процессор|двоичн/],
  ['Неврология', /невролог|nevrolog/], ['Терапия', /терапи|terapiya/], ['Хирургия', /хирург|xirurg/], ['Педиатрия', /педиатр|pediatr/],
  ['Акушерство и гинекология', /акушер|гинеколог|ginekolog/], ['Гигиена', /гигиен|gigiyena/], ['Инфекционные болезни', /инфекцион/],
  ['Патология', /патолог|patolog/], ['Латинский язык', /латин|lotin/], ['Философия', /философ|falsafa/], ['Психология', /психолог|psixolog/],
];

const norm = (s) => s.normalize('NFC').toLowerCase().replace(/_/g, ' ');
export function subjectsIn(name) {
  let rest = norm(name);
  const out = [];
  for (const [title, re] of SUBJECTS) if (re.test(rest)) { out.push(title); rest = rest.replace(re, ' '); }
  return out;
}

// Предмет по вопросам называется, только если он заметно опережает остальные.
export function subjectOfQuestions(questions) {
  const texts = questions.map((q) => norm([q.text, ...q.options].join('\n')));
  const [best, second] = SUBJECTS.filter(([, , words]) => words).map(([title, , words]) => ({ title, n: texts.filter((t) => words.test(t)).length })).sort((a, b) => b.n - a.n);
  return best.n >= 3 && best.n >= texts.length * 0.3 && best.n >= second.n * 1.7 ? best.title : null;
}

const COMMON = /^(?:тест[а-яё]*|тем[аыеу]|вопрос[а-яё]*|раздел[а-яё]*|занят[а-яё]*|курс[а-яё]*|ответ[а-яё]*|модул[а-яё]*|семестр[а-яё]*|глав[аы]|част[ьи]|копия|и|по|на|для|с|test|mavzu|\d+)$/;
const tokens = (s) => norm(s).match(/[a-zа-яё]+|\d+/g) ?? [];
function same(a, b) {
  if (a === b) return true;
  let n = 0;
  while (n < a.length && a[n] === b[n]) n++;
  return n >= 5 && n >= Math.min(a.length, b.length) - 2;
}

// Раздел, все слова названия которого есть в имени файла. Равный счёт у двух разделов: не угадываем.
function byFolderName(folders, name) {
  const words = tokens(name), byId = new Map(folders.map((f) => [f.id, f]));
  const own = (f) => {
    const mine = tokens(f.name);
    return mine.length && mine.every((t) => words.some((w) => same(t, w))) ? mine.reduce((sum, t) => sum + (COMMON.test(t) ? 1 : 10), 0) : 0;
  };
  const scored = folders.map((f) => {
    let score = own(f);
    if (score) for (let p = byId.get(f.parentId), i = 0; p && i < 20; p = byId.get(p.parentId), i++) score += own(p);
    return { f, score };
  }).filter((s) => s.score >= 2).sort((a, b) => b.score - a.score);
  return scored.length && scored[0].score > (scored[1]?.score ?? 0) ? scored[0] : null;
}

function bySubject(folders, title) {
  const match = folders.filter((f) => { const s = subjectsIn(f.name); return s.length === 1 && s[0] === title; });
  const exact = match.filter((f) => norm(f.name) === norm(title));
  if (exact.length === 1) return { id: exact[0].id };
  if (match.length === 1) return { id: match[0].id };
  return match.length ? { ask: true } : { create: title };
}

// → {id, why} | {create, why} | {ask: true}. why: name или questions.
export function suggestFolder(folders, name, questions) {
  const named = byFolderName(folders, name), subjects = subjectsIn(name);
  // «Тема 2» в чужом предмете слабее, чем предмет в имени файла.
  if (named && (named.score >= 10 || !subjects.length)) return { id: named.f.id, why: 'name' };
  if (subjects.length === 1) return { ...bySubject(folders, subjects[0]), why: 'name' };
  const title = subjects.length ? null : subjectOfQuestions(questions);
  return title ? { ...bySubject(folders, title), why: 'questions' } : { ask: true };
}
