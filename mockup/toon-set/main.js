// 화면 전체를 잇는다. 대본 → 촬영 계획 → 한 컷 재생 → 고치기 → 영상 저장
import * as T from 'three';
import { Film } from './film.js';
import { Lens } from './lens.js';
import { makePlan, readScript, splitScenes } from './script.js';
import { SCRIPTS } from './scripts.js';
import { PLACES } from './place.js';
import { TONE } from './acting.js';
import { SHOTS, MOVES, LENSES, CUTS, solve } from './shots.js';
import { SEASONS, WALLS, FLOORS, GROUNDS, BACKDROPS, VIEWS, flipSet, floorplan } from './set.js';
import { PROPS } from './props.js';
import { START, left } from './budget.js';
import { ROSTER } from './bodies.js';
import { Sound } from './sound.js';
import * as ai from './ai.js';

const $ = (id) => document.getElementById(id), el = (tag, props = {}, ...kids) => { const { data, ...rest } = props, n = Object.assign(document.createElement(tag), rest); for (const [k, v] of Object.entries(data || {})) n.setAttribute(k, v); n.append(...kids.filter((k) => k !== null)); return n; };
const TIMES = { dawn: '새벽', day: '낮', evening: '저녁', night: '밤' }, SKY = { clear: '맑음', cloudy: '흐림', rain: '비', snow: '눈', fog: '안개' };
const world = new T.Scene(), film = new Film(world), lens = new Lens($('view')), S = { text: SCRIPTS[0].text, plan: null, cast: {}, tab: 'script', playing: false, busy: false, sound: true, canAsk: false, idea: '', long: '1', made: null, scenes: [], n: 0, picked: null, titled: true, name: '' };
let sound = null, last = 0, warned = 0, rec = null; const say = (t = '', warn = false) => { $('note').textContent = t; $('note').className = warn ? 'warn' : ''; }, wait = (t) => { $('wait').hidden = !t; if (t) $('wait').textContent = t; };
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// ── 찍기 ──
/** 배역마다 성별이 맞는 배우를 겹치지 않게 고른다 */
function casting(plan) { const used = new Set(Object.entries(S.cast).filter(([k]) => !plan.people.includes(k)).map(([, v]) => v)), out = { ...S.cast }; plan.people.forEach((n) => { const kept = S.cast[n] && ROSTER.find((r) => r.id === S.cast[n]); let sex = plan.sexes[n]; if (!sex) sex = GUESS.find(([, r]) => r.test(n))?.[0]; const age = +plan.ages[n] || AGE.find(([, r]) => r.test(n))?.[0] || (plan.people.some((x) => /선생/.test(x)) ? 17 : 27), list = ROSTER, suits = (r) => r.roles.some((x) => x.length > 1 && (n.includes(x) || x.includes(n))), score = (r) => (UNIFORM[r.id] && !suits(r) && !(age < 20 && r.age < 20) ? -45 : 0) + (r.sex === sex ? 100 : 0) - Math.abs(r.age - age) + (suits(r) ? 140 : 0) + (r.id.length < 6 && r.roles[0] === '주연' && age > 17 && age < 36 ? 12 : 0), fit = list.filter((r) => !used.has(r.id)).sort((a, b) => score(b) - score(a)); const pick = kept || fit[0] || list.find((r) => r.sex === sex) || list[0]; used.add(pick.id); out[n] = pick.id; }); return out; }
// 제복은 그 일을 하는 사람으로 나올 때만 입힌다
const UNIFORM = { police: 1, nurse: 1, doctor: 1, barista: 1, courier: 1, schoolgirl: 1, schoolboy: 1 }, AGE = [[75, /할머니|할아버지|노인/], [52, /엄마|아빠|어머니|아버지|사장|회장|부장|교수|아줌마|아저씨/], [40, /팀장|선생|의사|형사|과장/], [17, /학생|동생|손자|손녀/], [8, /아이|꼬마|아들|딸/]], GUESS = [['여', /(은|희|아|서|연|영|경|숙|미|윤|나|정|주|진|린|하|엄마|누나|언니|할머니|아내|여자|이모|손녀|소녀)$/], ['남', /(호|현|훈|수|준|우|석|철|식|민|성|혁|오|재|빈|찬|규|환|태|손자|소년|아빠|형|오빠|할아버지|남편|남자|삼촌)$/]];
async function shoot(plan, { from = 0, keep = false, chain = false } = {}) {
  if (chain) S.playing = false; else pause(); S.busy = true; S.plan = plan; if (!keep) S.cast = {}; S.cast = casting(plan); wait('세트를 짓는 중'); $('title').textContent = S.name || placeName(plan); reel();
  try { await film.load(plan, S.cast, wait); wait(''); S.busy = false; if (from) film.seek(Math.min(from, film.length - 1)); lane(); panel(); draw(true); return true; } catch (e) { S.busy = false; console.error(e); wait('배우를 부르지 못했습니다. 새로고침해 주세요.'); }
}
const placeName = (p) => p.custom?.name || PLACES[p.place]?.name || '';
// ── 장면 ──
function reel() { $('scenes').hidden = S.scenes.length < 2; $('scenes').replaceChildren(...S.scenes.map((p, i) => el('button', { textContent: `${i + 1} ${placeName(p)}`, onclick: () => !S.busy && open(i), data: { 'aria-pressed': i === S.n } }))); }
async function open(i, chain = false) { S.n = i; S.picked = null; return shoot(S.scenes[i], { keep: true, chain }); }
/** 장소와 배우는 두고 시간표만 다시 짠다 */
function redo() { const t = film.t; pause(); film.compile(); film.seek(t); lane(); panel(); draw(true); }
async function byScript(useAI) {
  const parts = splitScenes(S.text).map((text) => ({ text, read: readScript(text) })).filter((x) => x.read.beats.length); if (!parts.length) return say('대사를 "이름: 할 말" 모양으로 한 줄 이상 써 주세요.', true); say(''); let failed = null;
  if (useAI) { pause(); S.busy = true; panel(); wait(parts.length > 1 ? `조감독이 장면 ${parts.length}개의 촬영을 준비하는 중` : '조감독이 대본을 읽고 촬영을 준비하는 중'); await Promise.all(parts.map(async (x) => { try { x.extra = await ai.prepare(x.text, x.read.beats); } catch (e) { failed = e; } })); S.busy = false; }
  S.scenes = parts.map((x) => makePlan(x.text, x.extra)); S.name = parts[0].read.title || S.scenes[0].title; S.n = 0; S.picked = null; if (failed) say(`${ai.whyFailed(failed, '조감독')} 우선 대본의 낱말만 보고 찍었습니다.`, true); else if (parts.some((x) => x.read.people.length > 4)) say('한 장면에는 네 사람까지 나옵니다. 앞의 네 사람만 찍었습니다.', true);
  if (await shoot(S.scenes[0])) play(0);
}

