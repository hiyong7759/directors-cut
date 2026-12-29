// 화면 전체를 잇는다. 대본 → 촬영 계획 → 한 컷 재생 → 고치기 → 영상 저장
import * as T from 'three';
import { Film } from './film.js';
import { Lens } from './lens.js';
import { makePlan, readScript } from './script.js';
import { SCRIPTS } from './scripts.js';
import { PLACES } from './place.js';
import { TONE } from './acting.js';
import { SHOTS, MOVES } from './shots.js';
import { ROSTER } from './bodies.js';
import { Sound } from './sound.js';
import * as ai from './ai.js';

const $ = (id) => document.getElementById(id), el = (tag, props = {}, ...kids) => { const { data, ...rest } = props, n = Object.assign(document.createElement(tag), rest); for (const [k, v] of Object.entries(data || {})) n.setAttribute(k, v); n.append(...kids.filter((k) => k !== null)); return n; };
const TIMES = { dawn: '새벽', day: '낮', evening: '저녁', night: '밤' }, SKY = { clear: '맑음', cloudy: '흐림', rain: '비', snow: '눈', fog: '안개' };
const world = new T.Scene(), film = new Film(world), lens = new Lens($('view')), S = { text: SCRIPTS[0].text, plan: null, cast: {}, tab: 'script', playing: false, busy: false, sound: true, canAsk: false, idea: '', made: null };
let sound = null, last = 0, warned = 0, rec = null; const say = (t = '', warn = false) => { $('note').textContent = t; $('note').className = warn ? 'warn' : ''; }, wait = (t) => { $('wait').hidden = !t; if (t) $('wait').textContent = t; };
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// ── 찍기 ──
/** 배역마다 성별이 맞는 배우를 겹치지 않게 고른다 */
function casting(plan) { const used = new Set(), out = {}; plan.people.forEach((n) => { const kept = S.cast[n] && ROSTER.find((r) => r.id === S.cast[n]); let sex = plan.sexes[n]; if (!sex) sex = GUESS.find(([, r]) => r.test(n))?.[0]; const age = +plan.ages[n] || AGE.find(([, r]) => r.test(n))?.[0] || (plan.people.some((x) => /선생/.test(x)) ? 17 : 27), list = ROSTER, suits = (r) => r.roles.some((x) => x.length > 1 && (n.includes(x) || x.includes(n))), score = (r) => (UNIFORM[r.id] && !suits(r) && !(age < 20 && r.age < 20) ? -45 : 0) + (r.sex === sex ? 100 : 0) - Math.abs(r.age - age) + (suits(r) ? 140 : 0) + (r.id.length < 6 && r.roles[0] === '주연' && age > 17 && age < 36 ? 12 : 0), fit = list.filter((r) => !used.has(r.id)).sort((a, b) => score(b) - score(a)); const pick = kept || fit[0] || list.find((r) => r.sex === sex) || list[0]; used.add(pick.id); out[n] = pick.id; }); return out; }
// 제복은 그 일을 하는 사람으로 나올 때만 입힌다
const UNIFORM = { police: 1, nurse: 1, doctor: 1, barista: 1, courier: 1, schoolgirl: 1, schoolboy: 1 }, AGE = [[75, /할머니|할아버지|노인/], [52, /엄마|아빠|어머니|아버지|사장|회장|부장|교수|아줌마|아저씨/], [40, /팀장|선생|의사|형사|과장/], [17, /학생|동생|손자|손녀/], [8, /아이|꼬마|아들|딸/]], GUESS = [['여', /(은|희|아|서|연|영|경|숙|미|윤|나|정|주|진|린|하|엄마|누나|언니|할머니|아내|여자|이모|손녀|소녀)$/], ['남', /(호|현|훈|수|준|우|석|철|식|민|성|혁|오|재|빈|찬|규|환|태|손자|소년|아빠|형|오빠|할아버지|남편|남자|삼촌)$/]];
async function shoot(plan, { from = 0, keep = false } = {}) {
  pause(); S.busy = true; S.plan = plan; if (!keep) S.cast = {}; S.cast = casting(plan); wait('세트를 짓는 중'); $('title').textContent = plan.title || PLACES[plan.place]?.name || plan.custom?.name || '';
  try { await film.load(plan, S.cast, wait); wait(''); S.busy = false; if (from) film.seek(Math.min(from, film.length - 1)); lane(); panel(); draw(true); } catch (e) { S.busy = false; console.error(e); wait('배우를 부르지 못했습니다. 새로고침해 주세요.'); }
}
/** 장소와 배우는 두고 시간표만 다시 짠다 */
function redo() { const t = film.t; pause(); film.compile(); film.seek(t); lane(); panel(); draw(true); }
async function byScript(useAI) {
  const s = readScript(S.text); if (!s.beats.length) return say('대사를 "이름: 할 말" 모양으로 한 줄 이상 써 주세요.', true); let extra = {}; say('');
  if (useAI) { pause(); S.busy = true; panel(); wait('조감독이 대본을 읽고 촬영을 준비하는 중'); try { extra = await ai.prepare(S.text, s.beats); } catch (e) { say(`${ai.whyFailed(e, '조감독')} 우선 대본의 낱말만 보고 찍었습니다.`, true); } S.busy = false; }
  await shoot(makePlan(S.text, extra)); if (s.people.length > 4) say('한 컷에는 네 사람까지 나옵니다. 앞의 네 사람만 찍었습니다.', true); play(0);
}

