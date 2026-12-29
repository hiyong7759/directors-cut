// 한 컷. 촬영 계획을 받아 세트를 짓고, 배우를 세우고, 시간에 맞춰 연기와 동작과 카메라를 돌린다
import * as T from 'three';
import { PLACES, buildPlace, compose } from './place.js';
import { PROPS } from './props.js';
import { FAR, NEAR } from './kit.js';
import { Body, ROSTER, crowdFor } from './bodies.js';
import { HEAR } from './acting.js';
import { improvise } from 'toon-actor/perform.js';
import * as shots from './shots.js';
import { lateOnes } from './script.js';
import './more.js';
import { dress, seasonOf } from './set.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), KEYS = ['A', 'B', 'C', 'D'];
/** 대사를 말하는 데 걸리는 시간과, 입을 언제 어떻게 여는지. 목소리가 없을 때 쓴다 */
export function speech(line, tone) {
  const pace = { low: 4.6, hold: 4.4, cry: 4.2, swallow: 4.7, angry: 7.2, alive: 6.4, happy: 6.8, lie: 7, flutter: 5.4 }[tone] || 5.8, words = []; let t = 0.12;
  for (const w of line.split(/(?<=[\s,.?!…])/)) { const n = (w.match(/[가-힣]/g) || []).length || (w.match(/[a-z0-9]/gi) || []).length * 0.7, text = w.trim(); if (n) { const d = n / pace; words.push({ text, from: t, to: t + d }); t += d; } t += /…|\.\.\./.test(w) ? 0.62 : /[.?!]/.test(w) ? 0.34 : /,/.test(w) ? 0.22 : 0.03; }
  const secs = Math.max(0.6, t), loud = Array.from({ length: Math.ceil(secs * 30) + 2 }, (_, i) => { const at = i / 30; return words.some((w) => at >= w.from && at < w.to) ? 0.5 + 0.3 * Math.sin(at * 23) * Math.sin(at * 7.1) + (tone === 'angry' ? 0.25 : 0) : 0; }); return { secs, words, loud };
}
/** 뒤에 서 있을 사람 수. 밤의 외딴 곳에는 아무도 없다 */
const alone = (p) => (p.time === 'night' && ['warehouse', 'alley', 'corridor', 'classroom', 'rooftop', 'mountain', 'bridge', 'office', 'library'].includes(p.place) ? 0 : 3);
const STRONG = /…|\.\.\./;

export class Film {
  constructor(world) { this.world = world; this.bodies = {}; this.crowd = []; this.t = 0; this.pool = new Map(); this.scores = new Map(); }
  /** 세트와 배우를 준비한다. cast는 배역 → 배우 id */
  async load(plan, cast, say = () => {}) {
    const same = this.dressed === JSON.stringify([plan.place, plan.custom, plan.props, plan.people, plan.weather === 'snow', plan.set, plan.season]);
    this.plan = plan; this.cast = cast; if (!same || !this.stage) { say('세트를 짓는 중'); await new Promise((r) => setTimeout(r, 30)); this.stage?.dispose(); const def = dress(plan.custom ? compose(plan.custom) : PLACES[plan.place], plan.set), carried = plan.beats.flatMap((b) => b.acts).filter((a) => ['hold', 'give', 'phone'].includes(a.kind) && a.prop).map((a) => a.prop); this.stage = buildPlace(this.world, def, { props: plan.props, held: carried, used: KEYS.slice(0, plan.people.length), weather: plan.weather, season: seasonOf(plan, def) }); this.def = def; this.dressed = JSON.stringify([plan.place, plan.custom, plan.props, plan.people, plan.weather === 'snow', plan.set, plan.season]); }
    this.relight(); for (const b of [...Object.values(this.bodies), ...this.crowd]) this.world.remove(b.group); this.bodies = {}; this.crowd = [];
    const want = [...plan.people.map((name) => ({ name, id: cast[name] })), ...crowdFor(plan.place, this.stage.extras.slice(0, plan.crowd ?? alone(plan)), Object.values(cast)).map((w) => ({ name: '', ...w }))], used = new Set(); let done = 0;
    for (const w of want) { const kind = `${w.id}${w.mark ? '~' : ''}`, key = [0, 1, 2, 3].map((n) => `${kind}/${n}`).find((k) => !used.has(k)); used.add(key); say(`배우를 부르는 중 ${++done}/${want.length}`); if (!this.pool.has(key)) { await new Promise((r) => setTimeout(r)); this.pool.set(key, await Body.make(w.name, ROSTER.find((r) => r.id === w.id), (n) => say(`배우를 부르는 중 ${done}/${want.length}, ${Math.round(n / 1048576)}MB`), !!w.mark)); } const b = this.pool.get(key); b.name = w.name; w.mark ? this.crowd.push(Object.assign(b, { mark: w.mark })) : (this.bodies[w.name] = b); this.world.add(b.group); }
    this.compile(); this.seek(0);
  }
  relight() { const { time, weather, lamps, mood } = this.plan; this.stage.light({ time, weather, lamps, mood }); this.dirty = true; }
  mark(name) { return this.stage.marks[KEYS[(this.plan.spots || this.plan.people).indexOf(name)]] || this.stage.marks.A; }
  thing(id) { for (const b of Object.values(this.bodies)) if (b.item === id && b.hand) return { at: b.hand.getWorldPosition(V()).add(V(0, PROPS[id].w * 0.35, 0)), size: Math.max(0.22, Math.hypot(PROPS[id].w, PROPS[id].d) * 1.15) }; const t = this.stage.things[id]?.[0]; return t ? { at: t.at, size: t.box.getSize(V()).length() } : null; }