// ── 재생 ──
async function play(from = null) {
  if (from === null) { from = film.t; if (film.t >= film.length - 0.1) { if (S.n && S.n === S.scenes.length - 1) await open(0); from = 0; } }
  if (S.busy || !S.plan) return; if (from !== film.t || from === 0) film.seek(from); S.playing = true; last = performance.now(); $('play').textContent = '멈춤';
  if (S.sound || rec) { sound ||= new Sound(); sound.start(film.def.sound, { weather: S.plan.weather, inside: !!film.def.in, tones: S.plan.beats.map((b) => b.tone), length: film.length - from }); }
}
/** 다음 장면으로 이어 간다. 영상을 만드는 중이면 세트를 짓는 동안 녹화를 멈춘다 */
async function next() { sound?.stop(); rec?.hold(true); if (!(await open(S.n + 1, true))) return pause(); draw(); rec?.hold(false); play(0);
}
function pause() { S.playing = false; $('play').textContent = '재생'; sound?.stop(); if (rec) rec.cancel(); }
film.onSound = (kind, n) => { if (S.playing && (S.sound || rec)) sound?.effect(kind, n); };
let big = [0, 0]; const fit = () => { const r = $('screen').getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2), w = Math.round(Math.min(1920, r.width * k) / 2) * 2; big = [w, Math.round(w / 1.85 / 2) * 2]; slow = 1; draw(true); };
let slow = 1, spent = 0, count = 0;
const titleShown = () => (S.titled && S.name && !S.n && (S.playing || rec) ? Math.max(0, Math.min(1, (film.t - 0.5) / 0.5, (2.5 - film.t) / 0.5)) : 0);
function draw(shadows = true) {
  if (!film.stage || S.busy) return; const [w, h] = rec ? [1280, 692] : big.map((v) => Math.round((v * slow) / 2) * 2); if (!w) return; const c = film.camera(); const at = film.cutAt(), hold = S.playing && at === S.cut + 1 && at > 0 && film.cuts[at].fx === 'mix'; lens.draw(world, c, { fade: S.playing || rec ? film.fade : 1, t: film.t, w, h, shadows, hold, mix: S.playing ? film.mix : 0 }); $('card').style.opacity = titleShown(); if ($('card').textContent !== S.name) $('card').textContent = S.name; const text = film.caption; if ($('sub').textContent !== text) $('sub').textContent = text;
  $('clock').textContent = `${clock(film.t)} / ${clock(film.length)}`; $('head').style.left = `${(film.t / film.length) * 100}%`; const i = film.cutAt(); if (i !== S.cut) { S.cut = i; for (const [n, b] of [...$('cuts').children].entries()) b.classList.toggle('now', n === i); if (S.tab === 'camera' && !S.playing) panel(); } const li = film.times.findIndex((x) => film.t >= x.start && film.t < x.end + 0.3); if (li !== S.at) { S.at = li; for (const [n, b] of [...$('lines').children].entries()) b.classList.toggle('now', n === li); }
}
function tick(now) {
  requestAnimationFrame(tick); if (!S.playing) return; const dt = Math.min(rec ? 1 : 0.1, (now - last) / 1000); last = now; const going = film.step(dt); draw(count % 2 === 0 || !!rec); rec?.frame();
  // 느린 기기에서는 그리는 크기를 줄여 끊기지 않게 한다
  spent += dt; count++; if (count === 40) { const each = spent / count; if (!rec) { if (each > 0.034 && slow > 0.5) slow *= 0.82; } count = spent = 0; } if (!going) { if (S.scenes[S.n + 1]) { S.playing = false; next(); } else rec ? rec.done() : (pause(), draw()); }
}

