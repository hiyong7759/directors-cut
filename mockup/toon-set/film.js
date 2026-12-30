// 한 컷. 촬영 계획을 받아 세트를 짓고, 배우를 세우고, 시간에 맞춰 연기와 동작과 카메라를 돌린다
import * as T from 'three';
import { PLACES, buildPlace, compose } from './place.js';
import { PROPS } from './props.js';
import { FAR, NEAR } from './kit.js';
import { Body, ROSTER, crowdFor } from './bodies.js';
import { HEAR } from './acting.js';
import { improvise } from 'toon-actor/perform.js';
import { outfitFor, daily } from 'toon-actor/cast.js';
import * as shots from './shots.js';
import { lateOnes, atHand, FOOD } from './script.js';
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
const UPHELD = new Set(['riceball', 'bouquet', 'cake', 'gift', 'coffee', 'beer', 'wine', 'soju', 'candle', 'icecream', 'papercup', 'guitar']); // 받은 뒤에도 가슴 앞에 들고 있는 것
/** 대본에 적힌 직업과 장소에 맞는 옷. 이름 앞에 붙은 직업("형사 강지수")도 본다 */
function wearing(plan, name, id) {
  const actor = ROSTER.find((r) => r.id === id), last = name.length > 1 ? name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : null, near = last ? [...plan.text.matchAll(new RegExp(`[^\\n:：.!?]{0,8}${last}`, 'g'))].map((m) => m[0]).filter((t) => new RegExp(`(형사|요리사|셰프|인부|환자|비행사|수사관|소장)[ ,]?[가-힣]?${last}$`).test(t)).join(' ') : '', role = `${name} ${near}`;
  if (plan.place === 'cockpit' || /우주선|우주 정거장/.test(plan.head)) return outfitFor('우주선'); if (plan.place === 'store') return /알바|점원|직원|점장/.test(name) ? outfitFor('편의점') : null; if (plan.place === 'hospital' && (plan.spots?.[0] === name || /환자/.test(name)) && !/의사|간호/.test(name)) return outfitFor('환자');
  const got = outfitFor(role); return got && actor?.roles.some((r) => r.length > 1 && role.includes(r)) ? null : got || daily(id, name, `${plan.head || ''} ${plan.text}`);
}
/** 같은 대사는 늘 같은 값이 나오는 주사위 */
const roll = (text, n = 0) => { let s = 2166136261 ^ n; for (const c of text) s = Math.imul(s ^ c.charCodeAt(0), 16777619) >>> 0; return ((s ^ (s >>> 13)) >>> 0) % 1000 / 1000; };
const SOFT = ['hold', 'cry', 'low', 'truly', 'swallow'], RESTS = { cut: [0, 0.12], quick: [0.14, 0.32], normal: [0.3, 0.6], think: [0.75, 1.2], long: [1.3, 2.3] };
/** 앞 대사가 끝나고 입을 열기까지의 틈. 조감독이 정해 준 것이 없으면 두 대사의 말투로 짐작한다 */
function rest(prev, b, i, beats) {
  const r = roll(prev.line + b.line, i), pick = ([a, z]) => a + (z - a) * r, dots = /^(…|\.\.)/.test(b.line), line = prev.line.trim(); if (RESTS[b.rest]) return pick(RESTS[b.rest]);
  if (prev.who === b.who) return pick([0.5, 1.1]); if (/[—–-]$/.test(line) || (prev.tone === 'angry' && b.tone === 'angry')) return pick(RESTS.cut); if (/^(아니|잠깐|그만|안 돼|됐어|하지 마)/.test(b.line) && !dots) return pick([0.05, 0.25]);
  if (dots) return pick(prev.tone === 'angry' ? [1.4, 2.1] : [0.8, 1.4]); if (b.tone === 'angry') return pick(prev.tone === 'plain' || prev.tone === 'truly' ? [0.9, 1.5] : [0.05, 0.35]); if (prev.tone === 'angry') return pick(SOFT.includes(b.tone) ? [1.2, 2] : [0.5, 1.1]);
  if (b.tone === 'alive') return pick([0.55, 1.2]); if (['cry', 'hold', 'flutter', 'swallow'].includes(b.tone) || /(딸|아들|죽|동생|마지막|사랑|좋아해|미안)/.test(line)) return pick([0.8, 1.5]); if (SOFT.includes(prev.tone)) return pick([0.5, 1.1]); if (/\?$/.test(line)) return pick(b.line.length < 9 ? [0.1, 0.3] : [0.2, 0.6]); return pick([0.15, 0.65]);
}
/** 마지막 대사가 끝난 뒤 머무는 길이 */
const tail = (beats) => { const l = beats.at(-1), r = roll(l.line, 7); return (['cry', 'hold', 'low', 'angry', 'swallow'].includes(l.tone) ? 5 : ['happy', 'bright', 'lie', 'alive'].includes(l.tone) ? 2.7 : ['flutter', 'truly'].includes(l.tone) ? 4 : 3.4) + r * 1.3; };
/** 배우가 들고 나오거나 건네는 물건. 세트에는 놓지 않는다 */
const held = (plan) => { plan.start = atHand(plan.beats); const all = plan.beats.flatMap((b) => b.acts); return [...new Set([...Object.values(plan.start || {}), ...all.filter((a) => (a.kind === 'give' || (a.kind === 'drop' && !a.torn) || (a.kind === 'hold' && !FOOD.has(a.prop))) && a.prop).map((a) => a.prop), ...(all.some((a) => a.kind === 'phone') && !all.some((a) => a.kind === 'ring') ? ['phone'] : [])])].sort(); };

