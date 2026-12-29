// 한 컷. 촬영 계획을 받아 세트를 짓고, 배우를 세우고, 시간에 맞춰 연기와 동작과 카메라를 돌린다
import * as T from 'three';
import { PLACES, buildPlace, compose } from './place.js';
import { PROPS } from './props.js';
import { FAR, NEAR } from './kit.js';
import { Body, ROSTER, POSES } from './bodies.js';
import { TONE, HEAR } from './acting.js';
import { mouths } from 'toon-actor/actor.js';
import * as shots from './shots.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), KEYS = ['A', 'B', 'C', 'D'];
/** 대사를 말하는 데 걸리는 시간과, 입을 언제 어떻게 여는지. 목소리가 없을 때 쓴다 */
export function speech(line, tone) {
  const pace = { low: 4.6, hold: 4.4, cry: 4.2, swallow: 4.7, angry: 7.2, alive: 6.4, happy: 6.8, lie: 7, flutter: 5.4 }[tone] || 5.8, words = []; let t = 0.12;
  for (const w of line.split(/(?<=[\s,.?!…])/)) { const n = (w.match(/[가-힣]/g) || []).length || (w.match(/[a-z0-9]/gi) || []).length * 0.7, text = w.trim(); if (n) { const d = n / pace; words.push({ text, from: t, to: t + d }); t += d; } t += /…|\.\.\./.test(w) ? 0.62 : /[.?!]/.test(w) ? 0.34 : /,/.test(w) ? 0.22 : 0.03; }
  const secs = Math.max(0.6, t), loud = Array.from({ length: Math.ceil(secs * 30) + 2 }, (_, i) => { const at = i / 30; return words.some((w) => at >= w.from && at < w.to) ? 0.5 + 0.3 * Math.sin(at * 23) * Math.sin(at * 7.1) + (tone === 'angry' ? 0.25 : 0) : 0; }); return { secs, words, loud };
}
const STRONG = /…|\.\.\./;

export class Film {
  constructor(world) { this.world = world; this.bodies = {}; this.crowd = []; this.t = 0; this.pool = new Map(); }
  /** 세트와 배우를 준비한다. cast는 배역 → 배우 id */
  async load(plan, cast, say = () => {}) {
    const same = this.plan && JSON.stringify([this.plan.place, this.plan.custom, this.plan.props, this.plan.people, this.plan.weather === 'snow']) === JSON.stringify([plan.place, plan.custom, plan.props, plan.people, plan.weather === 'snow']);
    this.plan = plan; this.cast = cast; if (!same || !this.stage) { say('세트를 짓는 중'); await new Promise((r) => setTimeout(r, 30)); this.stage?.dispose(); const def = plan.custom ? compose(plan.custom) : PLACES[plan.place], carried = plan.beats.flatMap((b) => b.acts).filter((a) => ['hold', 'give', 'phone'].includes(a.kind) && a.prop).map((a) => a.prop); this.stage = buildPlace(this.world, def, { props: plan.props, held: carried, used: KEYS.slice(0, plan.people.length), weather: plan.weather }); this.def = def; }
    this.relight(); for (const b of [...Object.values(this.bodies), ...this.crowd]) this.world.remove(b.group); this.bodies = {}; this.crowd = [];
    const want = [...plan.people.map((name) => ({ name, id: cast[name] })), ...this.pickCrowd(plan)]; let done = 0; const used = new Set();
    for (const w of want) { const key = [w.id, 0, 1, 2, 3, 4].slice(1).map((n) => `${w.id}/${n}`).find((k) => !used.has(k)); used.add(key); if (!this.pool.has(key)) { const who = ROSTER.find((r) => r.id === w.id); this.pool.set(key, await Body.make(w.name, who, (n) => say(`${w.name || '엑스트라'} 배우를 부르는 중 ${Math.round(n / 1048576)}MB`, done / want.length))); await new Promise((r) => setTimeout(r)); } done++; const b = this.pool.get(key); b.name = w.name; w.mark ? (this.crowd.push(Object.assign(b, { mark: w.mark })), w.id.length < 6 && b.recolor(...[['#7f95c4', '#c9a27a', 0.97], ['#c98f7a', '#6d6f80', 1.03], ['#8fb08a', '#a8776a', 0.95], ['#d8c48a', '#8a8fae', 1.01]][this.crowd.length % 4])) : this.bodies[w.name] = b; this.world.add(b.group); }
    this.compile(); this.seek(0);
  }
  pickCrowd(plan) { const list = this.stage.extras.filter((m) => m[4]?.role !== '간호사' || ROSTER.some((r) => r.extra)), extras = ROSTER.filter((r) => r.extra), free = (extras.length ? extras : ROSTER).filter((r) => !Object.values(this.cast).includes(r.id)), from = free.length ? free : ROSTER, max = plan.crowd ?? (extras.length ? 4 : 2); return list.slice(0, max).map((mark, i) => ({ name: '', id: from[(i + (plan.seed || 0)) % from.length].id, mark })); }
  relight() { const { time, weather, lamps, mood } = this.plan; this.stage.light({ time, weather, lamps, mood }); this.dirty = true; }
  mark(name) { return this.stage.marks[KEYS[this.plan.people.indexOf(name)]] || this.stage.marks.A; }
  thing(id) { for (const b of Object.values(this.bodies)) if (b.item === id && b.hand) return { at: b.hand.getWorldPosition(V()), size: 0.22 }; const t = this.stage.things[id]?.[0]; return t ? { at: t.at, size: t.box.getSize(V()).length() } : null; }