// ── 컷 순서 띠 ──
function lane() {
  S.cut = S.at = -2; const pc = (t) => `${(t / film.length) * 100}%`; $('cuts').replaceChildren(...film.cuts.map((c, i) => { const b = el('button', { textContent: `${i + 1} ${['place', 'wide', 'two', 'thing'].includes(c.type) ? { place: '장소', wide: '모두', two: '둘이', thing: '물건' }[c.type] : c.who}`, title: `${SHOTS[c.type].name}, ${c.who || ''}`, onclick: (e) => { pause(); const box = $('cuts').getBoundingClientRect(); film.seek(e.detail ? Math.max(c.at + 0.02, ((e.clientX - box.left) / box.width) * film.length) : Math.min(c.at + 0.45, film.length)); if (S.tab !== 'camera') { S.tab = 'camera'; } S.cut = -2; draw(); panel(); } }); b.style.left = pc(c.at); b.style.width = pc((film.cuts[i + 1]?.at ?? film.length) - c.at); return b; }), ...film.cuts.slice(1).map((c, n) => { const h = el('i', { className: 'edge', tabIndex: 0, title: '끌어서 화면이 바뀌는 때를 옮깁니다', data: { role: 'slider', 'aria-label': `${n + 2}번째 화면이 시작되는 때`, 'aria-valuenow': c.at.toFixed(1), 'aria-valuemin': 0, 'aria-valuemax': film.length.toFixed(1) } }); h.style.left = pc(c.at); const lim = (t) => Math.min((film.cuts[n + 2]?.at ?? film.length) - 0.4, Math.max(film.cuts[n].at + 0.4, t)), done = () => { film.freeze(); film.view = null; S.cut = -2; lane(); draw(); }; h.onpointerdown = (e) => { if (S.busy) return; pause(); e.stopPropagation(); h.setPointerCapture(e.pointerId); const box = $('cuts').getBoundingClientRect(); h.onpointermove = (m) => { c.at = lim(((m.clientX - box.left) / box.width) * film.length); h.style.left = pc(c.at); $('cuts').children[n].style.width = pc(c.at - film.cuts[n].at); const me = $('cuts').children[n + 1]; me.style.left = pc(c.at); me.style.width = pc((film.cuts[n + 2]?.at ?? film.length) - c.at); }; h.onpointerup = h.onpointercancel = () => { h.onpointermove = h.onpointerup = h.onpointercancel = null; done(); }; }; h.onkeydown = (e) => { const d = { ArrowLeft: -0.1, ArrowRight: 0.1 }[e.key]; if (d) { e.preventDefault(); pause(); c.at = lim(c.at + d); done(); $('cuts').querySelectorAll('.edge')[n]?.focus(); } }; return h; }));
  $('lines').replaceChildren(...film.times.map((t, i) => { const s = el('span', { textContent: `${S.plan.beats[i].who}: ${S.plan.beats[i].line}`, onclick: () => { const on = S.playing; pause(); film.seek(Math.max(0, t.at - 0.3)); on ? play(film.t) : draw(); } }); s.style.left = pc(t.at); s.style.width = `calc(${pc(t.end - t.at)} - 2px)`; return s; }));
}