// ── 재생 ──
function play(from = film.t >= film.length - 0.1 ? 0 : film.t) {
  if (S.busy || !S.plan) return; if (from !== film.t || from === 0) film.seek(from); S.playing = true; last = performance.now(); $('play').textContent = '멈춤';
  if (S.sound || rec) { sound ||= new Sound(); sound.start(film.def.sound, { weather: S.plan.weather, inside: !!film.def.in, tones: S.plan.beats.map((b) => b.tone), length: film.length - from }); }
}
function pause() { S.playing = false; $('play').textContent = '재생'; sound?.stop(); if (rec) rec.cancel(); }
film.onSound = (kind, n) => { if (S.playing && (S.sound || rec)) sound?.effect(kind, n); };
let big = [0, 0]; const fit = () => { const r = $('screen').getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2), w = Math.round(Math.min(1920, r.width * k) / 2) * 2; big = [w, Math.round(w / 1.85 / 2) * 2]; slow = 1; draw(true); };
let slow = 1, spent = 0, count = 0;
function draw(shadows = true) {
  if (!film.stage || S.busy) return; const [w, h] = rec ? [1280, 692] : big.map((v) => Math.round((v * slow) / 2) * 2); if (!w) return; const c = film.camera(); lens.draw(world, c, { fade: S.playing || rec ? film.fade : 1, t: film.t, w, h, shadows }); const text = film.caption; if ($('sub').textContent !== text) $('sub').textContent = text;
  $('clock').textContent = `${clock(film.t)} / ${clock(film.length)}`; $('head').style.left = `${(film.t / film.length) * 100}%`; const i = film.cutAt(); if (i !== S.cut) { S.cut = i; for (const [n, b] of [...$('cuts').children].entries()) b.classList.toggle('now', n === i); if (S.tab === 'camera' && !S.playing) panel(); } const li = film.times.findIndex((x) => film.t >= x.start && film.t < x.end + 0.3); if (li !== S.at) { S.at = li; for (const [n, b] of [...$('lines').children].entries()) b.classList.toggle('now', n === li); }
}
function tick(now) {
  requestAnimationFrame(tick); if (!S.playing) return; const dt = Math.min(rec ? 1 : 0.1, (now - last) / 1000); last = now; const going = film.step(dt); draw(count % 2 === 0 || !!rec); rec?.frame();
  // 느린 기기에서는 그리는 크기를 줄여 끊기지 않게 한다
  spent += dt; count++; if (count === 40) { const each = spent / count; if (!rec) { if (each > 0.034 && slow > 0.5) slow *= 0.82; } count = spent = 0; } if (!going) { rec ? rec.done() : (pause(), draw()); }
}