  // ── 시간표 ──
  compile() {
    const { beats, people, late, end } = this.plan, ev = (this.events = []), at = (t, f) => ev.push({ t, f }), times = (this.times = []); let t = 2.6; this.voices = [];
    const act = (a, when, dur) => {
      const b = this.bodies[a.who], k = a.kind, prop = a.prop;
      if (k === 'ring') { at(when, () => { this.ringing = when + 2.6; this.onSound?.('ring'); this.glow(true); at2(when + 2.9, () => this.glow(false)); for (const p of Object.values(this.bodies)) if (this.stage.things.phone) p.cue(HEAR.alive, this.stage.things.phone[0].at); }); at(when + 1.5, () => this.regard(null)); return 1.7; }
      if (!b) return 0; const m = this.mark(a.who), sits = m[3] !== 'stand', G = this.stage.enter, E = !this.def.in && m[0] < 0 && people.length > 1 ? [-G[0], G[1]] : G, away = E[0] < 0 ? -1 : 1; // 밖에서는 자기 쪽으로 오가야 상대 앞을 가리지 않는다
      if (k === 'enter') { at(when, () => { b.group.visible = true; b.seated = false; b.take('stand', 0); b.put(E[0], E[1], -away * Math.PI / 2); const near = sits ? [m[0] + Math.sin(m[2]) * 0.05 + (m[0] > 0 ? 0.1 : -0.1), m[1] + 0.62] : [m[0], m[1]]; b.go(near[0], near[1], m[2], () => { if (sits) this.sit(b, 0.9); }); this.onSound?.('steps', Math.hypot(near[0] - E[0], near[1] - E[1]) / 1.15); }); const secs = Math.hypot(m[0] - E[0], m[1] - E[1]) / 1.15; return Math.min(3.6, secs + (sits ? 1.1 : 0.2)); }
      if (k === 'exit') { at(when, () => { const leave = () => { b.go(E[0] + 1.2 * away, E[1] + 0.4, away * Math.PI / 2, () => { b.group.visible = false; }, 1.25); this.onSound?.('steps', 3); }; if (b.seated) { this.rise(b); at2(when + 0.9, leave); } else leave(); }); return 1.6; }
      if (k === 'standup') { at(when, () => this.rise(b)); return 0.9; } if (k === 'sitdown') { at(when, () => sits && this.sit(b, 0.9)); return 0.9; }
      if (k === 'turn') { at(when, () => { if (!b.seated) b.spin(m[2] + (m[0] < 0 ? -1.9 : 1.9), 1); else b.cue({ face: { browSad: 0.6, lipPress: 0.4 }, body: { yaw: m[0] < 0 ? 34 : -34, pitch: 8, lookY: 8 } }); b.away = true; }); return 0.9; }
      if (k === 'phone') { at(when, () => { b.carry('phone'); b.talking = true; b.take('phone', 0.6); }); at(when + dur + 1.2, () => { b.talking = false; this.settle(b); b.carry(null); }); return 0.9; }
      if (k === 'give' || k === 'hold') { const id = prop || null; if (!id && k === 'hold') return 0.2; at(when, () => { if (id) b.carry(id); b.take(k === 'give' ? 'give' : ['letter', 'papers', 'book', 'photo'].includes(id) ? 'open' : 'hold', 0.6); }); at(when + dur + 1.4, () => { if (this.keep?.(id)) return; this.settle(b); if (k === 'give' || !['bouquet', 'umbrella'].includes(id)) b.carry(this.raining(b), { open: true }); }); return id ? 1.25 : 0.5; }
      if (k === 'drop') { at(when, () => { this.settle(b); b.carry(null); }); return 0.6; } if (k === 'down') { at(when, () => b.cue({ face: { browSad: 0.6, eyeSad: 0.5, lipPress: 0.4 }, body: { pitch: 18, lookY: 14, blink: 0.4 }, quick: 0.7 })); return 0.9; } return k === 'pause' ? 1.5 : 0;
    };
    const at2 = (when, f) => { this.events.push({ t: when, f }); this.events.sort((a, b) => a.t - b.t); };
    beats.forEach((b, i) => {
      const prev = beats[i - 1], voice = b.voice || speech(b.line, b.tone), start = t; let wait = i ? (prev.who === b.who ? 0.55 : 0.28) + (STRONG.test(prev.line.slice(-3)) ? 0.7 : 0) + (/^(…|\.\.\.)/.test(b.line) ? 0.8 : 0) + (['hold', 'swallow', 'low'].includes(b.tone) ? 0.45 : 0) : 0, x = t + (i ? 0.12 : -1.6); if (i === 0 && b.acts.some((a) => a.kind === 'enter')) x = 0.7; for (const a of b.acts) { const d = act(a, x, voice.secs); x += d; } wait = Math.max(wait, x - t); const say = t + wait; times.push({ start, at: say, end: say + voice.secs }); this.voices.push(voice);
      const tone = TONE[b.tone] || TONE.plain, to = b.to || (prev && prev.who !== b.who ? prev.who : people.find((p) => p !== b.who)); at(say - 0.3, () => { const m = this.bodies[b.who]; m.speaking = true; m.cue(b.cue?.say || tone.say, m.away ? null : this.eye(b.who, to, b.tone)); if (!m.hand && !m.away && i % 2 === 0 && ['angry', 'bright', 'happy', 'alive', 'plain'].includes(b.tone) && !m.item) { m.gesture = true; m.take({ ur: [0.2, -0.85, 0.45], fr: [0.1, 0.05, 1] }, 0.5); } }); at(say, () => { this.bodies[b.who].actor.say(voice); this.line = b; this.onLine?.(i); });
      at(say - 0.12, () => { for (const p of people) if (p !== b.who && this.bodies[p].group.visible) this.bodies[p].cue(HEAR[b.tone] || HEAR.plain, this.bodies[p].away ? null : this.eye(p, b.who)); }); at(say + voice.secs, () => { const m = this.bodies[b.who]; m.speaking = false; m.cue(b.cue?.after || tone.after, m.away ? null : this.eye(b.who, to, b.tone)); if (m.gesture) { m.gesture = false; this.settle(m); } }); t = say + voice.secs + (STRONG.test(b.line.slice(-3)) ? 0.35 : 0.1);
    });
    let x = t + 0.6; this.leave = null; for (const a of end) { if (a.kind === 'exit' && a.who) this.leave ||= { at: x, who: a.who }; x += act(a, x, 1); } this.length = Math.max(t + 3.6, x + (this.leave ? 4.2 : 3.4)); ev.sort((a, b) => a.t - b.t); this.cuts = shots.plan(beats, times, this.length, people, (id) => this.stage.things[id] || PROPS[id]?.hand, this.leave); for (const [i, e] of Object.entries(this.plan.edits || {})) if (this.cuts[i]) Object.assign(this.cuts[i], e);
    this.lateOnes = Object.keys(late);
  }
  /** 눈높이가 아니라 상대의 얼굴을 본다. 망설이거나 숨길 때는 말투 쪽에서 눈을 피한다 */
  glow(on) { const p = this.stage.things.phone?.[0]; if (!p) return; if (!this.shine) { this.shine = new T.Mesh(new T.PlaneGeometry(0.066, 0.138), new T.MeshBasicMaterial({ color: '#cfe8ff' })); this.shine.rotation.x = -Math.PI / 2; } this.stage.group.add(this.shine); this.shine.rotation.z = p.turn || 0; this.shine.position.copy(p.at).setY(p.box.max.y + 0.002); this.shine.visible = on; }
  eye(me, to) { const b = this.bodies[to]; return b && b.group.visible ? b.headAt() : null; }
  regard(c) { for (const [n, b] of Object.entries(this.bodies)) { const to = this.plan.people.find((p) => p !== n); b.cue(c || HEAR.plain, this.eye(n, to)); } }
  sit(b, secs) { const m = this.mark(b.name), p = m[4]?.seat ?? PROPS[this.def.chair || 'chair'].seat; b.seat = p; b.seated = true; b.group.position.set(b.group.position.x, 0, b.group.position.z); if (secs) b.go(m[0], m[1], m[2], null, 1.1); else b.put(m[0], m[1], m[2]); b.group.translateZ(0); b.take(m[3] === 'bed' ? 'bed' : this.hasTable() ? 'table' : 'sit', secs); }
  hasTable() { const top = this.def.top || 0; return top > 0.65 && Object.values(this.def.marks)[0][3] === 'sit' && !Object.values(this.def.marks)[0][4]?.free; }
  rise(b) { const m = this.mark(b.name); b.seated = false; b.take('stand', 0.9); b.go(m[0] - Math.sin(m[2]) * -0.02 + (this.hasTable() ? -Math.sin(m[2]) * 0.18 : 0), m[1] + (this.hasTable() ? 0.12 : 0.3), m[2], null, 0.6); this.onSound?.('chair'); }
  settle(b) { b.take(b.seated ? (this.mark(b.name)[3] === 'bed' ? 'bed' : this.hasTable() ? 'table' : 'sit') : this.raining(b) ? 'umbrella' : 'stand', 0.6); }
  raining(b) { return !this.def.in && this.plan.weather === 'rain' && !b.seated && this.plan.place !== 'tent' ? 'umbrella' : null; }