// ── 오른쪽 판 ──
const pick = (map, now, on, label) => el('div', { className: 'row', data: { role: 'group', 'aria-label': label } }, ...Object.entries(map).map(([k, v]) => el('button', { textContent: v, onclick: () => on(k), data: { 'aria-pressed': k === now } })));
const choose = (list, now, on, label) => { const s = el('select', { onchange: (e) => on(e.target.value), data: { 'aria-label': label } }, ...list.map(([k, v]) => el('option', { value: k, textContent: v }))); s.value = now; return s; };
const PANELS = {
  script() {
    const area = el('textarea', { id: 'text', value: S.text, spellcheck: false, oninput: (e) => { S.text = e.target.value; }, data: { 'aria-label': '대본' } }), sample = choose([['', '보기 대본 고르기'], ...SCRIPTS.map((s, i) => [i, s.title])], '', (i) => { if (i === '') return; S.text = SCRIPTS[i].text; S.made = null; byScript(false); }, '보기 대본');
    return [sample, ...(S.canAsk ? [el('textarea', { rows: 2, value: S.idea, placeholder: '찍고 싶은 장면을 한두 문장으로 적으면 작가가 대본을 씁니다', oninput: (e) => { S.idea = e.target.value; }, data: { 'aria-label': '장면 아이디어' } }), el('button', { textContent: '작가에게 대본 맡기기', disabled: S.busy, onclick: write }), pick({ 1: '한 장면', 3: '세 장면' }, S.long, (k) => { S.long = k; panel(); }, '길이')] : []), area, el('p', { className: 'quiet', textContent: '장소: 로 시작하는 줄에 시간과 장소를, 괄호 안에 동작을, 이름: 뒤에 대사를 적습니다. 장소: 를 한 번 더 적으면 다음 장면이 됩니다.' }), el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: S.titled, onchange: (e) => { S.titled = e.target.checked; } }), '첫 화면에 제목 띄우기'), el('button', { className: 'go', textContent: '이 대본으로 찍기', disabled: S.busy, onclick: () => byScript(S.canAsk) })];
  },
  place() {
    const p = S.plan, light = (k, v) => { Object.assign(p, { [k]: v }); film.relight(); const again = k === 'weather'; again ? rebuild() : (panel(), draw()); }, mood = (k, min, max, label) => [el('label', { textContent: label, htmlFor: k }), el('input', { id: k, type: 'range', min, max, step: 0.05, value: p.mood[k] ?? (k === 'bright' ? 1 : 0), oninput: (e) => { p.mood = { ...p.mood, [k]: +e.target.value }; film.relight(); draw(); } })];
    const places = Object.entries(PLACES).map(([k, v]) => [k, v.name]); if (S.made || p.custom) { S.made = p.custom || S.made; places.unshift(['custom', `${S.made.name} (새로 지은 곳)`]); }
    return [el('h2', { textContent: '장소' }), choose(places, p.custom ? 'custom' : p.place, (k) => { p.custom = k === 'custom' ? S.made : null; p.place = k === 'custom' ? null : k; p.set = {}; p.cuts = null; S.picked = null; rebuild(); }, '장소'), el('h2', { textContent: '시간' }), pick(TIMES, p.time, (k) => light('time', k), '시간'), el('h2', { textContent: '날씨' }), pick(SKY, p.weather, (k) => light('weather', k), '날씨'), el('h2', { textContent: '불' }), pick({ on: '켜기', off: '끄기' }, p.lamps ? 'on' : 'off', (k) => light('lamps', k === 'on'), '불'), el('h2', { textContent: '분위기' }), el('div', { className: 'set' }, ...mood('bright', 0.5, 1.4, '밝기'), ...mood('warm', -1, 1, '따뜻함')), el('h2', { textContent: '지나가는 사람' }), pick({ 0: '없음', 1: '한 명', 3: '여러 명' }, String(p.crowd ?? 3), (k) => { p.crowd = +k; rebuild(); }, '지나가는 사람'), ...dressing()];
  },
  camera() {
    const i = film.cutAt(), c = film.cuts[i], P = S.plan.people, stay = (f) => { const at = $('panel').scrollTop; f(); $('panel').scrollTop = at; }, save = () => stay(() => { film.freeze(); film.view = null; S.cut = -2; lane(); draw(); panel(); }), edit = (e) => { Object.assign(c, e); save(); }, seek = (t) => { film.freeze(); film.seek(t); save(); };
    const split = () => { const t = film.t, end = film.cuts[i + 1]?.at ?? film.length; if (t - c.at < 0.4 || end - t < 0.4) return say('화면이 바뀌는 때와 너무 가깝습니다. 띠에서 조금 떨어진 곳으로 옮긴 뒤 잘라 주세요.', true); const other = P.find((p) => p !== c.who); film.cuts.splice(i + 1, 0, { ...c, at: t, adj: null, end: null, fx: 'cut', ...(other ? { who: other, to: c.who } : { type: c.type === 'close' ? 'medium' : 'close' }) }); say(''); save(); }, drop = () => { film.cuts.splice(i, 1); if (!i) film.cuts[0].at = 0; save(); };
    const slide = (id, label, min, max, step, value, put) => [el('label', { textContent: label, htmlFor: id }), el('input', { id, type: 'range', min, max, step, value, oninput: (e) => { put(+e.target.value); film.freeze(); film.view = null; draw(false); } })];
    preview(c); return [el('h2', { textContent: `${i + 1}번째 화면` }), el('p', { className: 'quiet', textContent: '멈춘 동안 큰 화면을 끌면 카메라가 돌고, 휠을 굴리면 다가갑니다. 아래 띠에서 경계를 끌면 바뀌는 때가 옮겨집니다.' }), el('div', { className: 'row' }, el('button', { textContent: '여기서 자르기', onclick: split }), film.cuts.length > 1 ? el('button', { textContent: '이 화면 빼기', onclick: drop }) : null, S.plan.cuts ? el('button', { textContent: '추천대로 되돌리기', onclick: () => stay(() => { S.plan.cuts = null; redo(); }) }) : null),
      P.length > 1 ? pick(Object.fromEntries(P.map((p) => [p, p])), c.who, (who) => edit({ who, to: P.find((p) => p !== who), adj: null, end: null }), '누구를 찍을지') : null,
      el('h2', { textContent: '화면' }), el('div', { className: 'shots' }, ...Object.entries(SHOTS).filter(([k]) => k !== 'thing' || c.prop || Object.keys(film.stage.things).length).map(([k, s]) => el('button', { title: s.why, onclick: () => edit({ type: k, adj: null, end: null, ...(k === 'thing' && !c.prop ? { prop: firstThing() } : {}) }), data: { 'aria-pressed': k === c.type } }, el('canvas', { width: 240, height: 130, data: { 'data-shot': k, 'aria-hidden': 'true' } }), s.name))), c.type === 'thing' ? choose(Object.entries(film.stage.things).map(([k, v]) => [k, v[0].name]), c.prop, (prop) => edit({ prop, adj: null }), '어떤 물건') : null,
      el('h2', { textContent: '움직임' }), pick(MOVES, c.end ? '' : c.move, (move) => edit({ move, end: null }), '카메라 움직임'), el('button', { textContent: c.end ? '두 자리 사이 움직임 없애기' : '두 자리 사이를 움직이기', onclick: () => { if (c.end) return edit({ end: null }); c.end = { turn: 0, tilt: 0, zoom: 1, ...c.adj }; const end = film.cuts[i + 1]?.at ?? film.length; say('지금은 움직임의 끝입니다. 큰 화면을 끌어 카메라가 멈출 자리를 정하세요. 화면의 앞쪽 절반에서 끌면 시작 자리가 바뀝니다.'); seek(Math.max(c.at, end - 0.12)); } }),
      el('h2', { textContent: '렌즈' }), pick(LENSES, c.lens || 'normal', (lens) => edit({ lens }), '렌즈'), el('div', { className: 'set' }, ...slide('soft', '배경 흐림', 0, 2, 0.1, c.blur ?? film.view?.v.blur ?? 1, (v) => { c.blur = v; }), ...slide('roll', '기울이기', -12, 12, 1, c.roll || 0, (v) => { c.roll = v; })),
      i ? el('h2', { textContent: '앞 화면에서 넘어오기' }) : null, i ? pick(CUTS, c.fx || 'cut', (fx) => edit({ fx }), '넘어오기') : null,
      el('h2', { textContent: '카메라 자리' }), el('p', { className: 'quiet', textContent: '위에서 본 세트입니다. 붉은 점을 끌면 카메라가 그 자리에 섭니다.' }), floorplan(film, { cam: film.shown?.cam || film.camera(), moveCam: true, on: { pick() {}, move: (_, key, at, going) => { c.adj = { ...c.adj, turn: 0, tilt: 0, pos: [at[0], film.shown.cam.pos.y, at[1]] }; film.view = null; going ? draw(false) : save(); } } }), c.adj || c.end ? el('button', { textContent: '카메라 처음 자리로', onclick: () => edit({ adj: null, end: null }) }) : null].filter(Boolean);
  },
  cast() {
    const p = S.plan, list = ROSTER.map((r) => [r.id, `${r.name} (${r.sex}, ${r.age}살)`]);
    return [el('h2', { textContent: '배우' }), ...p.people.map((n) => el('div', { className: 'role' }, el('b', { textContent: n }), choose(list, S.cast[n], (id) => { S.cast[n] = id; rebuild(); }, `${n} 역 배우`))), el('h2', { textContent: '대사마다 연기' }), S.canAsk ? el('button', { textContent: '배우에게 연기 맡기기', disabled: S.busy, onclick: perform }) : null, ...p.beats.map((b, i) => el('div', { className: 'line' }, el('p', {}, el('b', { textContent: `${b.who} ` }), b.line), choose([...(b.cue ? [['own', '배우가 정한 대로']] : []), ...Object.entries(TONE).map(([k, t]) => [k, t.name])], b.cue && !b.plain ? 'own' : b.tone, (k) => { if (k === 'own') b.plain = false; else { b.tone = k; b.plain = true; } if (b.plain && b.cue) { b.kept = b.cue; b.cue = null; } else if (!b.plain && b.kept) b.cue = b.kept; const t = film.times[i].at; redo(); film.seek(Math.max(0, t - 0.4)); play(film.t); }, `${b.who}의 말투`), b.think ? el('p', { className: 'think', textContent: b.think }) : null))].filter(Boolean);
  },
};
function panel() { for (const b of $('tabs').children) b.setAttribute('aria-selected', b.dataset.tab === S.tab); $('panel').replaceChildren(...(S.plan || S.tab === 'script' ? PANELS[S.tab]() : [])); }
/** 세트 꾸미기. 벽과 바닥, 계절, 좌우, 물건과 배우 자리 */
function dressing() {
  const p = S.plan, set = (p.set ||= {}), inside = !!film.def?.in, again = (e) => { p.set = { ...p.set, ...e }; rebuild(); }, it = film.stage?.items.find((x) => x.key && x.key === S.picked), who = 'ABCD'.includes(S.picked || '-') ? S.picked : null, add = Object.entries(PROPS).filter(([, v]) => v.words.length && (inside ? !v.out : !v.wall)).map(([k, v]) => [k, v.name]).sort((a, b) => a[1].localeCompare(b[1], 'ko'));
  const move = (key, at) => ('ABCD'.includes(key) ? again({ marks: { ...set.marks, [key]: at } }) : again({ moved: { ...set.moved, [key]: at } })), spin = (at, q) => [at[0], at[1], +(at[2] + q).toFixed(2)], mark = who && film.stage.marks[who];
  return [el('h2', { textContent: '계절' }), pick(SEASONS, p.season || 'auto', (k) => { p.season = k; rebuild(); }, '계절'), ...(inside ? [el('h2', { textContent: '벽' }), el('div', { className: 'row paint', data: { role: 'group', 'aria-label': '벽 색' } }, ...Object.entries(WALLS).map(([c, n]) => { const b = el('button', { title: n, onclick: () => again({ wall: set.wall === c ? null : c }), data: { 'aria-label': n, 'aria-pressed': set.wall === c } }); b.style.background = c; return b; })), el('h2', { textContent: '바닥' }), pick(FLOORS, film.def?.floor || 'wood', (floor) => again({ floor }), '바닥'), ...(film.def?.window?.length ? [el('h2', { textContent: '창밖' }), pick(VIEWS, film.def.window[0].view || 'city', (view) => again({ view }), '창밖')] : [])] : [el('h2', { textContent: '바닥' }), pick(GROUNDS, film.def?.ground, (ground) => again({ ground }), '바닥'), el('h2', { textContent: '먼 풍경' }), pick(BACKDROPS, film.def?.backdrop, (backdrop) => again({ backdrop }), '먼 풍경')]),
    el('h2', { textContent: '물건과 배우 자리' }), el('p', { className: 'quiet', textContent: '위에서 본 세트입니다. 끌어서 옮기고, 눌러서 고른 뒤 돌리거나 뺍니다.' }), film.stage && floorplan(film, { cam: film.shown?.cam, picked: S.picked, on: { move: (_, key, at) => { S.picked = key; move(key, at); }, pick: (_, key) => { S.picked = S.picked === key ? null : key; const y = $('panel').scrollTop; panel(); $('panel').scrollTop = y; } } }),
    it ? el('div', { className: 'row' }, el('b', { textContent: it.name }), ...(it.wall ? [] : [el('button', { textContent: '왼쪽으로 돌리기', onclick: () => move(it.key, spin([it.x, it.z, it.ry], 0.262)) }), el('button', { textContent: '오른쪽으로 돌리기', onclick: () => move(it.key, spin([it.x, it.z, it.ry], -0.262)) })]), el('button', { textContent: '빼기', onclick: () => { S.picked = null; again({ gone: [...(set.gone || []), it.key] }); } })) : null, mark ? el('div', { className: 'row' }, el('b', { textContent: p.people['ABCD'.indexOf(who)] }), el('button', { textContent: '왼쪽으로 돌리기', onclick: () => move(who, spin(mark, 0.262)) }), el('button', { textContent: '오른쪽으로 돌리기', onclick: () => move(who, spin(mark, -0.262)) })) : null,
    choose([['', '물건 더하기'], ...add], '', (id) => { if (!id) return; const v = PROPS[id]; if (v.on && film.def.top) { p.props = [...new Set([...p.props, id])]; return rebuild(); } const n = (set.added || []).length, at = v.wall ? [1.2 - n * 0.7, 0, 0] : [[-1.7, 0.7, 0.5], [1.8, 0.7, -0.5], [-2.2, -0.8, 0.4], [2.2, -0.8, -0.4]][n % 4]; S.picked = `a${n}`; again({ added: [...(set.added || []), [id, ...at]] }); }, '물건 더하기'), el('div', { className: 'row' }, el('button', { textContent: '좌우 바꾸기', onclick: () => { p.set = flipSet(set); p.cuts = null; rebuild(); } }), el('button', { textContent: '처음 세트로', onclick: () => { p.set = {}; S.picked = null; rebuild(); } }))].filter(Boolean);
}
/** 화면 고르기 단추에 지금 순간을 그 화면으로 찍은 작은 그림을 넣는다 */
let previews = 0; async function preview(c) { const mine = ++previews; await new Promise((r) => setTimeout(r, 60)); for (const cv of document.querySelectorAll('.shots canvas')) { if (mine !== previews || S.playing || S.busy || !cv.isConnected) return; const v = solve({ ...c, type: cv.dataset.shot, adj: null, end: null, ...(cv.dataset.shot === 'thing' && !c.prop ? { prop: firstThing() } : {}) }, film); lens.draw(world, v, { t: film.t, w: 240, h: 130, shadows: false }); cv.getContext('2d').drawImage(lens.gl.domElement, 0, 0); draw(false); await new Promise((r) => setTimeout(r)); } }
const firstThing = () => S.plan.props.find((p) => film.stage.things[p]) || Object.keys(film.stage.things)[0];
const rebuild = () => shoot(S.plan, { from: film.t, keep: true });