// ── 컷 순서 띠 ──
function lane() {
  S.cut = S.at = -2; const pc = (t) => `${(t / film.length) * 100}%`; $('cuts').replaceChildren(...film.cuts.map((c, i) => { const b = el('button', { textContent: `${i + 1} ${['place', 'wide', 'two', 'thing'].includes(c.type) ? { place: '장소', wide: '모두', two: '둘이', thing: '물건' }[c.type] : c.who}`, title: `${SHOTS[c.type].name}, ${c.who || ''}`, onclick: () => { pause(); film.seek(Math.min(c.at + 0.45, film.length)); if (S.tab !== 'camera') { S.tab = 'camera'; } S.cut = -2; draw(); panel(); } }); b.style.left = pc(c.at); b.style.width = pc((film.cuts[i + 1]?.at ?? film.length) - c.at); return b; }));
  $('lines').replaceChildren(...film.times.map((t, i) => { const s = el('span', { textContent: `${S.plan.beats[i].who}: ${S.plan.beats[i].line}`, onclick: () => { const on = S.playing; pause(); film.seek(Math.max(0, t.at - 0.3)); on ? play(film.t) : draw(); } }); s.style.left = pc(t.at); s.style.width = `calc(${pc(t.end - t.at)} - 2px)`; return s; }));
}

