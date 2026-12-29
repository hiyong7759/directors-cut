// 대본 화면. 감독이 떠올린 이야기를 적으면 AI 작가가 대본으로 늘려 주고, 감독이 읽으며 고친다.
// 내가 아는 이야기여야 배우에게 할 말이 생긴다.
import { DINNER } from './story.js';
import { write } from './writing.js';
import { whyFailed } from './ai.js';
import { s, up, setStory, setBudget, toShoot } from './state.js';
import { noSpend } from './budget.js';
import { $, el, btn, area, barLine } from './dom.js';

let current = null; // 지금 쓰고 있는 작가. 감독이 그만 쓰게 하면 버린다

async function askWriter() {
  const call = current = new AbortController();
  up({ writing: true, writeError: '' });
  try {
    const made = await write(s.idea.trim(), s.end.trim(), call.signal, (n) => { if (n && $('writing')) $('writing').textContent = `작가가 대사 ${n}번째 줄을 쓰고 있습니다.`; });
    if (current !== call) return;
    s.end = made.story.end || s.end;
    setStory(made);
  } catch (e) {
    if (current === call) up({ writing: false, writeError: whyFailed(e?.code, '작가') });
  }
}
function stopWriter() { current?.abort(); current = null; up({ writing: false }); }

const ready = () => s.story?.lines.length > 0 && s.story.lines.every((l) => l.line.trim());
// 글자를 고칠 때는 아래 막대만 바꿔 쓰던 자리를 잃지 않게 한다
function edited() { s.rev += 1; $('bar').replaceChildren(drawBar()); }
const field = (obj, key, more) => area(obj[key], (v) => { obj[key] = v; edited(); }, more);

function drawIdea() {
  const go = btn(s.story ? '이 이야기로 대본 새로 쓰기' : 'AI 작가와 이야기 늘리기', askWriter, s.story ? '' : 'dark', { disabled: s.writing || !s.idea.trim() });
  return el('section', { cls: 'idea' },
    el('h2', {}, '어떤 이야기를 찍을까요?'),
    el('label', {}, '떠오른 이야기', area(s.idea, (v) => { s.idea = v; go.disabled = !v.trim(); }, { id: 'idea', cls: 'box', rows: 4, disabled: s.writing, placeholder: '한두 줄이면 됩니다. 예: 20년 단골이 폐업하는 식당에 마지막으로 밥 먹으러 온다' })),
    el('label', {}, '마지막에 관객이 느꼈으면 하는 것', area(s.end, (v) => { s.end = v; if (s.story) { s.story.end = v; edited(); } }, { id: 'end', cls: 'box', rows: 2, disabled: s.writing, placeholder: '비워 두면 작가가 정합니다' })),
    el('div', { cls: 'btns' }, go, s.writing && btn('그만 쓰기', stopWriter)),
    (s.writing || s.writeError) && el('p', { id: 'writing', role: 'status', cls: s.writeError ? 'warn' : '' }, s.writeError || '작가가 이야기를 짜고 있습니다.'),
    drawBudget());
}

// 예산을 넘겨도 촬영을 막지는 않는다. 넘긴 만큼 슬레이트에 붉게 남는다
function drawBudget() {
  const set = (e) => { const n = Math.round(+e.target.value); setBudget(n >= 1 ? Math.min(n, 100000) : s.budget); e.target.value = s.budget; };
  return el('div', { cls: 'budget' },
    el('label', {}, '이 영화의 예산', el('span', {}, el('input', { id: 'budget', type: 'number', min: 1, max: 100000, step: 1, inputMode: 'numeric', value: s.budget, onchange: set }), '원')),
    btn('쓴 돈 0원으로 되돌리기', () => up({ spent: noSpend() }), 'small', { disabled: s.writing || !Object.values(s.spent).some(Boolean) }),
    el('p', {}, 'AI 작가와 배우를 부를 때 드는 실제 비용을 어림해서 뺍니다.'));
}

function drawPeople() {
  return el('div', { cls: 'people' }, ...s.story.people.map((p) => el('article', {},
    el('h3', {}, `${p.name} `, el('span', {}, p.intro)),
    ...[['past', '사연'], ['secret', '비밀'], ['unknown', '모르는 것']].map(([k, label]) => el('label', {}, label, field(p, k, { cls: 'bare' }))))));
}

function drawLines() {
  const { lines, people } = s.story, redo = (next) => { s.story.lines = next; s.rev += 1; up({}); };
  return lines.map((l, i) => el('div', { cls: 'write' },
    l.before && field(l, 'before', { cls: 'bare before', 'aria-label': `${i + 1}번째 대사 앞 지문` }),
    el('div', { cls: 'one' },
      el('select', { 'aria-label': `${i + 1}번째 대사를 하는 사람`, onchange: (e) => { l.who = e.target.value; edited(); } }, ...people.map((p) => el('option', { value: p.name, selected: p.name === l.who }, p.name))),
      field(l, 'line', { id: `line-${i}`, cls: 'bare', 'aria-label': `${i + 1}번째 대사` }),
      el('div', { cls: 'edit' },
        btn('아래에 추가', () => { redo(lines.toSpliced(i + 1, 0, { who: people.find((p) => p.name !== l.who)?.name || l.who, line: '', before: '' })); $(`line-${i + 1}`).focus(); }, 'small', { 'aria-label': `${i + 1}번째 대사 아래에 추가` }),
        btn('지우기', () => redo(lines.toSpliced(i, 1)), 'small', { 'aria-label': `${i + 1}번째 대사 지우기`, disabled: lines.length < 2 })))));
}

export function drawScript() {
  const paper = s.story
    ? [field(s.story, 'title', { cls: 'bare title', 'aria-label': '장면 이름' }), field(s.story, 'plot', { cls: 'bare', 'aria-label': '줄거리' }), drawPeople(), ...drawLines()]
    : [el('h2', {}, '대본'), el('p', {}, '이야기를 적고 작가를 부르면 대본이 여기에 나옵니다.'), el('div', { cls: 'btns' }, btn('보기로 저녁 식탁 대본 열기', () => { s.end = DINNER.story.end; setStory(DINNER); }, '', { disabled: s.writing }))];
  return [el('div', { cls: 'desk' }, drawIdea(), el('section', { cls: 'paper', 'aria-label': '대본' }, ...paper))];
}

export function drawBar() {
  if (!s.story) return '';
  const text = !ready() ? '빈 대사가 있습니다. 채우거나 지워 주세요.' : s.shot.length && s.rev !== s.takeRev ? '대본을 고쳤습니다. 찍던 테이크는 버리고 새로 찍습니다.' : '대본은 자유롭게 고칠 수 있습니다.';
  return barLine(text, btn('이 대본으로 촬영하기', () => { toShoot(); scrollTo(0, 0); }, 'dark', { disabled: !ready() || s.writing }));
}
export const canShoot = () => ready() && !s.writing;