async function write() {
  if (!S.idea.trim()) return say('찍고 싶은 장면을 먼저 적어 주세요.', true); S.busy = true; panel(); say('작가가 대본을 쓰는 중입니다.');
  try { S.text = await ai.writeScript(S.idea, +S.long); say('작가가 대본을 썼습니다. 고칠 곳을 고친 뒤 찍어 보세요.'); } catch (e) { say(ai.whyFailed(e, '작가'), true); } S.busy = false; panel();
}
async function perform() {
  const p = S.plan, todo = p.beats.map((_, i) => i); let done = 0, failed = null; S.busy = true; panel(); say(`배우가 대사마다 연기를 정하는 중입니다. 0/${todo.length}`);
  await Promise.all([0, 1, 2].map(async () => { while (todo.length && !failed) { const i = todo.shift(); try { const r = await ai.act(p, i); Object.assign(p.beats[i], { cue: { say: r.say, after: r.after }, think: r.think, plain: false }); say(`배우가 대사마다 연기를 정하는 중입니다. ${++done}/${p.beats.length}`); } catch (e) { if (e?.code === 'invalid_json') continue; failed = e; } } }));
  S.busy = false; failed ? say(ai.whyFailed(failed, '배우'), true) : say('배우가 정한 연기로 바꿨습니다.'); if (done) { redo(); play(0); } else panel();
}