// ── 오른쪽 판 ──
const pick = (map, now, on, label) => el('div', { className: 'row', data: { role: 'group', 'aria-label': label } }, ...Object.entries(map).map(([k, v]) => el('button', { textContent: v, onclick: () => on(k), data: { 'aria-pressed': k === now } })));
const choose = (list, now, on, label) => { const s = el('select', { onchange: (e) => on(e.target.value), data: { 'aria-label': label } }, ...list.map(([k, v]) => el('option', { value: k, textContent: v }))); s.value = now; return s; };
const PANELS = {
  script() {
    const area = el('textarea', { id: 'text', value: S.text, spellcheck: false, oninput: (e) => { S.text = e.target.value; }, data: { 'aria-label': '대본' } }), sample = choose([['', '보기 대본 고르기'], ...SCRIPTS.map((s, i) => [i, s.title])], '', (i) => { if (i === '') return; S.text = SCRIPTS[i].text; S.made = null; byScript(false); }, '보기 대본');
    return [sample, ...(S.canAsk ? [el('textarea', { rows: 2, value: S.idea, placeholder: '찍고 싶은 장면을 한두 문장으로 적으면 작가가 대본을 씁니다', oninput: (e) => { S.idea = e.target.value; }, data: { 'aria-label': '장면 아이디어' } }), el('button', { textContent: '작가에게 대본 맡기기', disabled: S.busy, onclick: write })] : []), area, el('p', { className: 'quiet', textContent: '장소: 로 시작하는 줄에 시간과 장소를, 괄호 안에 동작을, 이름: 뒤에 대사를 적습니다.' }), el('button', { className: 'go', textContent: '이 대본으로 찍기', disabled: S.busy, onclick: () => byScript(S.canAsk) })];
  },
  place() {
    const p = S.plan, light = (k, v) => { Object.assign(p, { [k]: v }); film.relight(); const again = k === 'weather'; again ? rebuild() : (panel(), draw()); }, mood = (k, min, max, label) => [el('label', { textContent: label, htmlFor: k }), el('input', { id: k, type: 'range', min, max, step: 0.05, value: p.mood[k] ?? (k === 'bright' ? 1 : 0), oninput: (e) => { p.mood = { ...p.mood, [k]: +e.target.value }; film.relight(); draw(); } })];
    const places = Object.entries(PLACES).map(([k, v]) => [k, v.name]); if (S.made || p.custom) { S.made = p.custom || S.made; places.unshift(['custom', `${S.made.name} (새로 지은 곳)`]); }
    return [el('h2', { textContent: '장소' }), choose(places, p.custom ? 'custom' : p.place, (k) => { p.custom = k === 'custom' ? S.made : null; p.place = k === 'custom' ? null : k; rebuild(); }, '장소'), el('h2', { textContent: '시간' }), pick(TIMES, p.time, (k) => light('time', k), '시간'), el('h2', { textContent: '날씨' }), pick(SKY, p.weather, (k) => light('weather', k), '날씨'), el('h2', { textContent: '불' }), pick({ on: '켜기', off: '끄기' }, p.lamps ? 'on' : 'off', (k) => light('lamps', k === 'on'), '불'), el('h2', { textContent: '분위기' }), el('div', { className: 'set' }, ...mood('bright', 0.5, 1.4, '밝기'), ...mood('warm', -1, 1, '따뜻함')), el('h2', { textContent: '지나가는 사람' }), pick({ 0: '없음', 1: '한 명', 3: '여러 명' }, String(p.crowd ?? 3), (k) => { p.crowd = +k; rebuild(); }, '지나가는 사람')];
  },
  camera() {
    const i = film.cutAt(), c = film.cuts[i], edit = (e) => { (S.plan.edits ||= {})[i] = { ...S.plan.edits[i], ...e }; Object.assign(c, e); film.view = null; S.cut = -2; const at = $('panel').scrollTop; lane(); draw(); panel(); $('panel').scrollTop = at; };
    return [el('h2', { textContent: `${i + 1}번째 화면` }), el('p', { className: 'quiet', textContent: '아래 띠에서 화면을 고르고 바꿉니다. 멈춘 동안 큰 화면을 끌면 카메라가 돌고, 휠을 굴리면 다가갑니다.' }), S.plan.people.length > 1 ? pick(Object.fromEntries(S.plan.people.map((p) => [p, p])), c.who, (who) => edit({ who, to: S.plan.people.find((p) => p !== who), adj: null }), '누구를 찍을지') : null, el('h2', { textContent: '움직임' }), pick(MOVES, c.move, (move) => edit({ move }), '카메라 움직임'), el('h2', { textContent: '화면' }), el('div', { className: 'shots' }, ...Object.entries(SHOTS).filter(([k]) => k !== 'thing' || c.prop || Object.keys(film.stage.things).length).map(([k, s]) => el('button', { onclick: () => edit({ type: k, adj: null, ...(k === 'thing' && !c.prop ? { prop: S.plan.props.find((p) => film.stage.things[p]) || Object.keys(film.stage.things)[0] } : {}) }), data: { 'aria-pressed': k === c.type } }, s.name, el('span', { textContent: s.why })))), c.adj ? el('button', { textContent: '카메라 처음 자리로', onclick: () => edit({ adj: null }) }) : null].filter(Boolean);
  },
  cast() {
    const p = S.plan, list = ROSTER.map((r) => [r.id, `${r.name} (${r.sex}, ${r.age}살)`]);
    return [el('h2', { textContent: '배우' }), ...p.people.map((n) => el('div', { className: 'role' }, el('b', { textContent: n }), choose(list, S.cast[n], (id) => { S.cast[n] = id; rebuild(); }, `${n} 역 배우`))), el('h2', { textContent: '대사마다 연기' }), S.canAsk ? el('button', { textContent: '배우에게 연기 맡기기', disabled: S.busy, onclick: perform }) : null, ...p.beats.map((b, i) => el('div', { className: 'line' }, el('p', {}, el('b', { textContent: `${b.who} ` }), b.line), choose([...(b.cue ? [['own', '배우가 정한 대로']] : []), ...Object.entries(TONE).map(([k, t]) => [k, t.name])], b.cue && !b.plain ? 'own' : b.tone, (k) => { if (k === 'own') b.plain = false; else { b.tone = k; b.plain = true; } if (b.plain && b.cue) { b.kept = b.cue; b.cue = null; } else if (!b.plain && b.kept) b.cue = b.kept; const t = film.times[i].at; redo(); film.seek(Math.max(0, t - 0.4)); play(film.t); }, `${b.who}의 말투`), b.think ? el('p', { className: 'think', textContent: b.think }) : null))].filter(Boolean);
  },
};
function panel() { for (const b of $('tabs').children) b.setAttribute('aria-selected', b.dataset.tab === S.tab); $('panel').replaceChildren(...(S.plan || S.tab === 'script' ? PANELS[S.tab]() : [])); }
const rebuild = () => shoot(S.plan, { from: film.t, keep: true });

