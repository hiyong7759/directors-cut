// 촬영장. 감독이 액션을 외치고, 배우의 연기를 보다가 끊고, 한마디로 다시 찍게 하는 화면이다.
// 이 화면으로 확인하려는 것: 감독의 말만으로 연기가 달라지고, 그 일이 재미있는가.
import { SCENE, STORY, LINES, ACTORS, CASTING } from './story.js';
import { perform, whyFailed } from './acting.js';

const KEY = 'directors-cut-take';
const $ = (id) => document.getElementById(id);
const fresh = () => ({
  minho: CASTING.민호[0], notes: Object.fromEntries(Object.entries(ACTORS).map(([k, a]) => [k, a.note])),
  take: 1, calls: 0, shot: [], ngs: {}, mode: 'idle', cut: null, word: '', cover: false, error: '', otherModel: false,
});
let s = fresh();
let current = null;   // 지금 연기 중인 호출. 감독이 컷 하면 버린다
let shownAt = 0;      // 마지막 대사가 화면에 나온 때
const opened = new Set(); // 감독이 펼쳐 둔 NG 연기. 화면을 다시 그려도 접히지 않게 기억한다

const actorOf = (who) => (who === '민호' ? s.minho : CASTING[who][0]);

// 새로고침하거나 창을 닫아도 찍던 테이크를 이어 찍게 한다
function save() { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 저장을 막아 둔 브라우저에서도 촬영은 된다 */ } }
function restore(kept) {
  if (!kept) { try { kept = JSON.parse(localStorage.getItem(KEY)); } catch { /* 저장된 것이 없으면 새로 시작한다 */ } }
  if (kept?.shot) s = { ...fresh(), ...kept };
  if (['run', 'fail'].includes(s.mode)) s.mode = s.shot.length ? 'check' : 'idle';
}
function up(patch) { s = { ...s, ...patch }; save(); draw(); }

// ── 촬영 ──────────────────────────────────────────

// 다음 배우를 미리 부르되, 감독이 앞 대사를 읽을 시간은 남긴다. 시간은 시안에서 쓴 값이고 측정 근거는 없다
const readingTime = (d) => (d ? Math.min(6500, 1400 + (d.대사.length + d.행동.length) * 32) : 0);

// 대사마다 그 대사를 맡은 배우를 한 번씩 부른다(사용자 결정: 대사마다 호출)
async function roll() {
  const call = current = new AbortController();
  while (s.shot.length < LINES.length) {
    const i = s.shot.length, who = LINES[i].who, actor = actorOf(who), ng = s.ngs[i]?.at(-1);
    up({ mode: 'run', cut: null, error: '', calls: s.calls + 1, cover: !!ng?.cover });
    let d;
    try {
      d = await perform({ actor, note: s.notes[actor], shot: s.shot, ng }, call.signal);
    } catch (e) {
      if (current !== call) return;
      current = null;
      return up({ mode: 'fail', error: whyFailed(e?.code) });
    }
    if (!ng) await new Promise((r) => setTimeout(r, Math.max(0, shownAt + readingTime(s.shot[i - 1]) - Date.now())));
    if (current !== call) return;
    const { otherModel, ...acted } = d;
    shownAt = Date.now();
    s = { ...s, shot: [...s.shot, acted], otherModel };
    // 다시 찍은 대사는 감독이 보고 정할 때까지 멈춘다
    if (ng || s.shot.length === LINES.length) { current = null; return up({ mode: ng ? 'check' : 'end' }); }
  }
  up({ mode: 'end' });
}
function stop() { current?.abort(); current = null; }
function clap() { const k = $('stick'); k.classList.remove('clap'); void k.offsetWidth; k.classList.add('clap'); }