export class Film {
  constructor(world) { this.world = world; this.bodies = {}; this.crowd = []; this.t = 0; this.pool = new Map(); this.loose = []; this.scores = new Map(); }
  /** 세트와 배우를 준비한다. cast는 배역 → 배우 id */
  async load(plan, cast, say = () => {}) {
    const same = this.dressed === JSON.stringify([plan.place, plan.custom, plan.props, plan.people, plan.weather === 'snow', plan.set, plan.season, held(plan)]);
    this.plan = plan; this.cast = cast; if (!same || !this.stage) { say('세트를 짓는 중'); await new Promise((r) => setTimeout(r, 30)); this.stage?.dispose(); const def = { ...dress(plan.custom ? compose(plan.custom) : PLACES[plan.place], plan.set) }; if (plan.bare) def.on = [['coffee', -0.32, 0.12], ['coffee', 0.34, -0.1]]; this.stage = buildPlace(this.world, def, { props: plan.props, held: held(plan), used: KEYS.slice(0, plan.people.length), weather: plan.weather, season: seasonOf(plan, def) }); this.def = def; this.dressed = JSON.stringify([plan.place, plan.custom, plan.props, plan.people, plan.weather === 'snow', plan.set, plan.season, held(plan)]); }
    this.relight(); for (const b of [...Object.values(this.bodies), ...this.crowd]) this.world.remove(b.group); this.bodies = {}; this.crowd = [];
    const want = [...plan.people.map((name) => ({ name, id: cast[name], outfit: wearing(plan, name, cast[name]) })), ...crowdFor(plan.place, this.stage.extras.slice(0, plan.crowd ?? alone(plan)), Object.values(cast)).map((w) => ({ name: '', ...w }))], used = new Set(); let done = 0;
    for (const w of want) { const kind = `${w.id}${w.mark ? '~' : ''}${w.outfit || ''}`, key = [0, 1, 2, 3].map((n) => `${kind}/${n}`).find((k) => !used.has(k)); used.add(key); say(`배우를 부르는 중 ${++done}/${want.length}`); if (!this.pool.has(key)) { await new Promise((r) => setTimeout(r)); this.pool.set(key, await Body.make(w.name, ROSTER.find((r) => r.id === w.id), (n) => say(`배우를 부르는 중 ${done}/${want.length}, ${Math.round(n / 1048576)}MB`), !!w.mark, w.outfit)); } const b = this.pool.get(key); b.name = w.name; w.mark ? this.crowd.push(Object.assign(b, { mark: w.mark })) : (this.bodies[w.name] = b); this.world.add(b.group); }
    this.compile(); this.seek(0);
  }
  relight() { const { time, weather, lamps, mood, golden } = this.plan; this.stage.light({ time, weather, lamps, mood, golden }); this.dirty = true; }
  mark(name) { return this.stage.marks[KEYS[(this.plan.spots || this.plan.people).indexOf(name)]] || this.stage.marks.A; }
  thing(id) { const l = this.loose.findLast((q) => q.id === id); if (l) return { at: l.to.clone(), size: 0.24 }; for (const b of Object.values(this.bodies)) if (b.item === id && b.hand) return { at: b.hand.getWorldPosition(V()).add(V(0, PROPS[id].w * 0.35, 0)), size: Math.max(0.22, Math.hypot(PROPS[id].w, PROPS[id].d) * 1.15) }; const t = this.stage.things[id]?.[0]; return t ? { at: t.at, size: t.box.getSize(V()).length() } : null; }

