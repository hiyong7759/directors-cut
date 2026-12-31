// 배우를 세트에 세운다. 자리 이동과 손에 든 물건, 상대를 보는 것은 여기서, 자세와 얼굴 연기는 배우(toon-actor)가 맡는다
import * as T from 'three';
import { CAST, load, fetchAll } from 'toon-actor/cast.js';
import { Kit } from './kit.js';
import { PROPS } from './props.js';
import { extraCrowd } from './more.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Q = () => new T.Quaternion(), ease = (x) => T.MathUtils.smootherstep(x, 0, 1);
// 배우가 가진 자세에 없는 손 자리. 오른손 기준이고 왼손은 저절로 뒤집힌다
const HAND = {
  umbrella: ['chest', [-0.2, 0.0, 0.17], [0.5, 0.35, 0.8], [1, 0.1, -0.3], [-0.6, -1, -0.3]],
  pocket: ['hips', [-0.19, 0.03, 0.05], [0.25, -1, 0.15], [1, 0.1, -0.2], [-0.8, -0.3, -0.9]], up: ['chest', [-0.33, 0.17, 0.13], [-0.05, 1, 0.05], [0, -0.05, 1], [-1, -0.6, -0.1], true],
  keep: ['hips', [-0.1, 0.2, 0.23], [0.8, 0.1, 0.55], [0.5, 0, -0.85], [-0.8, -1, -0.3]], talk: ['chest', [-0.2, -0.1, 0.3], [-0.1, 0.25, 1], [0.55, 0.8, 0.1], [-0.8, -1, -0.2], true], clerk: ['hips', [-0.13, 0.13, 0.26], [0.6, -0.05, 0.8], [0.1, -1, 0], [-1, -0.5, -0.4], true], lap: ['hips', [-0.07, 0.13, 0.24], [0.6, -0.1, 0.8], [0.1, -1, 0], [-1, -0.6, -0.5], true],
};
const GRIPS = { phone: 'phone', letter: 'flat', papers: 'flat', book: 'flat', photo: 'flat', money: 'flat', bankbook: 'flat', bouquet: 'stem', coffee: 'cup', papercup: 'cup', beer: 'cup', soju: 'cup', wine: 'cup', bag: 'bag', riceball: 'small', tissue: 'flat' }, FLAT = ['flat', 'phone'];
fetchAll();
export const ROSTER = CAST.map((c) => ({ ...c, sex: c.sex === 'f' ? '여' : '남' }));
/** 장소마다 뒤에 서 있을 법한 사람 */
const CROWD = { classroom: ['schoolgirl', 'schoolboy'], library: ['schoolgirl', 'guest', 'passerby'], office: ['office', 'clerk', 'boss'], police: ['police', 'detective', 'heavy'], hospital: ['nurse', 'doctor'], cafe: ['barista', 'passerby', 'guest', 'clerk'], store: ['guest', 'courier', 'schoolgirl'], tent: ['auntie', 'office', 'boss'], bar: ['guest', 'heavy', 'passerby'], restaurant: ['auntie', 'boss', 'mother'], funeral: ['mother', 'boss', 'office'], park: ['grandpa', 'child', 'passerby'], alley: ['courier', 'grandma'], street: ['passerby', 'office', 'courier', 'mother'], busstop: ['schoolboy', 'passerby', 'clerk'], station: ['courier', 'passerby', 'office'], beach: ['guest', 'passerby'], ...extraCrowd }, ROLE = { 주인: ['auntie'], 점원: ['barista'], 간호사: ['nurse'] };
export function crowdFor(place, marks, taken) { const used = new Set(taken), base = [...(CROWD[place] || []), 'passerby', 'guest', 'clerk', 'office', 'mother', 'grandpa', 'courier']; return marks.map((mark) => { const id = [...(ROLE[mark[4]?.role] || []), ...base].find((x) => !used.has(x)); if (id) used.add(id); return id && { id, mark }; }).filter(Boolean); }