  // ── 돌리기 ──
  /** 처음부터 또는 어떤 대사부터 다시 선다. 연기는 앞에서부터 이어지는 것이라 그 자리의 모습을 만들어 놓고 시작한다 */
  seek(t) {
    this.t = 0; this.next = 0; this.line = null; if (this.shine) this.shine.visible = false; this.view = null; this.ringing = 0; this.compile(); const { people, late } = this.plan;
    people.forEach((n, i) => { const b = this.bodies[n], m = this.mark(n); b.actor.reset(); b.away = b.talking = b.gesture = b.speaking = b.stroll = false; b.path = null; b.seated = false; b.carry(null); b.fromLow = 0; b.group.visible = !(n in late); b.onLayer(0); if (m[3] === 'stand') { b.take('stand', 0); b.put(m[0], m[1], m[2]); const u = this.raining(b); if (u) { b.carry(u, { open: true, c: ['#c9473a', '#3f6675', '#d9a94e', '#6f8d6a'][i % 4] }); b.take('umbrella', 0); } } else this.sit(b, 0); b.group.updateMatrixWorld(true); });
    for (const b of this.crowd) { const [x, z, ry, pose, o] = b.mark; b.actor.reset(); b.path = null; b.carry(null); b.fromLow = 0; b.group.visible = true; b.put(x, z, ry); b.stroll = pose === 'walk'; b.seat = o?.seat ?? PROPS[this.def.chair || 'chair'].seat; b.take(pose === 'sit' ? 'table' : 'stand', 0); if (o?.role && ['점원', '주인'].includes(o.role)) b.take({ ...POSES.stand, ...POSES.clerk }, 0); if (!b.stroll && this.raining(b)) { b.carry('umbrella', { open: true, c: '#4c5a7c' }); b.take('umbrella', 0); } b.actor.cue({ face: { mouthSmile: 0.2 }, body: { yaw: (x * 37) % 24, pitch: 6 } }); b.onLayer(Math.abs(x) < 1.4 && z > -1.3 ? 0 : FAR); }
    for (const b of [...Object.values(this.bodies), ...this.crowd]) { b.group.updateMatrixWorld(true); b.actor.vrm.springBoneManager?.reset(); } this.regard(null); for (const b of [...Object.values(this.bodies), ...this.crowd]) { b.actor.quick = 40; for (let i = 0; i < 24; i++) b.step(1 / 24); b.actor.quick = 1; }
    if (t > 0) { const all = [...Object.values(this.bodies)], from = Math.max(0, t - 1.6); for (let i = 0; this.events[i]?.t <= from; i++) { this.t = this.events[i].t; const quiet = this.onSound; this.onSound = null; this.events[i].f(); this.onSound = quiet; this.next = i + 1; for (const b of all) { let n = 0; while (b.path && n++ < 400) b.step(1 / 15); b.blend = 1; } } this.t = from; const quiet = this.onSound; this.onSound = null; while (this.t < t) this.advance(1 / 24); this.onSound = quiet; } this.dirty = true;
  }
  advance(dt) { this.t += dt; while (this.events[this.next] && this.events[this.next].t <= this.t) this.events[this.next++].f(); for (const b of Object.values(this.bodies)) if (b.group.visible) b.step(dt); this.stage.step(this.t); }
  step(dt) { if (this.t >= this.length) return false; while (dt > 0) { this.advance(Math.min(dt, 1 / 30)); dt -= 1 / 30; } this.odd = !this.odd; for (const b of this.crowd) b.step(1 / 40); return true; }
  cutAt(t = this.t) { let i = 0; while (this.cuts[i + 1] && this.cuts[i + 1].at <= t + 0.001) i++; return i; }
  /** 지금 순간의 카메라 */
  camera(only = null) {
    const i = only ?? this.cutAt(), c = this.cuts[i]; if (!this.view || this.view.i !== i || this.view.key !== JSON.stringify([c.type, c.who, c.to, c.adj])) this.view = { i, key: JSON.stringify([c.type, c.who, c.to, c.adj]), v: shots.solve(c, this) }; const end = this.cuts[i + 1]?.at ?? this.length; return shots.moved(this.view.v, c.move, T.MathUtils.clamp((this.t - c.at) / Math.max(1, end - c.at), 0, 1), this.t);
  }
  get caption() { const i = this.times.findIndex((x) => this.t >= x.at - 0.02 && this.t < x.end + 0.35); return i < 0 ? '' : this.plan.beats[i].line; }
  /** 어둠에서 열리고 어둠으로 닫힌다 */
  get fade() { return Math.min(1, this.t / 1.1, Math.max(0, (this.length - this.t) / 1.6)); }
}