  // ── 시간표 ──
  compile() {
    const { beats, people, end } = this.plan, late = (this.plan.late = lateOnes(beats)), _ = (this.plan.start = atHand(beats)), ev = (this.events = []), at = (t, f) => ev.push({ t, f }), times = (this.times = []); let t = 2.6; this.voices = []; const up = new Set(this.plan.up || []); for (const b of beats) this.apart = Object.fromEntries((this.plan.up || []).map((n) => [n, 'up'])); // 앉아 있던 사람이 소리치면 일어선다. apart는 제자리에 앉아 있지 않은 사람
    const deeds = (this.deeds = []), calls = {}, seen = (kind, who, from, until, more = {}) => { deeds.push({ kind, who, at: from, until, beat: this.making, ...more }); return until - from; };
    const act = (a, when, dur) => {
      const b = this.bodies[a.who], k = a.kind, prop = a.prop;
      if (k === 'ring') { at(when, () => { this.ringing = when + 2.6; this.onSound?.('ring'); this.glow(true); at2(when + 2.9, () => this.glow(false)); for (const p of Object.values(this.bodies)) if (this.stage.things.phone) p.cue(HEAR.alive, this.stage.things.phone[0].at); }); at(when + 1.5, () => this.regard(null)); return seen(k, null, when, when + 1.7, { prop: 'phone' }); }
      if (!b) return 0; const m = this.mark(a.who), sits = m[3] !== 'stand' && !this.apart[a.who], G = this.stage.enter, E = !this.def.in && m[0] < 0 && people.length > 1 ? [-G[0], G[1]] : G, away = E[0] < 0 ? -1 : 1; // 밖에서는 자기 쪽으로 오가야 상대 앞을 가리지 않는다
      const other = a.to || people.find((p) => p !== a.who), back = () => { if (this.apart[a.who] !== 'turned') return 0; this.apart[a.who] = 'up'; at(when, () => { b.away = false; b.spin(this.facing(a.who), 0.7); }); return 0.55; };
      const foes = people.filter((p) => p !== a.who && !(p in late && late[p] > this.making)).map((p) => { const q = this.mark(p); return [q[0], q[1]]; }), gate = this.stage.door;
      if (k === 'enter') { const near = sits ? [m[0] + Math.sin(m[2]) * 0.05 + (m[0] > 0 ? 0.1 : -0.1), m[1] + 0.55] : [m[0], m[1]], path = this.stage.route?.(E, near, foes) || [near], far = path.reduce(([n, p], q) => [n + Math.hypot(q[0] - p[0], q[1] - p[1]), q], [0, E])[0], w = gate ? 0.4 : 0; if (gate) { at(when, () => { gate.goal = 1; this.onSound?.(gate.slide ? 'slide' : 'door'); }); at(when + 2.4, () => { gate.goal = 0; }); }
        at(when + w, () => { b.group.visible = true; b.seated = false; b.take('stand', 0); if (b.item) this.settle(b); b.put(E[0], E[1], Math.atan2(path[0][0] - E[0], path[0][1] - E[1])); b.walk(path, m[2], () => { if (sits) this.sit(b, 0.9); }); this.onSound?.('steps', far / b.actor.pace); if (this.plan.place === 'store') this.onSound?.('chime'); }); const secs = far / b.actor.pace; return seen(k, a.who, when, when + w + Math.min(4.6, secs + (sits ? 1.1 : 0.2)), { door: !!gate }) - (a.early || 0); }
      if (k === 'exit') { const wait = back(); at(when + wait, () => { const leave = () => { const p = b.group.position, end = gate ? E : [E[0] + 1.2 * away, E[1] + 0.4], path = this.stage.route?.([p.x, p.z], end, foes) || [end], far = path.reduce(([n, a2], q) => [n + Math.hypot(q[0] - a2[0], q[1] - a2[1]), q], [0, [p.x, p.z]])[0] / b.actor.pace / 1.12; b.walk(path, gate ? Math.atan2(E[0], E[1]) : away * Math.PI / 2, () => { b.group.visible = false; if (gate) gate.goal = 0; }, 1.12); this.onSound?.('steps', far); if (gate) at2(this.t + Math.max(0, far - 1), () => { gate.goal = 1; this.onSound?.(gate.slide ? 'slide' : 'door'); }); }; if (b.seated) { this.rise(b); at2(when + 0.9, leave); } else leave(); }); return seen(k, a.who, when, when + 2.2); }
      if (k === 'standup') { if (!sits) return 0; this.apart[a.who] = 'up'; at(when + 0.15, () => this.rise(b)); return seen(k, a.who, when, when + 1.35); }
      if (k === 'sitdown') { if (m[3] === 'stand') return 0; const was = this.apart[a.who] || up.has(a.who); this.apart[a.who] = null; at(when + 0.1, () => this.sit(b, 0.9)); return was ? seen(k, a.who, when, when + 1.3) : 0; }
      // 앉아 있던 사람은 일어나서 돌아선다. 상대에게는 등을, 카메라에는 얼굴을 보인다
      if (k === 'turn') { const seat = m[3] === 'sit' && !this.apart[a.who], w = seat ? 0.85 : 0; this.apart[a.who] = 'turned'; if (seat) at(when, () => this.rise(b)); at(when + w, () => { b.spin(this.facing(a.who, true), 0.95); b.away = true; }); return seen(k, a.who, when, when + w + 1.1); }
      if (k === 'phone') { at(when, () => { b.talking = true; b.carry('phone', { c: '#e4e9ec' }); b.take('call', 0.6); }); calls[a.who] = this.making; return seen(k, a.who, when, when + 0.9); }
      if (((k === 'give' && prop) || k === 'shake') && this.bodies[other]) return this.hand(a.who, other, k === 'shake' ? null : prop, when, at, seen, back, /두 개|하나는/.test(beats[this.making]?.line || ''));
      if (k === 'give' || k === 'hold') { const id = prop; if (!id) return k === 'hold' ? 0.2 : (at(when, () => b.take('offer', 0.6)), at(when + dur + 1.4, () => this.settle(b)), 0.5); at(when, () => { b.carry(id); this.onSound?.('take'); b.take(['letter', 'papers', 'book', 'photo'].includes(id) ? 'open' : 'hold', 0.6); }); return seen(k, a.who, when, when + 1.25, { prop: id }); }
      if (k === 'drop') { const had = prop && PROPS[prop]?.hand && !a.torn, w = had && this.plan.start?.[a.who] === prop ? 0.35 : 0.9; if (!had) { at(when + 0.2, () => { this.onSound?.('put'); b.carry(null); this.settle(b); }); return 0.6; } at(when, () => { if (b.item !== prop) b.carry(prop); b.take('hold', 0.3); }); at(when + w, () => { this.letGo(b, a.fall); if (a.fall) b.cue({ face: { browUp: 0.6, eyeWide: 0.7, mouthOpen: 0.3 }, body: { pitch: 14, lookY: 14 }, quick: 2.5 }); this.settle(b); }); at(when + w + 0.35, () => this.onSound?.('put')); return seen(k, a.who, when, when + w + (a.fall ? 1.5 : 0.7), { prop, fall: a.fall ? when + w + 0.22 : 0 }); }
      if (k === 'down') { at(when, () => b.cue({ face: { browSad: 0.6, eyeSad: 0.5, lipPress: 0.4 }, body: { pitch: 18, lookY: 14, blink: 0.4 }, quick: 0.7 })); return seen(k, a.who, when, when + 1.1); } return k === 'pause' ? 1.5 : 0;
    };
    const at2 = (when, f) => { this.live.push({ t: when, f }); this.live.sort((a, b) => a.t - b.t); };
    beats.forEach((b, i) => {
      const prev = beats[i - 1], next = beats[i + 1], voice = b.voice || speech(b.line, b.tone), start = t; this.making = i; let x = i ? t + 0.15 : 1.0; if (i === 0 && b.acts.some((a) => a.kind === 'enter')) x = 0.7;
      const before = b.acts.filter((a) => !a.during); for (const a of before) x += act(a, x, voice.secs); if (i && this.apart[b.who] === 'turned' && deeds.some((q) => q.kind === 'turn' && q.who === b.who && q.beat < i)) { this.apart[b.who] = 'up'; at(x, () => { this.bodies[b.who].away = false; this.bodies[b.who].spin(this.facing(b.who), 0.7); }); }
      const say = i || before.length ? Math.max(t + (i ? rest(prev, b, i, beats) : 0), x + (before.length ? 0.25 : 0)) : t, end = say + voice.secs; times.push({ start, at: say, end, words: voice.words }); this.voices.push(voice); for (const a of b.acts) if (a.during) act(a, say + 0.3, voice.secs);
      const fury = b.tone === 'angry' && this.mark(b.who)[3] === 'sit' && !this.apart[b.who] && !up.has(b.who) && (/소리|벌떡|버럭|고함/.test(b.note) || (/!/.test(b.line) && i > 2)); if (fury) { this.apart[b.who] = 'up'; at(say - 0.35, () => { if (this.bodies[b.who].seated) this.rise(this.bodies[b.who]); }); seen('fury', b.who, say - 0.35, say + 0.7); }
      if (/손 ?들어|손 들고|꼼짝 마/.test(b.line) && people.length > 1) { const who = b.to || (prev && prev.who !== b.who ? prev.who : people.find((p) => p !== b.who)); at(say + Math.min(1.1, voice.secs * 0.6), () => { const o = this.bodies[who]; if (o.item && PROPS[o.item]?.hand) this.letGo(o, true); o.talking = false; o.yield = true; if (o.actor.part) o.actor.part.hold = 'both'; o.take('up', 0.55); }); }
      // 통화는 상대가 전화를 두고 말할 때까지 이어지고, 끊은 전화는 손에 남는다
      if (b.who in calls && people.length > 1 && !(next && (next.who === b.who || /전화|끊|통화/.test(next.line)))) { delete calls[b.who]; at(end + 0.5, () => this.hangUp(b.who)); } for (const n in calls) if (n !== b.who && i > calls[n]) { delete calls[n]; at(say + voice.secs * 0.7, () => this.hangUp(n)); }
      const to = b.to || (prev && prev.who !== b.who ? prev.who : people.find((p) => p !== b.who)), lead = Math.max(say - 0.75, prev?.who === b.who ? this.times[i - 1].end + 0.05 : 0, i ? 0 : 0.3);
      at(lead, () => this.speak(i, say, to, true)); at(say - 0.05, () => this.speak(i, say, to, false)); at(say, () => { this.line = b; this.onLine?.(i); }); at(end, () => { this.bodies[b.who].speaking = false; }); t = end;
    });
    let x = t + 0.9; this.making = beats.length; this.leave = null; for (const a of end) { if (a.kind === 'exit' && a.who) this.leave ||= { at: x, who: a.who }; x += act(a, x, 1); } this.length = Math.max(t + tail(beats), x + (this.leave ? 4.2 : 3)); const tone = beats.at(-1).tone, soft = { happy: { face: { mouthSmile: 0.55, eyeSmile: 0.4 }, body: { pitch: 3 } }, cry: { face: { browSad: 0.55, lipPress: 0.35, eyeSad: 0.4 }, body: { pitch: 9, lookY: 7 } }, angry: { face: { browSad: 0.25, lipPress: 0.4 }, body: { yaw: 10, pitch: 7, lookX: 9 } } }, kind = ['happy', 'bright', 'truly', 'flutter', 'lie'].includes(tone) ? 'happy' : ['cry', 'hold', 'low', 'swallow'].includes(tone) ? 'cry' : tone === 'angry' ? 'angry' : 'happy'; people.forEach((n, i) => at(t + 1.7 + i * 0.35, () => { const o = this.bodies[n]; if (o.group.visible && !o.yield) o.cue({ ...soft[kind], quick: 0.5 }, this.eye(n, people.find((p) => p !== n))); })); ev.sort((a, b) => a.t - b.t); const own = shots.plan(beats, times, this.length, people, (id) => this.stage.things[id] || PROPS[id]?.hand, this.leave, deeds); this.cuts = this.plan.cuts?.length ? this.lay(this.plan.cuts, own) : own; this.view = null;
    this.lateOnes = Object.keys(late);
  }
  /** 물건을 건넨다. 두 손이 만나는 자리까지 뻗고, 받은 사람이 끝까지 들고 있는다. 탁자를 사이에 두고 멀리 앉았으면 일어나 곁으로 간다 */
  hand(who, to, id, when, at, seen, back, pair = false) {
    const b = this.bodies[who], o = this.bodies[to], m = this.mark(who), q = this.mark(to), far = Math.hypot(m[0] - q[0], m[1] - q[1]) > 1.5, side = m[0] < q[0] ? -1 : 1, sat = m[3] === 'sit' && !this.apart[who]; const out = id && this.plan.start?.[who] !== id && !this.had?.has(`${who}/${id}`), pull = out ? 0.55 : 0, grip = id ? id : 'hand'; let w = back() + pull, read = ['letter', 'papers', 'book', 'photo'].includes(id);
    // 처음 꺼내는 물건은 주머니나 옆에서 손에 쥐고 나온다
    if (id) { if (out) at(when, () => { if (b.item !== id) b.take('pocket', 0.35); }); at(when + pull, () => { if (b.item !== id) { b.carry(id); this.onSound?.('take'); } b.take(UPHELD.has(id) ? 'keep' : 'hold', 0.45); }); } else if (this.mark(to)[3] === 'sit' && !this.apart[to] && !q[4]?.free) { this.apart[to] = 'up'; at(when + 0.35, () => this.rise(o)); }
    if (far && q[4]?.free && !this.apart[to]) { const crowd = this.plan.people.some((p) => p !== who && p !== to && !this.apart[p] && Math.sign(this.mark(p)[0] - q[0]) === side && Math.abs(this.mark(p)[0] - q[0]) < 1.1), d = crowd ? -side : side, x = q[0] + d * 0.62, z = q[1] + 0.3, lane = q[1] + 1.05, from = this.upright(who), path = [[crowd ? q[0] - side * -0.9 : m[0] + side * 0.3, lane], ...(crowd ? [[x + d * 0.1, lane]] : []), [x, z]]; this.apart[who] = 'near'; if (sat) at(when, () => this.rise(b)); w = Math.max(w, sat ? 0.85 : 0); seen('walk', who, when + w, when + w + 2.4, { to });
      at(when + w, () => { b.walk(path, Math.atan2(q[0] - x, q[1] + 0.1 - z), null, 1.2); this.onSound?.('steps', 2); }); let [px, pz] = from; for (const [ax, az] of path) { w += Math.max(0.5, Math.hypot(ax - px, az - pz) / b.actor.pace / 1.2); [px, pz] = [ax, az]; } w += 0.1; } else if (far) { const front = this.apart[to], u = front ? this.upright(to) : q, x = u[0] + side * (front ? 0.78 : 0.5), z = front ? u[1] + 0.14 : Math.min(m[1], q[1]) - 0.62, path = front ? [[x, z]] : [[m[0] + side * 0.45, m[1] - 0.45], [x, z]], from = this.upright(who); this.apart[who] = 'near'; if (sat) at(when, () => { this.rise(b); if (id && !out) b.take('hold', 0.5); }); w = Math.max(w, sat ? 0.85 : 0);
      at(when + w, () => { b.walk(path, Math.atan2(u[0] - x, u[1] - z), null, 1.15); this.onSound?.('steps', 1.6); }); let [px, pz] = from; for (const [ax, az] of path) { w += Math.max(0.5, Math.hypot(ax - px, az - pz) / b.actor.pace / 1.15); [px, pz] = [ax, az]; } w += 0.1; } else w = Math.max(w, 0.3);
    const t = when + w, meet = () => { const h = b.headAt(), g = o.headAt(), y = Math.min(h.y, g.y) - 0.34, v = h.lerp(g, 0.5); if (!far && !o.seated && !b.seated) v.z += 0.06; return v.setY(Math.max(y, b.top && !far ? b.top + 0.12 : 0)); };
    at(t, () => { b.meet = o.meet = meet(); b.take('pass', 0.6); }); at(t + 0.4, () => o.take('pass', 0.6)); if (!id) { for (let i = 1; i < 16; i++) at(t + 0.75 + i * 0.06, () => { b.meet = o.meet = meet().add(V(0, Math.sin(i * 1.05) * 0.022, 0)); b.take('pass', 0.3); o.take('pass', 0.3); }); at(t + 1.95, () => { this.settle(b); this.settle(o); }); return seen('shake', who, t - (far ? 0.6 : 0.3), t + 2.1, { to }) + w - (far ? 0.6 : 0.3); }
    at(t + 1.15, () => { if (!o.group.visible) return; const from = b.hand?.getWorldPosition(V()); o.carry(id, { from }); b.carry(pair ? id : this.raining(b), pair ? {} : { open: true }); this.onSound?.('take'); }); at(t + 1.55, () => { this.settle(b); o.take(read ? 'open' : UPHELD.has(id) ? 'keep' : 'hold', 0.6); }); at(t + 6, () => { if (o.item === id && o.pose !== 'pass') this.settle(o); });
    return seen('give', who, t - (far ? 0.6 : 0.3), t + 1.9, { to, prop: id }) + w - (far ? 0.6 : 0.3);
  }
  /** 손에서 물건을 놓는다. fall이면 떨어져 구르고, 아니면 앞에 내려놓는다 */
  letGo(b, fall) {
    const g = b.hand, id = b.item; if (!g) return; b.group.updateMatrixWorld(true); const from = g.getWorldPosition(V()), q = g.getWorldQuaternion(new T.Quaternion()), ry = b.group.rotation.y, desk = this.hasTable() && (b.seated || !fall), y = desk ? this.def.top : b.seated && !fall ? b.seat : 0, on = fall ? 0.16 : 0.1, to = V(from.x + Math.sin(ry) * on, y, from.z + Math.cos(ry) * on);
    g.removeFromParent(); b.hand = null; b.item = null; b.actor.clasp(null); this.world.add(g); const tall = new T.Box3().setFromObject(g).getSize(V()); if (fall) to.y += Math.min(tall.x, tall.z) * 0.42;
    this.loose.push({ id, g, from, q, to, at: this.t, secs: fall ? Math.sqrt(2 * Math.max(0.05, from.y - to.y) / 9.8) + 0.04 : 0.45, fall, end: new T.Quaternion().setFromEuler(fall ? new T.Euler(0, ry + 0.7, Math.PI / 2 * 0.98) : new T.Euler(0, ry, 0)) });
    if (fall && ['coffee', 'papercup', 'beer', 'wine', 'soju'].includes(id)) { const pool = new T.Mesh(new T.CircleGeometry(0.11, 24), new T.MeshBasicMaterial({ color: '#4a2c1a', transparent: true, opacity: 0.72, depthWrite: false })); pool.rotation.x = -Math.PI / 2; pool.scale.setScalar(0.01); pool.position.set(to.x + Math.sin(ry + 0.7) * -0.06, y + 0.004, to.z + 0.07); pool.layers.set(2); this.world.add(pool); this.loose.at(-1).pool = pool; }
  }
  tumble() { for (const l of this.loose) { const s = this.t - l.at, k = T.MathUtils.clamp(s / l.secs, 0, 1), roll = l.fall ? T.MathUtils.smoothstep(s, l.secs, l.secs + 0.5) : 0; l.g.position.lerpVectors(l.from, l.to, k); l.g.position.y = T.MathUtils.lerp(l.from.y, l.to.y, l.fall ? k * k : T.MathUtils.smootherstep(k, 0, 1)) + (l.fall ? Math.abs(Math.sin(roll * Math.PI)) * 0.018 : 0); l.g.quaternion.slerpQuaternions(l.q, l.end, k); if (l.fall) { l.g.position.x += roll * 0.05; l.g.rotateY(roll * 0.8); } if (l.pool) l.pool.scale.setScalar(Math.max(0.01, T.MathUtils.smoothstep(s, l.secs, l.secs + 1.3))); } }
  sweep() { for (const l of this.loose) { l.g.removeFromParent(); l.g.traverse((o) => o.geometry?.dispose()); if (l.pool) { l.pool.removeFromParent(); l.pool.geometry.dispose(); } } this.loose = []; }
  hangUp(n) { const b = this.bodies[n]; b.talking = false; b.grasp(); this.settle(b); }
  /** 일어선 사람이 보는 쪽. turned면 상대를 등지고 카메라 쪽으로 돌아선다 */
  facing(n, turned = false) { const [x, , ry] = this.upright(n), o = this.plan.people.find((p) => p !== n), side = o ? Math.sign(this.mark(n)[0] - this.mark(o)[0]) || 1 : x < 0 ? -1 : 1; return turned ? side * 0.62 : ry; }
  /** 대사 하나의 연기 시간표. AI가 고른 연기가 있으면 그것을, 없으면 말투와 목소리로 짠다 */
  score(i) { const b = this.plan.beats[i], voice = this.voices[i], key = [b.line, b.tone, b.note, i]; let c = this.scores.get(b.id); if (!c || c.voice !== voice || c.choice !== b.choice || c.key !== key.join()) this.scores.set(b.id, (c = { voice, choice: b.choice, key: key.join(), ...improvise({ line: b.line, tone: b.tone, note: b.note, voice, seated: this.bodies[b.who].seated }, b.choice || null) })); return c; }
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
  sit(b, secs) { const m = this.mark(b.name), p = m[4]?.seat ?? PROPS[this.def.chair || 'chair'].seat; b.seat = p; b.seated = true; b.top = this.hasTable() ? this.def.top : 0; if (secs) this.onSound?.(m[4]?.free ? 'cloth' : 'chair'); b.away = false; b.group.position.set(b.group.position.x, 0, b.group.position.z); if (secs) b.go(m[0], m[1], m[2], null, 0.6); else b.put(m[0], m[1], m[2]); b.take(UPHELD.has(b.item) ? 'keep' : m[3] === 'bed' ? 'bed' : this.hasTable() ? 'table' : 'sit', secs); }
  hasTable() { const top = this.def.top || 0; return top > 0.65 && Object.values(this.def.marks)[0][3] === 'sit' && !Object.values(this.def.marks)[0][4]?.free; }
  rise(b) { const m = this.mark(b.name); b.seated = false; b.take('stand', 0.9); b.go(...this.upright(b.name), null, 0.6); this.onSound?.(this.mark(b.name)[4]?.free ? 'cloth' : 'chair'); }
  /** 일어선 자리. 나란히 앉았던 사람은 상대 쪽으로 몸을 튼다 */
  upright(n) { const m = this.mark(n), t = this.hasTable(), o = this.plan.people.find((p) => p !== n), q = o && this.mark(o), side = q && !t && Math.cos(m[2]) > 0.8; return [m[0] + (t ? -Math.sin(m[2]) * 0.18 : side ? (m[0] > q[0] ? 0.16 : -0.16) : 0), m[1] + (t ? 0.44 : 0.34), side ? (m[0] > q[0] ? -1 : 1) * 0.95 : m[2]]; }
  settle(b) { if (b.yield) return b.take('up', 0.5); if (UPHELD.has(b.item)) return b.take('keep', 0.6); b.take(b.seated ? (this.mark(b.name)[3] === 'bed' ? 'bed' : this.hasTable() ? 'table' : 'sit') : this.raining(b) ? 'umbrella' : 'stand', 0.6); }
  raining(b) { return !this.def.in && this.plan.weather === 'rain' && !b.seated && this.plan.place !== 'tent' ? 'umbrella' : null; }