async function write() {
  if (!S.idea.trim()) return say('찍고 싶은 장면을 먼저 적어 주세요.', true); S.busy = true; panel(); say('작가가 대본을 쓰는 중입니다.');
  try { S.text = await ai.writeScript(S.idea); say('작가가 대본을 썼습니다. 고칠 곳을 고친 뒤 찍어 보세요.'); } catch (e) { say(ai.whyFailed(e, '작가'), true); } S.busy = false; panel();
}
async function perform() {
  const p = S.plan, todo = p.beats.map((_, i) => i); let done = 0, failed = null; S.busy = true; panel(); say(`배우가 대사마다 연기를 정하는 중입니다. 0/${todo.length}`);
  await Promise.all([0, 1, 2].map(async () => { while (todo.length && !failed) { const i = todo.shift(); try { const r = await ai.act(p, i); Object.assign(p.beats[i], { cue: { say: r.say, after: r.after }, think: r.think, plain: false }); say(`배우가 대사마다 연기를 정하는 중입니다. ${++done}/${p.beats.length}`); } catch (e) { if (e?.code === 'invalid_json') continue; failed = e; } } }));
  S.busy = false; failed ? say(ai.whyFailed(failed, '배우'), true) : say('배우가 정한 연기로 바꿨습니다.'); if (done) { redo(); play(0); } else panel();
}

// ── 영상 저장 ──
async function save() {
  if (rec || S.busy) return; const type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => window.MediaRecorder?.isTypeSupported(t)); if (!type) return say('이 브라우저에서는 영상을 만들 수 없습니다. 크롬이나 사파리에서 열어 주세요.', true);
  pause(); sound ||= new Sound(); const c = el('canvas', { width: 1280, height: 720 }), g = c.getContext('2d'), stream = c.captureStream(30); for (const t of sound.tap.stream.getAudioTracks()) stream.addTrack(t); const m = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 9e6 }), parts = []; m.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const end = (keep) => new Promise((ok) => { m.onstop = () => ok(keep ? new Blob(parts, { type: type.split(';')[0] }) : null); m.state === 'inactive' ? ok(null) : m.stop(); }), finish = () => { rec = null; $('save').textContent = '영상으로 저장'; };
  rec = { frame() { g.fillStyle = '#000'; g.fillRect(0, 0, 1280, 720); g.drawImage(lens.gl.domElement, 0, 14, 1280, 692); const t = film.caption; if (t) { g.font = "500 34px 'IBM Plex Sans KR', sans-serif"; g.textAlign = 'center'; g.shadowColor = '#000'; g.shadowBlur = 10; g.fillStyle = '#fff'; const words = t.split(' '), rows = ['']; for (const w of words) { const next = `${rows.at(-1)} ${w}`.trim(); g.measureText(next).width > 1060 ? rows.push(w) : (rows[rows.length - 1] = next); } rows.forEach((r, i) => { g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 5; g.strokeText(r, 640, 664 - (rows.length - 1 - i) * 44); g.fillText(r, 640, 664 - (rows.length - 1 - i) * 44); }); g.shadowBlur = 0; } },
    async done() { const r = rec; r.over = true; S.playing = false; sound.stop(); const blob = await end(true); finish(); $('play').textContent = '재생'; draw(); const name = `${(S.plan.title || '한 컷').replace(/[\\/:*?"<>|]/g, '')}.${type.startsWith('video/mp4') ? 'mp4' : 'webm'}`; S.file = { name, blob }; const d = await S.down; if (d) { try { await d.save({ filename: name, data: blob }); say('영상을 저장했습니다.'); } catch (e) { say(e?.code === 'declined' || e?.code === 'cancelled' ? '저장을 그만두었습니다.' : '영상을 저장하지 못했습니다. 다시 눌러 주세요.', true); } } else { const a = el('a', { href: URL.createObjectURL(blob), download: name }); a.click(); say('영상을 저장했습니다.'); } },
    cancel() { if (this.over) return; end(false); finish(); say('영상 만들기를 멈췄습니다.'); } };
  say('처음부터 끝까지 재생하면서 영상을 만듭니다. 끝날 때까지 이 화면을 열어 두세요.'); $('save').textContent = '만드는 중'; film.seek(0); draw(); rec.frame(); m.start(1000); play(0);
}

