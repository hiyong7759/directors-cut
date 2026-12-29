// 촬영장. 감독이 액션을 외치고, 배우의 연기를 보다가 끊고, 한마디로 다시 찍게 하는 화면이다.
// 이 화면으로 확인하려는 것: 감독의 말만으로 연기가 달라지고, 그 일이 재미있는가.
import { ACTORS } from './story.js';
import { prepare, perform } from './acting.js';
import { whyFailed } from './ai.js';
import { KINDS, total as sum, won } from './budget.js';
import { s, up, save, actorOf, keyOf } from './state.js';
import { $, el, btn, area, barLine } from './dom.js';

let current = null;   // 지금 연기 중인 호출. 감독이 컷 하면 버린다
let shownAt = 0;      // 마지막 대사가 화면에 나온 때
const opened = new Set(); // 감독이 펼쳐 둔 것. 화면을 다시 그려도 접히지 않게 기억한다
const total = () => s.story.lines.length;

// ── 촬영 전 ───────────────────────────────────────

// 배우마다 이 인물을 어떻게 보는지 먼저 묻는다. 감독은 그 말에 맞장구치거나 고쳐 주면 된다
const asking = new Set();
export async function readThrough() {
  const rev = s.takeRev;
  s.prepError = '';
  await Promise.all(s.story.people.map(async ({ name }) => {
    const key = keyOf(name), id = `${rev} ${key}`;
    if (s.preps[key] || asking.has(id)) return;
    asking.add(id);
    try {
      const said = await prepare(s.story, name, actorOf(name));
      if (s.takeRev === rev) s.preps = { ...s.preps, [key]: said };
    } catch (e) {
      if (s.takeRev === rev) s.prepError = whyFailed(e?.code, '배우');
    }
    asking.delete(id);
    heard();
  }));
}
// 한마디를 쓰는 중에 답이 와도 쓰던 칸은 건드리지 않는다
function heard() {
  save();
  if (s.screen !== 'shoot' || s.mode !== 'idle') return;
  for (const { name } of s.story.people) { const p = $(`prep-${name}`); if (p) p.textContent = saying(name); }
  $('bar').replaceChildren(drawBar());
}
const saying = (who) => (s.preps[keyOf(who)] ? `“${s.preps[keyOf(who)]}”` : s.prepError ? '아직 답을 듣지 못했습니다.' : '대본을 읽고 있습니다.');

// 배우는 한 배역만 맡는다. 다른 배역의 배우를 고르면 둘이 배역을 바꾼다
function pick(who, actor) {
  const cast = { ...s.cast }, other = Object.keys(cast).find((k) => cast[k] === actor);
  if (other) cast[other] = cast[who];
  cast[who] = actor;
  up({ cast }); readThrough();
}

// ── 촬영 ──────────────────────────────────────────

// 다음 배우를 미리 부르되, 감독이 앞 대사를 읽을 시간은 남긴다. 시간은 시안에서 쓴 값이고 측정 근거는 없다
const readingTime = (d) => (d ? Math.min(6500, 1400 + (d.대사.length + d.행동.length) * 32) : 0);

// 대사마다 그 대사를 맡은 배우를 한 번씩 부른다(사용자 결정: 대사마다 호출)
async function roll() {
  const call = current = new AbortController();
  while (s.shot.length < total()) {
    const i = s.shot.length, { who } = s.story.lines[i], actor = actorOf(who), ng = s.ngs[i]?.at(-1);
    up({ mode: 'run', cut: null, error: '', cover: !!ng?.cover });
    let d;
    try {
      d = await perform({ story: s.story, actor, prep: s.preps[keyOf(who)], note: (s.notes[keyOf(who)] || '').trim(), shot: s.shot, ng }, call.signal);
    } catch (e) {
      if (current !== call) return;
      current = null;
      return up({ mode: 'fail', error: whyFailed(e?.code, '배우') });
    }
    if (!ng) await new Promise((r) => setTimeout(r, Math.max(0, shownAt + readingTime(s.shot[i - 1]) - Date.now())));
    if (current !== call) return;
    const { otherModel, ...acted } = d;
    shownAt = Date.now();
    Object.assign(s, { shot: [...s.shot, acted], otherModel });
    // 다시 찍은 대사는 감독이 보고 정할 때까지 멈춘다
    if (ng || s.shot.length === total()) { current = null; return up({ mode: ng ? 'check' : 'end' }); }
  }
  up({ mode: 'end' });
}
// 다른 화면으로 가면 카메라를 멈춘다
export function leave() { if (s.mode === 'run') { stop(); s.mode = s.shot.length ? 'check' : 'idle'; } }
function stop() { current?.abort(); current = null; }
function clap() { const k = $('stick'); k.classList.remove('clap'); void k.offsetWidth; k.classList.add('clap'); }