  // ── 돌리기 ──
  /** 처음부터 또는 어떤 대사부터 다시 선다. 연기는 앞에서부터 이어지는 것이라 그 자리의 모습을 만들어 놓고 시작한다 */
  seek(t) {
    this.sweep(); this.t = 0; this.next = 0; this.live = []; this.now = {}; this.clock = 0; this.line = null; if (this.shine) this.shine.visible = false; if (this.stage.door) this.stage.door.goal = this.stage.door.open = 0; this.view = null; this.ringing = 0; this.compile(); const { people, late } = this.plan;
    people.forEach((n, i) => { const b = this.bodies[n], m = this.mark(n); b.actor.reset(); b.yield = b.away = b.talking = b.gesture = b.speaking = b.stroll = false; b.path = null; b.seated = false; b.carry(this.plan.start?.[n] || null); b.group.visible = !(n in late); b.onLayer(0); if (m[3] === 'stand') { b.take(UPHELD.has(b.item) ? 'keep' : 'stand', 0); b.put(m[0], m[1], m[2]); const u = this.raining(b); if (u && !b.item) { b.carry(u, { open: true, c: ['#c9473a', '#3f6675', '#d9a94e', '#6f8d6a'][i % 4] }); b.take('umbrella', 0); } } else if (this.plan.up?.includes(n)) { b.take(UPHELD.has(b.item) ? 'keep' : 'stand', 0); const [x, z, ry] = this.upright(n); b.put(x, z, ry); } else this.sit(b, 0); b.group.updateMatrixWorld(true); });
    for (const b of this.crowd) { const [x, z, ry, pose, o] = b.mark; b.actor.reset(); b.path = null; b.carry(null); b.group.visible = true; b.put(x, z, ry); b.stroll = pose === 'walk'; b.seat = o?.seat ?? PROPS[this.def.chair || 'chair'].seat; b.seated = pose === 'sit'; b.top = b.seated && !o?.free ? this.def.top || 0 : 0; b.walking = b.stroll; b.speed = b.actor.pace; b.take(b.seated ? (b.top ? 'table' : 'sit') : ['점원', '주인'].includes(o?.role) ? 'clerk' : Math.round(x * 10) % 3 ? 'stand' : 'folded', 0); if (!b.stroll && this.raining(b)) { b.carry('umbrella', { open: true, c: '#4c5a7c' }); b.take('umbrella', 0); } b.actor.cue({ face: { mouthSmile: 0.2 }, body: { yaw: (x * 37) % 24, pitch: 6 } }); b.onLayer(Math.abs(x) < 1.4 && z > -1.3 ? 0 : FAR); }
    for (const b of [...Object.values(this.bodies), ...this.crowd]) { b.group.updateMatrixWorld(true); b.actor.vrm.springBoneManager?.reset(); } this.regard(null); for (const b of [...Object.values(this.bodies), ...this.crowd]) { b.actor.quick = 40; for (let i = 0; i < 24; i++) b.step(1 / 24); b.actor.quick = 1; }
    if (t > 0) { const all = [...Object.values(this.bodies)], from = Math.max(0, t - 1.6); for (let e; (e = this.due(from)); ) { this.t = e.t; const quiet = this.onSound; this.onSound = null; e.f(); this.onSound = quiet; for (const b of all) { let n = 0; while (b.path && n++ < 400) b.step(1 / 15); b.take(b.pose, 0); } } this.t = from; for (const [n, o] of Object.entries(this.now)) if (o.zero > from - 12 && this.bodies[n]?.actor.part) this.bodies[n].play(o.part, this.bodies[o.other], o.zero - from, o.voice); const quiet = this.onSound; this.onSound = null; const line = this.onLine; this.onLine = null; while (this.t < t) this.advance(1 / 24); this.onSound = quiet; this.onLine = line; } this.dirty = true;
  }
  /** 때가 된 일 하나. live는 연기하는 도중에 생긴 일(걸어가 앉기 등)이라 시간표를 다시 짜도 남는다 */
  due(t) { const a = this.events[this.next], b = this.live[0]; if (b && b.t <= t && (!a || b.t <= a.t)) return this.live.shift(); if (a && a.t <= t) { this.next++; return a; } return null; }
  advance(dt) { this.t += dt; for (let e; (e = this.due(this.t)); ) e.f(); this.breathe(dt); }
  breathe(dt) { this.clock += dt; this.tumble(); for (const b of Object.values(this.bodies)) if (b.group.visible) b.step(dt); this.stage.step(this.clock, dt); }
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