// ── 손으로 카메라 돌리기 ──
const free = () => !S.playing && !S.busy && S.plan; $('view').addEventListener('pointerdown', (e) => { if (!free()) return; const from = [e.clientX, e.clientY], i = film.cutAt(), c = film.cuts[i], was = { turn: 0, tilt: 0, zoom: 1, ...c.adj }; let moved = false; $('view').setPointerCapture(e.pointerId); const move = (m) => { moved = true; c.adj = { ...was, turn: was.turn - (m.clientX - from[0]) * 0.005, tilt: was.tilt - (m.clientY - from[1]) * 0.004 }; draw(false); }, up = () => { $('view').removeEventListener('pointermove', move); if (moved) { (S.plan.edits ||= {})[i] = { ...S.plan.edits[i], adj: c.adj }; S.tab === 'camera' && panel(); } }; $('view').addEventListener('pointermove', move); $('view').addEventListener('pointerup', up, { once: true }); $('view').addEventListener('pointercancel', up, { once: true }); });
$('view').addEventListener('wheel', (e) => { if (!free()) return; e.preventDefault(); const i = film.cutAt(), c = film.cuts[i]; c.adj = { turn: 0, tilt: 0, ...c.adj, zoom: T.MathUtils.clamp((c.adj?.zoom || 1) * Math.exp(e.deltaY * 0.001), 0.35, 2.4) }; (S.plan.edits ||= {})[i] = { ...S.plan.edits[i], adj: c.adj }; draw(false); }, { passive: false });
$('view').className = 'free'; $('play').onclick = () => (S.playing ? (pause(), draw(), panel()) : play()); $('save').onclick = save; $('sound').onclick = () => { S.sound = !S.sound; $('sound').setAttribute('aria-pressed', S.sound); if (!S.sound) sound?.stop(); else if (S.playing) play(film.t); };
$('tabs').onclick = (e) => { const t = e.target.dataset.tab; if (t && !(S.busy && t !== 'script')) { S.tab = t; panel(); } }; addEventListener('keydown', (e) => { if (e.code === 'Space' && !/TEXTAREA|SELECT|BUTTON|INPUT/.test(e.target.tagName)) { e.preventDefault(); $('play').click(); } }); addEventListener('resize', fit);
document.addEventListener('visibilitychange', () => { if (document.hidden && S.playing) pause(); });
S.down = window.claude?.use ? window.claude.use('downloads').catch(() => null) : Promise.resolve(null); ai.hasAI().then((ok) => { S.canAsk = ok; if (S.tab === 'script') panel(); }); panel(); fit(); requestAnimationFrame(tick); shoot(makePlan(S.text)).then(() => { film.seek(4.5); draw(); });
if (/^(localhost|127\.)/.test(location.hostname)) Object.assign(window, { film, S, lens, world, play, pause, draw });