  // ── 시간표 ──
  compile() {
    const { beats, people, end } = this.plan, late = (this.plan.late = lateOnes(beats)), ev = (this.events = []), at = (t, f) => ev.push({ t, f }), times = (this.times = []); let t = 2.6; this.voices = []; const up = new Set(this.plan.up || []); for (const b of beats) for (const a of b.acts) if (a.kind === 'standup') up.add(a.who); // 앉아 있던 사람이 소리치면 일어선다
    const act = (a, when, dur) => {
      const b = this.bodies[a.who], k = a.kind, prop = a.prop;
      if (k === 'ring') { at(when, () => { this.ringing = when + 2.6; this.onSound?.('ring'); this.glow(true); at2(when + 2.9, () => this.glow(false)); for (const p of Object.values(this.bodies)) if (this.stage.things.phone) p.cue(HEAR.alive, this.stage.things.phone[0].at); }); at(when + 1.5, () => this.regard(null)); return 1.7; }
      if (!b) return 0; const m = this.mark(a.who), sits = m[3] !== 'stand', G = this.stage.enter, E = !this.def.in && m[0] < 0 && people.length > 1 ? [-G[0], G[1]] : G, away = E[0] < 0 ? -1 : 1; // 밖에서는 자기 쪽으로 오가야 상대 앞을 가리지 않는다
      if (k === 'enter') { at(when, () => { b.group.visible = true; b.seated = false; b.take('stand', 0); b.put(E[0], E[1], -away * Math.PI / 2); const near = sits ? [m[0] + Math.sin(m[2]) * 0.05 + (m[0] > 0 ? 0.1 : -0.1), m[1] + 0.55] : [m[0], m[1]]; b.go(near[0], near[1], m[2], () => { if (sits) this.sit(b, 0.9); }); this.onSound?.('steps', Math.hypot(near[0] - E[0], near[1] - E[1]) / b.actor.pace); }); const secs = Math.hypot(m[0] - E[0], m[1] - E[1]) / b.actor.pace; return Math.min(3.6, secs + (sits ? 1.1 : 0.2)); }
      if (k === 'exit') { at(when, () => { const leave = () => { b.go(E[0] + 1.2 * away, E[1] + 0.4, away * Math.PI / 2, () => { b.group.visible = false; }, 1.12); this.onSound?.('steps', 3); }; if (b.seated) { this.rise(b); at2(when + 0.9, leave); } else leave(); }); return 1.6; }
      if (k === 'standup') { at(when, () => this.rise(b)); return 0.9; } if (k === 'sitdown') { at(when, () => sits && this.sit(b, 0.9)); return 0.9; }
      if (k === 'turn') { at(when, () => { if (!b.seated) b.spin(m[2] + (m[0] < 0 ? -1.9 : 1.9), 1); else b.cue({ face: { browSad: 0.6, lipPress: 0.4 }, body: { yaw: m[0] < 0 ? 34 : -34, pitch: 8, lookY: 8 } }); b.away = true; }); return 0.9; }
      if (k === 'phone') { at(when, () => { b.carry('phone'); b.talking = true; b.take('phone', 0.6); }); if (people.length > 1) at(when + dur + 1.2, () => { b.talking = false; this.settle(b); b.carry(null); }); return 0.9; }
      if (k === 'give' || k === 'hold') { const id = prop || null; if (!id && k === 'hold') return 0.2; at(when, () => { if (id) b.carry(id); b.take(k === 'give' ? 'give' : ['letter', 'papers', 'book', 'photo'].includes(id) ? 'open' : 'hold', 0.6); }); const o = k === 'give' && id && this.bodies[a.to || people.find((p) => p !== a.who)]; // 내민 물건은 상대가 받는다
        if (o) { at(when + 1.35, () => { if (!o.group.visible || o.hand) return; this.settle(b); b.carry(this.raining(b), { open: true }); o.carry(id); o.take(['letter', 'papers', 'book', 'photo'].includes(id) ? 'open' : 'hold', 0.5); at2(when + dur + 5, () => { if (o.item === id) { this.settle(o); o.carry(this.raining(o), { open: true }); } }); }); return 1.7; }
        at(when + dur + 1.4, () => { if (this.keep?.(id)) return; this.settle(b); if (k === 'give' || !['bouquet', 'umbrella'].includes(id)) b.carry(this.raining(b), { open: true }); }); return id ? 1.25 : 0.5; }
      if (k === 'drop') { const had = prop && PROPS[prop]?.hand; if (had) at(when, () => { if (b.item !== prop) { b.carry(prop); b.take('hold', 0.3); } }); at(when + (had ? 0.9 : 0), () => { this.settle(b); b.carry(null); }); return had ? 1.2 : 0.6; } if (k === 'down') { at(when, () => b.cue({ face: { browSad: 0.6, eyeSad: 0.5, lipPress: 0.4 }, body: { pitch: 18, lookY: 14, blink: 0.4 }, quick: 0.7 })); return 0.9; } return k === 'pause' ? 1.5 : 0;
    };
    const at2 = (when, f) => { this.live.push({ t: when, f }); this.live.sort((a, b) => a.t - b.t); };
    beats.forEach((b, i) => {
      const prev = beats[i - 1], voice = b.voice || speech(b.line, b.tone), start = t; let wait = i ? (prev.who === b.who ? 0.55 : prev.tone === 'angry' && b.tone === 'angry' ? 0.08 : 0.28) + (STRONG.test(prev.line.slice(-3)) ? 0.7 : 0) + (/^(…|\.\.\.)/.test(b.line) ? 0.8 : 0) + (['hold', 'swallow', 'low'].includes(b.tone) ? 0.45 : 0) : 0, x = t + (i ? 0.12 : -1.6); if (i === 0 && b.acts.some((a) => a.kind === 'enter')) x = 0.7; for (const a of b.acts) { const d = act(a, x, voice.secs); x += d; } wait = Math.max(wait, x - t); const say = t + wait; times.push({ start, at: say, end: say + voice.secs, words: voice.words }); const fury = b.tone === 'angry' && this.mark(b.who)[3] === 'sit' && !up.has(b.who) && (/소리|벌떡|버럭|고함/.test(b.note) || (/!/.test(b.line) && i > 2)); if (fury) { up.add(b.who); at(say - 0.35, () => { if (this.bodies[b.who].seated) this.rise(this.bodies[b.who]); }); } this.voices.push(voice);
      const to = b.to || (prev && prev.who !== b.who ? prev.who : people.find((p) => p !== b.who)), lead = Math.max(say - 0.75, prev?.who === b.who ? this.times[i - 1].end + 0.05 : 0, i ? 0 : 0.3);
      at(lead, () => this.speak(i, say, to, true)); at(say - 0.05, () => this.speak(i, say, to, false)); at(say, () => { this.line = b; this.onLine?.(i); }); at(say + voice.secs, () => { this.bodies[b.who].speaking = false; });
      t = say + voice.secs + (STRONG.test(b.line.slice(-3)) ? 0.35 : 0.1);
    });
    let x = t + 0.6; this.leave = null; for (const a of end) { if (a.kind === 'exit' && a.who) this.leave ||= { at: x, who: a.who }; x += act(a, x, 1); } this.length = Math.max(t + 3.6, x + (this.leave ? 4.2 : 3.4)); ev.sort((a, b) => a.t - b.t); const own = shots.plan(beats, times, this.length, people, (id) => this.stage.things[id] || PROPS[id]?.hand, this.leave); this.cuts = this.plan.cuts?.length ? this.lay(this.plan.cuts, own) : own; this.view = null;
    this.lateOnes = Object.keys(late);
  }
  /** 대사 하나의 연기 시간표. AI가 고른 연기가 있으면 그것을, 없으면 말투와 목소리로 짠다 */
  score(i) { const b = this.plan.beats[i], voice = this.voices[i], key = [b.line, b.tone, i]; let c = this.scores.get(b.id); if (!c || c.voice !== voice || c.choice !== b.choice || c.key !== key.join()) this.scores.set(b.id, (c = { voice, choice: b.choice, key: key.join(), ...improvise({ line: b.line, tone: b.tone, voice, seated: this.bodies[b.who].seated }, b.choice || null) })); return c; }
  /** 말하는 사람과 듣는 사람에게 연기를 맡긴다. zero는 목소리가 나오는 때 */
  speak(i, zero, to, first) {
    const b = this.plan.beats[i], s = this.score(i), wait = zero - this.t; this.now ||= {}; const give = (n, part, other, voice) => { const m = this.bodies[n]; if (!m?.group.visible) return; this.now[n] = { part, other, voice, zero, i }; m.play(part, this.bodies[other], wait, voice); };
    if (first) { this.bodies[b.who].speaking = true; give(b.who, s.say, to, this.voices[i]); } else for (const p of this.plan.people) if (p !== b.who) give(p, s.listen, b.who);
  }
  /** AI의 연기가 늦게 왔을 때, 이미 말하는 중이면 지금 순간부터 새 연기로 바꾼다 */
  swap(i) { const at = this.times[i], b = this.plan.beats[i], n = this.now?.[b.who]; if (n?.i !== i || this.t > at.end + 1) return; const to = n.other, first = this.t >= at.at - 0.05; this.speak(i, at.at, to, true); if (first) this.speak(i, at.at, to, false); }
  // 감독이 자른 컷은 시각이 아니라 '몇 번째 대사에서 몇 초'로 적어 둔다. 말투나 목소리가 바뀌어 길이가 달라져도 자리가 맞는다
  freeze() { this.plan.cuts = this.cuts.map(({ at, ...c }) => { let line = -1; this.times.forEach((t, i) => { if (t.at - 0.5 <= at) line = i; }); return { ...c, beat: line < 0 ? null : this.plan.beats[line].id, off: +(at - (line < 0 ? 0 : this.times[line].at)).toFixed(2) }; }); this.plan.seen = this.plan.beats.map((b) => b.id); }
  lay(cuts, own) {
    const B = this.plan.beats, at = new Map(B.map((b, i) => [b.id, this.times[i]])), out = cuts.filter((c) => c.beat === null || at.has(c.beat)).map(({ beat, off, ...c }) => ({ ...c, at: Math.max(0, (beat === null ? 0 : at.get(beat).at) + off) }));
    // 자른 뒤에 새로 쓴 대사에는 추천 화면을 넣는다
    B.forEach((b, i) => { if (!this.plan.seen?.includes(b.id)) out.push(...own.filter((c) => c.at >= this.times[i].start && c.at < (this.times[i + 1]?.start ?? this.length))); }); out.sort((a, b) => a.at - b.at); if (!out.length) return own; out[0].at = 0; return out.filter((c, i) => c.at < this.length - 0.4 && (!i || c.at - out[i - 1].at > 0.15)); }
  /** 눈높이가 아니라 상대의 얼굴을 본다. 망설이거나 숨길 때는 말투 쪽에서 눈을 피한다 */
  glow(on) { const p = this.stage.things.phone?.[0]; if (!p) return; if (!this.shine) { this.shine = new T.Mesh(new T.PlaneGeometry(0.066, 0.138), new T.MeshBasicMaterial({ color: '#cfe8ff' })); this.shine.rotation.x = -Math.PI / 2; } this.stage.group.add(this.shine); this.shine.rotation.z = p.turn || 0; this.shine.position.copy(p.at).setY(p.box.max.y + 0.002); this.shine.visible = on; }
  eye(me, to) { const b = this.bodies[to]; return b && b.group.visible ? b.headAt() : null; }
  regard(c) { for (const [n, b] of Object.entries(this.bodies)) { const to = this.plan.people.find((p) => p !== n); b.cue(c || HEAR.plain, this.eye(n, to)); } }
  sit(b, secs) { const m = this.mark(b.name), p = m[4]?.seat ?? PROPS[this.def.chair || 'chair'].seat; b.seat = p; b.seated = true; b.top = this.hasTable() ? this.def.top : 0; b.group.position.set(b.group.position.x, 0, b.group.position.z); if (secs) b.go(m[0], m[1], m[2], null, 0.6); else b.put(m[0], m[1], m[2]); b.take(m[3] === 'bed' ? 'bed' : this.hasTable() ? 'table' : 'sit', secs); }
  hasTable() { const top = this.def.top || 0; return top > 0.65 && Object.values(this.def.marks)[0][3] === 'sit' && !Object.values(this.def.marks)[0][4]?.free; }
  rise(b) { const m = this.mark(b.name); b.seated = false; b.take('stand', 0.9); b.go(...this.upright(b.name), null, 0.6); this.onSound?.('chair'); }
  /** 일어선 자리. 나란히 앉았던 사람은 상대 쪽으로 몸을 튼다 */
  upright(n) { const m = this.mark(n), t = this.hasTable(), o = this.plan.people.find((p) => p !== n), q = o && this.mark(o), side = q && !t && Math.cos(m[2]) > 0.8; return [m[0] + (t ? -Math.sin(m[2]) * 0.18 : side ? (m[0] > q[0] ? 0.16 : -0.16) : 0), m[1] + (t ? 0.12 : 0.34), side ? (m[0] > q[0] ? -1 : 1) * 0.95 : m[2]]; }
  settle(b) { b.take(b.seated ? (this.mark(b.name)[3] === 'bed' ? 'bed' : this.hasTable() ? 'table' : 'sit') : this.raining(b) ? 'umbrella' : 'stand', 0.6); }
  raining(b) { return !this.def.in && this.plan.weather === 'rain' && !b.seated && this.plan.place !== 'tent' ? 'umbrella' : null; }