// ── 영상 저장 ──
async function save() {
  if (rec || S.busy || !S.plan) return; const type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => window.MediaRecorder?.isTypeSupported(t)); if (!type) return say('이 브라우저에서는 영상을 만들 수 없습니다. 크롬이나 사파리에서 열어 주세요.', true);
  pause(); sound ||= new Sound(); const c = el('canvas', { width: 1280, height: 720 }), g = c.getContext('2d'), stream = c.captureStream(30); for (const t of sound.tap.stream.getAudioTracks()) stream.addTrack(t); const m = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 9e6 }), parts = []; m.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const end = (keep) => new Promise((ok) => { m.onstop = () => ok(keep ? new Blob(parts, { type: type.split(';')[0] }) : null); m.state === 'inactive' ? ok(null) : m.stop(); }), finish = () => { rec = null; $('save').textContent = '영상으로 저장'; };
  rec = { hold(on) { if (m.state !== 'inactive') on ? m.pause() : (this.frame(), m.resume()); }, frame() { g.fillStyle = '#000'; g.fillRect(0, 0, 1280, 720); g.drawImage(lens.gl.domElement, 0, 14, 1280, 692); const shown = titleShown(); if (shown) { g.save(); g.globalAlpha = shown; g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 18; g.textAlign = 'center'; g.font = "700 68px 'IBM Plex Sans KR', sans-serif"; g.fillText(S.name, 640, 380, 1150); g.restore(); } const t = film.caption; if (t) { g.font = "500 34px 'IBM Plex Sans KR', sans-serif"; g.textAlign = 'center'; g.shadowColor = '#000'; g.shadowBlur = 10; g.fillStyle = '#fff'; const words = t.split(' '), rows = ['']; for (const w of words) { const next = `${rows.at(-1)} ${w}`.trim(); g.measureText(next).width > 1060 ? rows.push(w) : (rows[rows.length - 1] = next); } rows.forEach((r, i) => { g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 5; g.strokeText(r, 640, 664 - (rows.length - 1 - i) * 44); g.fillText(r, 640, 664 - (rows.length - 1 - i) * 44); }); g.shadowBlur = 0; } },
    async done() { const r = rec; r.over = true; S.playing = false; sound.stop(); const blob = await end(true); finish(); $('play').textContent = '재생'; draw(); const name = `${(S.name || '한 컷').replace(/[\\/:*?"<>|]/g, '')}.${type.startsWith('video/mp4') ? 'mp4' : 'webm'}`; S.file = { name, blob }; const d = await S.down; if (d) { try { await d.save({ filename: name, data: blob }); say('영상을 저장했습니다.'); } catch (e) { say(e?.code === 'declined' || e?.code === 'cancelled' ? '저장을 그만두었습니다.' : '영상을 저장하지 못했습니다. 다시 눌러 주세요.', true); } } else { const a = el('a', { href: URL.createObjectURL(blob), download: name }); a.click(); say('영상을 저장했습니다.'); } },
    cancel() { if (this.over) return; end(false); finish(); say('영상 만들기를 멈췄습니다.'); } };
  if (S.n) { const r = rec; rec = null; await open(0); rec = r; } say('처음부터 끝까지 재생하면서 영상을 만듭니다. 끝날 때까지 이 화면을 열어 두세요.'); $('save').textContent = '만드는 중'; film.seek(0); draw(); rec.frame(); m.start(1000); play(0);
}