function action() { clap(); roll(); }
function cutAt(i) { stop(); up({ mode: 'cut', cut: i, word: '', cover: false }); $('word')?.focus({ preventScroll: true }); }
// 끊은 대사만 다시 찍는다. 그 뒤에 찍은 것은 앞이 달라졌으므로 버린다
function retake() {
  const i = s.cut, ngs = Object.fromEntries(Object.entries(s.ngs).filter(([k]) => +k <= i));
  ngs[i] = [...(ngs[i] || []), { ...s.shot[i], word: s.word.trim(), cover: s.cover }];
  s = { ...s, ngs, shot: s.shot.slice(0, i) };
  clap(); roll();
}
function resume() { if (s.shot.length === LINES.length) up({ mode: 'end', cut: null, cover: false }); else roll(); }
// 배우와 한마디를 다시 고를 수 있게 촬영 전으로 돌아간다
function again() { opened.clear(); up({ mode: 'idle', take: s.take + 1, shot: [], ngs: {}, cut: null, cover: false }); scrollTo(0, 0); }

// ── 화면 ──────────────────────────────────────────

// 배우와 감독이 쓴 말은 늘 글자로만 넣는다
function el(tag, props = {}, ...kids) {
  const { cls, ...rest } = props, n = document.createElement(tag);
  if (cls) n.className = cls;
  for (const [k, v] of Object.entries(rest)) k.startsWith('on') || k in n ? n[k] = v : n.setAttribute(k, v);
  n.append(...kids.filter(Boolean));
  return n;
}
const btn = (text, onclick, cls = '', more = {}) => el('button', { type: 'button', cls, onclick, ...more }, text);
// 쓰는 동안에는 화면을 다시 그리지 않아 커서가 튀지 않는다
const pen = (id, value, oninput, more = {}) => el('textarea', { id, cls: 'pen', rows: 2, value, oninput: (e) => { oninput(e.target.value); save(); }, ...more });

// 감독이 무엇을 말할지 정하는 바탕. 촬영 중에도 컷 하고 다시 펼쳐 볼 수 있다
const drawStory = () => el('div', { cls: 'story' }, el('p', {}, STORY.plot),
  el('dl', {}, ...Object.entries(STORY.secrets).map(([who, t]) => el('div', {}, el('dt', {}, `${who}의 비밀`), el('dd', {}, t)))),
  el('p', {}, el('b', {}, '관객이 느껴야 하는 것 '), STORY.ending));