export class Body {
  static async make(name, who, onBytes, light = false, outfit = null, role = null) { return new Body(name, who, await load(who.id, onBytes, { light, outfit, role })); }
  constructor(name, who, actor) {
    Object.assign(this, { name, who, actor, group: new T.Group(), pose: 'stand', walking: false, hand: null, seat: 0.47, top: 0.74, legs: 0 }); this.group.add(actor.root); this.sign = actor.front;
    if (actor.overlays[0]) actor.overlays[0].visible = false; // 눈썹 둘레를 옅게 하는 덧칠. 이 화면은 빛을 더해 그려서 짙은 머리 위에 허옇게 뜬다
    const move = actor.move.bind(actor); actor.move = (dt) => { move(dt); if (this.pose === 'bed') this.stretch(); };
  }
  /** 침대에서는 다리를 앞으로 뻗는다 */
  stretch() { for (const side of ['left', 'right']) { const d = side === 'left' ? 1 : -1, q = Q().setFromUnitVectors(V(0, -1, 0), V(0.09 * d * this.sign, 0.02, this.sign).normalize()); this.actor.bone(`${side}UpperLeg`).quaternion.copy(q); this.actor.bone(`${side}LowerLeg`).quaternion.identity(); this.actor.bone(`${side}Foot`).quaternion.identity(); } }
  /** 두 사람 사이의 한 점으로 손을 뻗는다 */
  toMeet() { const c = this.actor.bone('chest'), r = this.actor.root, n = this.actor.vrm.humanoid.normalizedHumanBonesRoot; n.updateWorldMatrix(true, true); const own = r.quaternion.clone().multiply(n.quaternion), way = c.getWorldQuaternion(Q()).multiply(own.invert()), at = this.meet.clone().sub(c.getWorldPosition(V())).applyQuaternion(way.invert()).divideScalar(r.getWorldScale(V()).x); at.x -= 0.05; if (this.left) at.x *= -1; return { from: c, at, finger: V(0.15, 0.08, 1), palm: FLAT.includes(GRIPS[this.item || this.expect]) ? V(0.25, 1, -0.05) : V(1, 0.1, 0), pole: V(-0.7, -1, -0.2) }; }
  spot(name) { if (name === 'pass') return this.toMeet(); const [from, at, finger, palm, pole, open] = HAND[name]; return { from: this.actor.bone(from), at: V(...at), finger: V(...finger), palm: V(...palm), pole: V(...pole), open }; }
  /** 자세를 바꾼다. 바로 바꾸려면 secs를 0으로 준다 */
  take(pose, secs = 0.7) {
    if (['hold', 'keep'].includes(pose) && GRIPS[this.item] === 'flat') pose = 'small'; else if (['hold', 'keep', 'small'].includes(pose) && GRIPS[this.item] === 'small') pose = 'bite'; /* 봉투나 통장은 손바닥에 뉘어 든다. 세우면 판자를 든 것 같다 */ this.pose = pose; const a = this.actor, b = a.body, low = b.drop, sit = this.seated, base = { seat: this.seat, table: this.top }, own = { umbrella: 1, pass: 1, keep: 1, talk: 1, pocket: 1, up: 1, clerk: 1, bed: 1 }[pose];
    if (this.walking) a.pose('walk', { pace: this.speed }); else if (!own) a.pose(pose, { ...base, sit: sit || pose === 'sit' || pose === 'table' }); else a.pose(sit ? (this.top && pose !== 'bed' ? 'table' : 'sit') : 'stand', { ...base, sit });
    if (own) { if (pose === 'clerk' || pose === 'up') b.right_ = b.left_ = this.spot(pose); else if (pose === 'bed') b.right_ = b.left_ = this.spot('lap'); else b[this.left ? 'left_' : 'right_'] = this.spot(pose); }
    if (!b.toSit && b.sit > 0.01) b.drop = low; // 일어서는 동안에는 앉은 높이에서 서서히 올라온다. 바로 바꾸면 한순간에 솟아 머리카락이 튄다
    if (!secs) { b.sit = b.toSit; b.walk = b.toWalk; for (const s of ['left', 'right']) { b[s] = b[`${s}_`] ? 1 : 0; if (b[`${s}_`]) b[`${s}Last`] = b[`${s}_`]; } }
  }
  put(x, z, ry) { this.group.position.set(x, 0, z); this.group.rotation.y = ry; this.path = null; this.walking = false; }
  /** 걸어간다. 끝나면 then을 부른다 */
  go(x, z, ry, then, haste = 1) { const p = this.group.position, far = Math.hypot(x - p.x, z - p.z), walk = far > 0.45; this.speed = this.actor.pace * haste; this.path = { from: p.clone(), to: V(x, 0, z), secs: Math.max(0.5, far / this.speed), t: 0, ry, start: this.group.rotation.y, dir: walk ? Math.atan2(x - p.x, z - p.z) : null, then }; if (walk) { this.walking = true; this.take(this.pose); } return this.path.secs; }
  /** 여러 점을 이어서 걷는다 */
  walk(path, ry, then, haste = 1) { const [p, ...rest] = path; if (!rest.length) return this.go(p[0], p[1], ry, then, haste); this.go(p[0], p[1], null, () => this.walk(rest, ry, then, haste), haste); }
  spin(ry, secs = 0.8) { this.path = { from: this.group.position.clone(), to: this.group.position.clone(), secs, t: 0, ry, start: this.group.rotation.y, dir: null }; }
  /** 손에 물건을 쥐여 준다. 없애려면 null */
  carry(id, opt = {}) {
    if (this.hand) { this.hand.removeFromParent(); this.hand.traverse((o) => o.geometry?.dispose()); this.hand = null; } this.item = id; this.expect = null; if (!id) this.actor.clasp(null); this.left = id === 'umbrella' && this.group.position.x < 0; // 우산대가 얼굴을 가리지 않게 카메라에서 먼 손에 든다
    if (!id || !PROPS[id]) return; const k = new Kit(), g = new T.Group(); k.layer = this.layer ?? 0; PROPS[id].make(k, opt); k.build(g); g.traverse((o) => { if (o.isMesh) { o.layers.set(this.layer ?? 0); o.castShadow = true; } }); this.hand = g; this.group.add(g); g.userData.id = id; this.slip = opt.from ? { from: opt.from, t: 0 } : null; this.grasp();
  }
  /** 물건에 맞게 손가락을 굽힌다. 우산처럼 정해 둔 것이 없는 물건은 손바닥 자리에 세워 둔다 */
  grasp() { const k = this.item === 'phone' && this.talking ? 'call' : GRIPS[this.item]; this.actor.clasp(k || null, this.left ? 'left' : 'right'); }
  hold() { // 손바닥 자리를 따라가되 물건은 똑바로 세운다
    if (!this.hand) return; const s = this.left ? 'left' : 'right', b = this.actor.hand(s), t = this.actor.vrm.humanoid.getRawBoneNode(`${s}MiddleProximal`) || b, id = this.hand.userData.id, own = this.actor.grasp(), p = b.getWorldPosition(V()).lerp(t.getWorldPosition(V()), 0.8); this.group.worldToLocal(p); const R = this.hand.rotation; R.set(0, 0, 0);
    if (own) { p.copy(own.position); this.hand.quaternion.copy(own.quaternion); } else if (id === 'phone') { this.talking ? R.set(1.35, 0.15, -1.45) : R.set(1.0, 0, 0); this.talking ? (p.x += 0.035) : (p.y += 0.03); p.z += 0.02; } else if (id === 'umbrella') { R.set(-0.05, 0, this.left ? -0.1 : 0.1); p.y += 0.06; } else if (id === 'bouquet') { R.set(0.95, 0, 0.2); p.y += 0.015; p.z -= 0.03; } else if (id === 'riceball') { R.set(0, -this.group.rotation.y * 0.85, 0); p.y += 0.012; p.z += 0.035; } else if (['letter', 'papers', 'book', 'photo', 'money', 'tissue'].includes(id)) { R.set(id === 'photo' ? 0.2 : 0.85, 0, 0); p.y += 0.02; p.z += 0.05; p.x += 0.05; } else { p.y -= 0.03; p.z += 0.03; p.x += 0.02; }
    if (this.slip) { const k = Math.min(1, (this.slip.t += 1 / 40) / 0.35); p.copy(this.group.worldToLocal(this.slip.from.clone()).lerp(p, ease(k))); if (k === 1) this.slip = null; }
    this.hand.position.copy(p);
  }
  headAt(out = V()) { return this.actor.vrm.humanoid.getRawBoneNode('head').getWorldPosition(out).add(V(0, 0.045, 0)); }
  /** 상대를 보게 고개와 눈을 돌린다. 몸을 튼 만큼 말투에 적힌 각도에 더한다 */
  cue(c, at = null) { this.last = c; this.look = at; this.apply(); }
  /** 상대 얼굴이 몸 정면에서 몇 도에 있는지 */
  toward(to) { return () => { if (this.away || !to?.group.visible) return { yaw: 0, pitch: 0 }; const h = this.headAt(), p = to.headAt(), a = Math.atan2(p.x - h.x, p.z - h.z) - this.group.rotation.y; return { yaw: T.MathUtils.clamp(T.MathUtils.radToDeg(Math.atan2(Math.sin(a), Math.cos(a))), -82, 82), pitch: T.MathUtils.clamp(T.MathUtils.radToDeg(Math.atan2(h.y - p.y, Math.hypot(p.x - h.x, p.z - h.z))), -30, 34) }; }; }
  /** 연기 시간표를 맡긴다. wait는 목소리가 나오기까지 남은 초 */
  play(score, to, wait, voice) { this.last = null; this.look = null; this.actor.play(score, { wait, toward: this.toward(to), hold: this.yield ? 'both' : this.hand ? (this.pose === 'open' ? 'both' : this.left ? 'left' : 'right') : null, voice }); }
  apply() { const c = this.last || {}, b = { ...(c.body || {}) }; if (this.look) { const h = this.headAt(), a = Math.atan2(this.look.x - h.x, this.look.z - h.z) - this.group.rotation.y, yaw = T.MathUtils.radToDeg(Math.atan2(Math.sin(a), Math.cos(a))), far = Math.hypot(this.look.x - h.x, this.look.z - h.z), pitch = T.MathUtils.radToDeg(Math.atan2(h.y - this.look.y, far)); b.yaw = T.MathUtils.clamp((b.yaw || 0) + yaw * 0.72, -62, 62); b.lookX = T.MathUtils.clamp((b.lookX || 0) + yaw * 0.2, -26, 26); b.pitch = T.MathUtils.clamp((b.pitch || 0) + pitch * 0.5, -22, 26); b.lookY = T.MathUtils.clamp((b.lookY || 0) + pitch * 0.3, -18, 18); } this.actor.cue({ ...c, body: b }); this.actor.goal.yaw = b.yaw || 0; }
  /** 손짓을 거두고 secs초 동안 손을 비워 둔다. 물건을 주고받을 때 앞서 하던 손짓이 남으면 물건만 허공에 뜬다 */
  calm(secs) { const A = this.actor.arms, t = this.actor.t; for (const s in A.arm) if (A.arm[s].till > t) A.arm[s].till = t; A.rest = Math.max(A.rest || 0, t + secs); this.busy = Math.max(this.busy || 0, secs); }
  /** 뒤에 있는 사람들도 가만히 서 있지 않는다. 둘러보고, 옆 사람과 이야기하고, 진열대를 살핀다 */
  live(dt) {
    if (this.stroll || (this.pause = (this.pause ?? Math.abs(this.group.position.x * 1.7) % 2) - dt) > 0) return; const o = this.mark?.[4] || {}, n = (this.turns = (this.turns || 0) + 1), r = Math.abs(Math.sin(n * 12.9898 + this.group.position.x * 78.233) * 43758.5) % 1; this.pause = 1.6 + r * 2.6; const A = this.actor.arms;
    if (o.chat) { const talk = (n + (o.chat > 0 ? 0 : 1)) % 2; this.actor.cue({ face: talk ? { mouthSmile: 0.45, mouthOpen: 0.25 + r * 0.2, browUp: 0.3 } : { mouthSmile: 0.7, eyeSmile: 0.5 }, body: { yaw: (r - 0.5) * 16, pitch: talk ? 0 : 7, lean: talk ? 3 : 0 }, quick: 1.2 }); if (talk) { A.rest = 0; A.done = {}; A.start({ name: ['펴보이기', '강조', '손내밀기'][n % 3], secs: 0.9, size: 0.9 }, null, 0.4); } }
    else if (o.browse) { this.actor.cue({ face: { browUp: r * 0.3 }, body: { yaw: (r - 0.5) * 60, pitch: 4 + r * 22 }, quick: 0.8 }); if (r > 0.45) { A.rest = 0; A.done = {}; A.start({ name: '손내밀기', secs: 1.4, size: 1 }, null, 0.2); } else if (!this.path) this.spin((this.mark[2] || 0) + (r - 0.25) * 0.9, 0.9); }
    else this.actor.cue({ face: { mouthSmile: 0.15 + r * 0.4 }, body: { yaw: (r - 0.5) * 50, pitch: (r * 7 % 1) * 10 }, quick: 0.7 });
  }
  step(dt) {
    if (this.busy > 0) this.busy -= dt; if (this.actor.part) this.actor.part.hold = this.yield || this.busy > 0 ? 'both' : this.hand ? (this.pose === 'open' ? 'both' : this.left ? 'left' : 'right') : null; const p = this.path;
    if (p) { p.t += dt; const k = Math.min(1, p.t / p.secs), turnTo = (a, b, q) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * ease(Math.min(1, Math.max(0, q))); this.group.position.lerpVectors(p.from, p.to, p.dir === null ? ease(k) : k); if (p.dir === null) this.group.rotation.y = p.ry === null ? p.start : turnTo(p.start, p.ry, k); else { const left = p.ry === null ? 9 : p.secs - p.t; this.group.rotation.y = left < 0.45 ? turnTo(p.dir, p.ry, 1 - left / 0.45) : turnTo(p.start, p.dir, p.t / 0.4); if (left < 0.25 && this.walking) { this.walking = false; this.take(this.pose); } } if (k >= 1) { this.path = null; if (this.walking && p.ry !== null) { this.walking = false; this.take(this.pose); } if (this.look) this.apply(); p.then?.(); } }
    else if (this.stroll) { this.group.position.x += Math.sin(this.group.rotation.y) * dt * this.actor.pace; if (Math.abs(this.group.position.x) > 8) this.group.position.x = -Math.sign(this.group.position.x) * 7.8; }
    this.actor.step(dt); this.hold();
  }
  onLayer(layer) { this.layer = layer; this.group.traverse((o) => { if (o.isMesh) o.layers.set(layer); }); }
}