  // ── 돌리기 ──
  /** 처음부터 또는 어떤 대사부터 다시 선다. 연기는 앞에서부터 이어지는 것이라 그 자리의 모습을 만들어 놓고 시작한다 */
  seek(t) {
    this.t = 0; this.next = 0; this.live = []; this.now = {}; this.clock = 0; this.line = null; if (this.shine) this.shine.visible = false; this.view = null; this.ringing = 0; this.compile(); const { people, late } = this.plan;
    people.forEach((n, i) => { const b = this.bodies[n], m = this.mark(n); b.actor.reset(); b.away = b.talking = b.gesture = b.speaking = b.stroll = false; b.path = null; b.seated = false; b.carry(null); b.group.visible = !(n in late); b.onLayer(0); if (m[3] === 'stand') { b.take('stand', 0); b.put(m[0], m[1], m[2]); const u = this.raining(b); if (u) { b.carry(u, { open: true, c: ['#c9473a', '#3f6675', '#d9a94e', '#6f8d6a'][i % 4] }); b.take('umbrella', 0); } } else if (this.plan.up?.includes(n)) { b.take('stand', 0); const [x, z, ry] = this.upright(n); b.put(x, z, ry); } else this.sit(b, 0); b.group.updateMatrixWorld(true); });
    for (const b of this.crowd) { const [x, z, ry, pose, o] = b.mark; b.actor.reset(); b.path = null; b.carry(null); b.group.visible = true; b.put(x, z, ry); b.stroll = pose === 'walk'; b.seat = o?.seat ?? PROPS[this.def.chair || 'chair'].seat; b.seated = pose === 'sit'; b.top = b.seated && !o?.free ? this.def.top || 0 : 0; b.walking = b.stroll; b.speed = b.actor.pace; b.take(b.seated ? (b.top ? 'table' : 'sit') : ['점원', '주인'].includes(o?.role) ? 'clerk' : Math.round(x * 10) % 3 ? 'stand' : 'folded', 0); if (!b.stroll && this.raining(b)) { b.carry('umbrella', { open: true, c: '#4c5a7c' }); b.take('umbrella', 0); } b.actor.cue({ face: { mouthSmile: 0.2 }, body: { yaw: (x * 37) % 24, pitch: 6 } }); b.onLayer(Math.abs(x) < 1.4 && z > -1.3 ? 0 : FAR); }
    for (const b of [...Object.values(this.bodies), ...this.crowd]) { b.group.updateMatrixWorld(true); b.actor.vrm.springBoneManager?.reset(); } this.regard(null); for (const b of [...Object.values(this.bodies), ...this.crowd]) { b.actor.quick = 40; for (let i = 0; i < 24; i++) b.step(1 / 24); b.actor.quick = 1; }
    if (t > 0) { const all = [...Object.values(this.bodies)], from = Math.max(0, t - 1.6); for (let e; (e = this.due(from)); ) { this.t = e.t; const quiet = this.onSound; this.onSound = null; e.f(); this.onSound = quiet; for (const b of all) { let n = 0; while (b.path && n++ < 400) b.step(1 / 15); b.take(b.pose, 0); } } this.t = from; for (const [n, o] of Object.entries(this.now)) if (o.zero > from - 12 && this.bodies[n]?.actor.part) this.bodies[n].play(o.part, this.bodies[o.other], o.zero - from, o.voice); const quiet = this.onSound; this.onSound = null; const line = this.onLine; this.onLine = null; while (this.t < t) this.advance(1 / 24); this.onSound = quiet; this.onLine = line; } this.dirty = true;
  }
  /** 때가 된 일 하나. live는 연기하는 도중에 생긴 일(걸어가 앉기 등)이라 시간표를 다시 짜도 남는다 */
  due(t) { const a = this.events[this.next], b = this.live[0]; if (b && b.t <= t && (!a || b.t <= a.t)) return this.live.shift(); if (a && a.t <= t) { this.next++; return a; } return null; }
  advance(dt) { this.t += dt; for (let e; (e = this.due(this.t)); ) e.f(); this.breathe(dt); }
  breathe(dt) { this.clock += dt; for (const b of Object.values(this.bodies)) if (b.group.visible) b.step(dt); this.stage.step(this.clock); }
  /** 재생을 멈추지 않고 뒤쪽 시간표만 다시 짠다. 지나간 일과 지금 화면은 그대로 둔다 */
  grow() { const { t, view, cuts } = this; this.compile(); this.next = this.events.findIndex((e) => e.t > t); if (this.next < 0) this.next = this.events.length; if (t > 0) { const past = cuts.filter((c) => c.at <= t); this.cuts = [...past, ...this.cuts.filter((c) => c.at > Math.max(t + 0.05, (past.at(-1)?.at ?? 0) + 0.5))]; } this.view = view; }
  /** 아직 준비되지 않은 대사가 시작되는 때. 거기서 기다린다 */
  get gate() { for (let i = 0; i < this.times.length; i++) { const { start, at: say } = this.times[i], move = i ? start : 0.4, speak = Math.max(move, say - 0.78); if (move >= this.t - 0.001 && this.blocked?.(i, 'move')) return { i, at: move }; if (speak >= this.t - 0.001 && this.blocked?.(i, 'speak')) return { i, at: speak }; } return null; }
  step(dt) { if (this.t >= this.length) return false; const g = this.gate; this.held = null; while (dt > 0) { const d = Math.min(dt, 1 / 30); if (g && this.t + d > g.at) { this.held = g.i; this.breathe(d); } else this.advance(d); dt -= 1 / 30; } this.odd = !this.odd; for (const b of this.crowd) b.step(1 / 40); return true; }
  cutAt(t = this.t) { let i = 0; while (this.cuts[i + 1] && this.cuts[i + 1].at <= t + 0.001) i++; return i; }
  /** 지금 순간의 카메라 */
  camera(only = null) {
    const i = only ?? this.cutAt(), c = this.cuts[i]; const key = JSON.stringify([c.type, c.who, c.to, c.adj, c.end, c.lens, c.prop]); if (!this.view || this.view.i !== i || this.view.key !== key) { const last = this.shown?.i === i - 1 ? this.shown.cam : null; this.view = { i, key, v: shots.solve(c, this), e: c.end ? shots.solve({ ...c, adj: c.end }, this) : null, from: c.fx === 'glide' && i ? last || shots.moved(shots.solve(this.cuts[i - 1], this), this.cuts[i - 1].move, 1, this.t) : null }; }
    const end = this.cuts[i + 1]?.at ?? this.length, k = T.MathUtils.clamp((this.t - c.at) / Math.max(1, end - c.at), 0, 1), { v, e, from } = this.view; let cam = shots.moved(v, e ? 'still' : c.move, k, this.clock); if (e) cam = shots.between(cam, shots.moved(e, 'still', k, this.clock), T.MathUtils.smootherstep(k, 0, 1)); if (from && this.t - c.at < 1.4) cam = shots.between(from, cam, T.MathUtils.smootherstep((this.t - c.at) / 1.4, 0, 1), true);
    if (Number.isFinite(c.blur)) cam.blur = c.blur; cam.roll = (c.roll || 0) * Math.PI / 180;
    const b = this.bodies[c.who], much = { close: 1, eyes: 1, face: 1, low: 1, side: 1, high: 0.8, medium: 0.85, over: 0.8, two: 0.35 }[c.type] || 0; if (this.view.lit !== much + (b ? 0 : 9)) { this.view.lit = much + (b ? 0 : 9); const face = b?.headAt(), to = this.bodies[c.to]?.headAt(); this.stage.aim(b && much ? { much, face, eye: v.pos, look: to ? to.sub(face) : new T.Vector3(Math.sin(b.group.rotation.y), 0, Math.cos(b.group.rotation.y)) } : null); } this.shown = { i, cam }; return cam;
  }
  get caption() { const i = this.times.findIndex((x) => this.t >= x.at - 0.02 && this.t < x.end + 0.35); return i < 0 ? '' : this.plan.beats[i].line; }
  /** 어둠에서 열리고 어둠으로 닫힌다 */
  get fade() { const i = this.cutAt(), c = this.cuts[i], n = this.cuts[i + 1]; return Math.min(1, this.t / 1.1, Math.max(0, (this.length - this.t) / 1.6), c.fx === 'black' && i ? (this.t - c.at) / 0.5 : 1, n?.fx === 'black' ? Math.max(0, n.at - this.t) / 0.5 : 1); }
  /** 앞 컷의 마지막 그림이 얼마나 남아 있는지 */
  get mix() { const c = this.cuts[this.cutAt()]; return c.fx === 'mix' ? Math.max(0, 1 - (this.t - c.at) / 0.8) : 0; }
}