// 촬영 전: 배우의 생각을 듣고 한마디를 해 준다. 이 말이 테이크 내내 배우에게 간다
function drawBefore() {
  if (s.mode !== 'idle') return [el('details', { cls: 'recall', open: opened.has('story'), ontoggle: (e) => { opened[e.target.open ? 'add' : 'delete']('story'); } }, el('summary', {}, '이야기 다시 보기'), drawStory())];
  return [el('h2', {}, '어떤 이야기인가요'), drawStory(), el('h2', {}, '배우에게 한마디씩 해 주세요'), ...Object.entries(CASTING).map(([who, names]) => {
    const actor = actorOf(who);
    return el('article', { cls: 'actor' },
      el('h3', {}, `${who} `, names.length < 2 && el('span', {}, actor)),
      names.length > 1 && el('div', { cls: 'pick', role: 'group', 'aria-label': `${who} 역 배우` },
        ...names.map((n) => btn(n, () => up({ minho: n }), '', { 'aria-pressed': n === actor }))),
      el('label', {}, '감독의 한마디', pen(`note-${actor}`, s.notes[actor], (v) => { s.notes = { ...s.notes, [actor]: v }; })),
      el('details', {}, el('summary', {}, '배우가 생각하는 이 인물'), el('p', {}, ACTORS[actor].prep)));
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
  LINES.forEach(({ who, line, before }, i) => {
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
  if (covered && last < LINES.length - 1) out.push(el('div', { cls: 'cover' }, '대본 뒷장을 덮어 두었습니다'));
  return out;
}

const line = (text, ...buttons) => el('div', { cls: 'bar' }, el('p', { role: 'status' }, text), el('div', { cls: 'btns' }, ...buttons));
function drawBar() {
  const n = s.shot.length, cutLast = () => cutAt(n - 1);
  if (s.mode === 'idle') return line('배우들이 자리에 앉았습니다.', btn('액션!', action, 'dark big'));
  if (s.mode === 'run') return line(n ? '카메라가 돌고 있습니다. 아니다 싶으면 바로 끊으세요.' : '카메라가 돕니다.', btn('컷!', cutLast, 'red big', { disabled: !n }));
  if (s.mode === 'fail') return line(s.error, n && btn('앞 대사에 한마디 하기', cutLast), btn('배우 다시 부르기', () => roll(), 'dark'));
  if (s.mode === 'check') return line(s.ngs[n - 1] ? '다시 찍은 대사입니다. 어때요?' : '여기까지 찍었습니다.', btn('한마디 더 하기', cutLast), btn(n === LINES.length ? '이대로 가기' : '이어서 찍기', resume, 'dark'));
  if (s.mode === 'end') return line('씬이 끝났습니다. 이 테이크로 갈까요?', btn('NG, 처음부터 한 번 더', again), btn('OK', () => up({ mode: 'ok' }), 'dark big'));
  if (s.mode === 'ok') return line('OK! 배우들의 속마음을 열었습니다.', btn('새 테이크 찍기', again));
  const go = btn('이 대사 다시 찍기', retake, 'red', { disabled: !s.word.trim() });
  return el('div', { cls: 'bar' },
    el('label', { cls: 'word' }, `컷! ${actorOf(LINES[s.cut].who)} 배우에게 한마디`,
      pen('word', s.word, (v) => { s.word = v; go.disabled = !v.trim(); }, { placeholder: '지금 어떤 순간인지, 이 사람이 무엇을 느끼는지' })),
    el('div', { cls: 'tools' },
      s.cut < LINES.length - 1 && el('label', { cls: 'check' }, el('input', { id: 'cover', type: 'checkbox', checked: s.cover, onchange: (e) => { up({ cover: e.target.checked }); $('cover').focus({ preventScroll: true }); } }), '대본 뒷장 덮기'),
      el('div', { cls: 'btns' }, go, btn('그냥 두기', resume))));
}

// 지금 연기하는 대사가 아래 막대에 가리지 않게 따라간다
function follow() {
  if (['idle', 'ok'].includes(s.mode)) return;
  const i = s.mode === 'cut' ? s.cut : s.mode === 'run' ? s.shot.length : s.shot.length - 1;
  const row = document.querySelector(`[data-i="${Math.max(i, 0)}"]`); if (!row) return;
  const box = document.scrollingElement, a = row.getBoundingClientRect(), low = innerHeight - $('bar').offsetHeight - 24;
  if (a.bottom > low) box.scrollTop += Math.min(a.bottom - low, a.top - 24);
  else if (a.top < 24) box.scrollTop += a.top - 24;
}

function draw() {
  $('title').textContent = `씬 ${SCENE.no}. ${SCENE.title}`;
  const slate = [['씬', SCENE.no], ['테이크', s.take], ['AI 호출', `${s.calls}번`]];
  // 고른 AI가 아닌 다른 AI가 연기했으면 감독이 연기를 잘못 판단하지 않게 알린다
  if (s.otherModel) slate.push(['배우 AI', '다른 모델']);
  $('slate').replaceChildren(...slate.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, String(v)))));
  $('before').replaceChildren(...drawBefore());
  $('rows').replaceChildren(...drawRows());
  $('bar').replaceChildren(drawBar());
  follow();
}

const start = (kept) => { restore(kept?.shot ? kept : null); draw(); };
const hot = window.claude?.hot;
hot?.snapshot?.(() => s);
if (hot?.ready) hot.ready(start); else start(hot?.data);