// ── 손으로 카메라 돌리기 ──
const free = () => !S.playing && !S.busy && S.plan;
/** 두 자리 사이를 움직이는 화면이면 뒤쪽 절반에서는 끝 자리를 고친다 */
const grip = () => { const i = film.cutAt(), c = film.cuts[i], end = film.cuts[i + 1]?.at ?? film.length; return [c, c.end && film.t > (c.at + end) / 2 ? 'end' : 'adj']; };
$('view').addEventListener('pointerdown', (e) => { if (!free()) return; const from = [e.clientX, e.clientY], [c, k] = grip(), was = { turn: 0, tilt: 0, zoom: 1, ...c[k] }; let moved = false; $('view').setPointerCapture(e.pointerId); const move = (m) => { moved = true; c[k] = { ...was, turn: was.turn - (m.clientX - from[0]) * 0.005, tilt: was.tilt - (m.clientY - from[1]) * 0.004 }; draw(false); }, up = () => { $('view').removeEventListener('pointermove', move); if (moved) { film.freeze(); S.tab === 'camera' && panel(); } }; $('view').addEventListener('pointermove', move); $('view').addEventListener('pointerup', up, { once: true }); $('view').addEventListener('pointercancel', up, { once: true }); });
$('view').addEventListener('wheel', (e) => { if (!free()) return; e.preventDefault(); const [c, k] = grip(); c[k] = { turn: 0, tilt: 0, ...c[k], zoom: T.MathUtils.clamp((c[k]?.zoom || 1) * Math.exp(e.deltaY * 0.001), 0.35, 2.4) }; film.freeze(); draw(false); }, { passive: false });
$('view').className = 'free'; $('play').onclick = () => (S.playing ? (pause(), draw(), panel()) : play()); $('save').onclick = save; $('sound').onclick = () => { S.sound = !S.sound; $('sound').setAttribute('aria-pressed', S.sound); if (!S.sound) sound?.stop(); else if (S.playing) play(film.t); };
$('tabs').onclick = (e) => { const t = e.target.dataset.tab; if (t && !(S.busy && t !== 'script')) { S.tab = t; panel(); } }; addEventListener('keydown', (e) => { if (e.code === 'Space' && !/TEXTAREA|SELECT|BUTTON|INPUT/.test(e.target.tagName)) { e.preventDefault(); $('play').click(); } }); addEventListener('resize', fit);
document.addEventListener('visibilitychange', () => { if (document.hidden && S.playing) pause(); });
S.down = window.claude?.use ? window.claude.use('downloads').catch(() => null) : Promise.resolve(null); ai.hasAI().then((ok) => { S.canAsk = ok; if (S.tab === 'script') panel(); }); panel(); fit(); requestAnimationFrame(tick); S.scenes = [makePlan(S.text)]; S.name = S.scenes[0].title; const money = () => { const all = Object.values(ai.spent).reduce((a, b) => a + b, 0), m = left(START, ai.spent); $('money').textContent = all ? (m.over ? `예산 ${m.text}` : `남은 예산 ${m.text}`) : ''; $('money').className = m.over ? 'over' : ''; }; ai.onSpend(money); shoot(S.scenes[0]).then(() => { film.seek(4.5); draw(); });
if (/^(localhost|127\.)/.test(location.hostname)) Object.assign(window, { film, S, lens, world, play, pause, draw });