function action() { clap(); roll(); }
function cutAt(i) { stop(); up({ mode: 'cut', cut: i, word: '', cover: false }); $('word')?.focus({ preventScroll: true }); }
// 끊은 대사만 다시 찍는다. 그 뒤에 찍은 것은 앞이 달라졌으므로 버린다
function retake() {
  const i = s.cut, ngs = Object.fromEntries(Object.entries(s.ngs).filter(([k]) => +k <= i));
  ngs[i] = [...(ngs[i] || []), { ...s.shot[i], word: s.word.trim(), cover: s.cover }];
  Object.assign(s, { ngs, shot: s.shot.slice(0, i) });
  clap(); roll();
}
function resume() { if (s.shot.length === total()) up({ mode: 'end', cut: null, cover: false }); else roll(); }
// 배우와 한마디를 다시 고를 수 있게 촬영 전으로 돌아간다
function again() { opened.clear(); up({ mode: 'idle', take: s.take + 1, shot: [], ngs: {}, cut: null, cover: false }); scrollTo(0, 0); }

// ── 화면 ──────────────────────────────────────────

// 감독이 무엇을 말할지 정하는 바탕. 촬영 중에도 컷 하고 다시 펼쳐 볼 수 있다
const drawStory = () => el('div', { cls: 'story' }, s.story.plot && el('p', {}, s.story.plot),
  el('dl', {}, ...s.story.people.filter((p) => p.secret).map((p) => el('div', {}, el('dt', {}, `${p.name}의 비밀`), el('dd', {}, p.secret)))),
  s.story.end && el('p', {}, el('b', {}, '관객이 느껴야 하는 것 '), s.story.end));

// 촬영 전: 배우의 생각을 듣고 한마디를 해 준다. 이 말이 테이크 내내 배우에게 간다
function drawBefore() {
  if (s.mode !== 'idle') return [el('details', { cls: 'recall', open: opened.has('story'), ontoggle: (e) => { opened[e.target.open ? 'add' : 'delete']('story'); } }, el('summary', {}, '이야기 다시 보기'), drawStory())];
  return [el('h2', {}, '어떤 이야기인가요'), drawStory(), el('h2', {}, '배우의 생각을 듣고 한마디씩 해 주세요'), ...s.story.people.map(({ name }) => {
    const key = keyOf(name);
    return el('article', { cls: 'actor' }, el('h3', {}, name),
      el('div', { cls: 'pick', role: 'group', 'aria-label': `${name} 역 배우` }, ...Object.keys(ACTORS).map((a) => btn(a, () => pick(name, a), '', { 'aria-pressed': a === actorOf(name) }))),
      el('p', { id: `prep-${name}` }, saying(name)),
      el('label', {}, '감독의 한마디', area(s.notes[key] || '', (v) => { s.notes = { ...s.notes, [key]: v }; }, { id: `note-${name}`, cls: 'pen', rows: 2, placeholder: '맞아요, 또는 저는 좀 다르게 봐요' })));
  })];
}

function drawNg(n, key) {
  return el('div', { cls: 'ng' }, el('p', { cls: 'pen' }, `NG. ${n.word}`),
    el('details', { open: opened.has(key), ontoggle: (e) => { opened[e.target.open ? 'add' : 'delete'](key); } },
      el('summary', {}, 'NG 난 연기 보기'), el('p', { cls: 'struck' }, n.대사), el('p', {}, n.행동)));
}

function drawRows() {
  const out = [], paused = ['cut', 'check', 'end', 'fail'].includes(s.mode);
  const covered = s.cover && ['cut', 'run', 'check', 'fail'].includes(s.mode);
  const last = s.mode === 'cut' ? s.cut : s.mode === 'check' ? s.shot.length - 1 : s.shot.length;
  s.story.lines.forEach(({ who, line, before }, i) => {
    if (covered && i > last) return;
    const d = s.shot[i], now = s.mode === 'run' && i === s.shot.length, at = s.mode === 'cut' && s.cut === i;
    if (before) out.push(el('p', { cls: 'happens' }, before));
    out.push(el('div', { cls: `row${d ? ' done' : ''}${now ? ' now' : ''}${at ? ' at' : ''}`, 'data-i': i },
      el('div', { cls: 'part' }, el('span', { cls: 'who' }, who), el('div', {},
        el('p', { cls: 'say' }, d ? d.대사 : line),
        (d || now) && el('p', { cls: 'act' }, d ? d.행동 : `${actorOf(who)} 연기 중`),
        d && s.mode === 'ok' && el('p', { cls: 'mind' }, d.속마음))),
      el('div', { cls: 'margin' }, ...(s.ngs[i] || []).map((n, j) => drawNg(n, `${i}-${j}`)),
        d && paused && !at && btn('여기부터 다시', () => cutAt(i), 'small', { 'aria-label': `${i + 1}번째 대사부터 다시 찍기` }))));
  });
  if (covered && last < total() - 1) out.push(el('div', { cls: 'cover' }, '대본 뒷장을 덮어 두었습니다'));
  return out;
}

// 씬이 끝나면 어디에 얼마를 썼는지 보여 준다. 다시 찍기에 쓴 돈이 감독의 말값이다
const drawBill = () => ['end', 'ok'].includes(s.mode) && el('section', { cls: 'bill', 'aria-label': '제작비 결산' }, el('h2', {}, '제작비 결산'),
  el('dl', {}, ...[...KINDS.map((k) => [k, s.spent[k] || 0]), ['모두', sum(s.spent)], ['예산', s.budget]].map(([k, n]) => el('div', {}, el('dt', {}, k), el('dd', {}, won(n))))));

export function drawBar() {
  const n = s.shot.length, cutLast = () => cutAt(n - 1);
  if (s.mode === 'idle') {
    const waiting = s.story.people.some((p) => !s.preps[keyOf(p.name)]);
    if (waiting && s.prepError) return barLine(s.prepError, btn('배우 다시 부르기', () => { readThrough(); heard(); }, 'dark'));
    return barLine(waiting ? '배우들이 대본을 읽고 있습니다.' : '배우들이 자리에 앉았습니다.', btn('액션!', action, 'dark big', { disabled: waiting }));
  }
  if (s.mode === 'run') return barLine(n ? '카메라가 돌고 있습니다. 아니다 싶으면 바로 끊으세요.' : '카메라가 돕니다.', btn('컷!', cutLast, 'red big', { disabled: !n }));
  if (s.mode === 'fail') return barLine(s.error, n && btn('앞 대사에 한마디 하기', cutLast), btn('배우 다시 부르기', () => roll(), 'dark'));
  if (s.mode === 'check') return barLine(s.ngs[n - 1] ? '다시 찍은 대사입니다. 어때요?' : '여기까지 찍었습니다.', btn('한마디 더 하기', cutLast), btn(n === total() ? '이대로 가기' : '이어서 찍기', resume, 'dark'));
  if (s.mode === 'end') return barLine('씬이 끝났습니다. 이 테이크로 갈까요?', btn('NG, 처음부터 한 번 더', again), btn('OK', () => up({ mode: 'ok' }), 'dark big'));
  if (s.mode === 'ok') return barLine('OK! 배우들의 속마음을 열었습니다.', btn('새 테이크 찍기', again));
  const go = btn('이 대사 다시 찍기', retake, 'red', { disabled: !s.word.trim() });
  return el('div', { cls: 'bar' },
    el('label', { cls: 'word' }, `컷! ${actorOf(s.story.lines[s.cut].who)} 배우에게 한마디`,
      area(s.word, (v) => { s.word = v; go.disabled = !v.trim(); }, { id: 'word', cls: 'pen', rows: 2, placeholder: '지금 어떤 순간인지, 이 사람이 무엇을 느끼는지' })),
    el('div', { cls: 'tools' },
      s.cut < total() - 1 && el('label', { cls: 'check' }, el('input', { id: 'cover', type: 'checkbox', checked: s.cover, onchange: (e) => { up({ cover: e.target.checked }); $('cover').focus({ preventScroll: true }); } }), '대본 뒷장 덮기'),
      el('div', { cls: 'btns' }, go, btn('그냥 두기', resume))));
}

// 지금 연기하는 대사가 아래 막대에 가리지 않게 따라간다
export function follow() {
  if (['idle', 'ok'].includes(s.mode)) return;
  const i = s.mode === 'cut' ? s.cut : s.mode === 'run' ? s.shot.length : s.shot.length - 1;
  const row = document.querySelector(`[data-i="${Math.max(i, 0)}"]`); if (!row) return;
  const box = document.scrollingElement, a = row.getBoundingClientRect(), low = innerHeight - $('bar').offsetHeight - 24;
  if (a.bottom > low) box.scrollTop += Math.min(a.bottom - low, a.top - 24);
  else if (a.top < 24) box.scrollTop += a.top - 24;
}

export function drawShoot() {
  return [el('section', { id: 'before', 'aria-label': '촬영 전' }, ...drawBefore()),
    el('section', { cls: 'paper', 'aria-label': '촬영 중인 대본' }, el('h2', {}, s.story.title), el('div', { id: 'rows' }, ...drawRows())), drawBill()].filter(Boolean);
}
