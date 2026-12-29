// 배우를 세트에 세운다. 서고, 앉고, 걷고, 물건을 드는 몸짓과 자리 이동은 여기서, 얼굴 연기는 배우(toon-actor)가 맡는다
import * as T from 'three';
import { Actor, LOOKS } from 'toon-actor/actor.js';
import { Kit, FAR } from './kit.js';
import { PROPS } from './props.js';

// 팔다리가 향하는 쪽 [바깥, 위, 앞]. u 위팔, f 아래팔, t 허벅지, s 종아리. 오른손만 다르면 ur, fr로 적는다
const ARMS = { u: [0.3, -1, 0.03], f: [0.1, -1, 0.16] }, LEGS = { t: [0.05, -1, 0.0], s: [0.02, -1, -0.03] }, SEATED = { t: [0.12, -0.06, 1], s: [0.03, -1, 0.02] };
export const POSES = {
  stand: { ...ARMS, ...LEGS }, sit: { ...SEATED, u: [0.2, -1, 0.26], f: [-0.32, -0.42, 0.85] }, table: { ...SEATED, u: [0.24, -0.9, 0.42], f: [-0.3, -0.16, 1] }, bed: { t: [0.09, 0.02, 1], s: [0.02, -0.03, 1], u: [0.22, -1, 0.3], f: [-0.4, -0.25, 0.85], back: -0.07 },
  umbrella: { ur: [0.3, -1, 0.12], fr: [0.12, 0.75, 0.6] }, hold: { ur: [0.18, -1, 0.22], fr: [-0.16, 0.42, 0.9] }, give: { ur: [0.05, -0.5, 0.8], fr: [-0.14, 0.12, 1] }, open: { ur: [0.12, -1, 0.3], fr: [-0.2, 0.75, 0.6] }, phone: { ur: [0.42, -0.85, 0.4], fr: [-0.32, 1, 0.12] }, clerk: { u: [0.24, -0.95, 0.3], f: [-0.35, -0.1, 0.95] },
};
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Q = () => new T.Quaternion(), ease = (x) => T.MathUtils.smootherstep(x, 0, 1);
const seeds = new Map();
async function file(url, onBytes) { if (!seeds.has(url)) seeds.set(url, (async () => { const r = await fetch(url); if (!r.ok) throw new Error(`배우 파일을 읽지 못했습니다 (${r.status})`); const parts = [], reader = r.body.getReader(); let got = 0; for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onBytes?.(got); } return URL.createObjectURL(new Blob(parts)); })().catch((e) => { seeds.delete(url); throw e; })); return seeds.get(url); }

export const ROSTER = [{ id: 'woman', name: '여자 배우', sex: '여', load: (n) => fetchActor('woman', n) }, { id: 'man', name: '남자 배우', sex: '남', load: (n) => fetchActor('man', n) }];
async function fetchActor(id, onBytes) { return Actor.load(await file(import.meta.resolve(`toon-actor/actors/${id}.glb`), onBytes), null, LOOKS[id]); }

export class Body {
  static async make(name, who, onBytes) { return new Body(name, who, await who.load(onBytes)); }
  constructor(name, who, actor) {
    Object.assign(this, { name, who, actor, group: new T.Group(), pose: { ...POSES.stand }, from: null, blend: 1, turn: 0, walk: 0, phase: 0, face: {}, shift: [0, 0], hand: null, seat: 0 }); this.sign = actor.vrm.meta.metaVersion === '0' ? -1 : 1;
    this.group.add(actor.root); this.base = actor.root.position.clone(); actor.root.updateMatrixWorld(true); this.hips = actor.vrm.humanoid.getRawBoneNode('hips').getWorldPosition(V()).y; this.tall = actor.vrm.humanoid.getRawBoneNode('head').getWorldPosition(V()).y; this.leg = this.hips - 0.09;
    // 배우 코드는 팔을 늘 차려 자세로 되돌린다. 그 자리에 이 몸의 자세를 끼워 넣는다
    actor.overlays[0].material.opacity = 0.05; // 눈썹 둘레를 옅게 하는 덧칠. 이 화면은 빛을 더해 그려서 그대로 두면 뿌옇게 뜬다
    const rest = actor.stance.bind(actor); actor.stance = (fist) => { rest(fist); this.limbs(); };
  }
  limbs() {
    const k = ease(this.blend), P = (key) => { const b = this.pose[key], a = this.from?.[key]; return a && k < 1 ? a.map((v, i) => v + (b[i] - v) * k) : b; }, swing = this.walk > 0.01 ? Math.sin(this.phase) * this.walk : 0;
    for (const [side, d] of [['left', 1], ['right', -1]]) {
      const right = d < 0 !== !!this.left, aim = (bone, dir, child, was) => { const to = V(dir[0] * d * this.sign, dir[1], dir[2] * this.sign).normalize(), rest = child === 'arm' ? V(d * this.sign, 0, 0) : V(0, -1, 0), q = Q().setFromUnitVectors(rest, to); bone.quaternion.copy(was ? was.clone().invert().multiply(q) : q); return q; }, s = swing * d;
      const u = [...(right ? P('ur') || P('u') : P('u'))], f = [...(right ? P('fr') || P('f') : P('f'))]; if (this.walk > 0.01) { const free = right && this.hand ? 0.15 : 1; u[2] -= s * 0.42 * free; f[2] += (0.16 - s * 0.4) * free * this.walk; }
      const a = this.actor.bone(`${side}UpperArm`); aim(this.actor.bone(`${side}LowerArm`), f, 'arm', aim(a, u, 'arm')); const t = [...P('t')], l = [...P('s')]; if (this.walk > 0.01) { t[2] += s * 0.5; const lift = Math.max(0, Math.cos(this.phase) * d); l[2] += s * 0.45 - lift * 0.75 * this.walk; }
      const q = aim(this.actor.bone(`${side}UpperLeg`), t, 'leg'); aim(this.actor.bone(`${side}LowerLeg`), l, 'leg', q); const foot = this.actor.bone(`${side}Foot`); if (foot) foot.rotation.set(0, 0, 0);
    }
  }
  /** 자세를 바꾼다. 바로 바꾸려면 secs를 0으로 준다 */
  take(pose, secs = 0.7) { const cur = {}, k = ease(this.blend); for (const key of ['u', 'f', 'ur', 'fr', 't', 's']) { const b = this.pose[key] || this.pose[key[0]], a = this.from?.[key] || this.from?.[key[0]]; cur[key] = a && k < 1 ? a.map((v, i) => v + (b[i] - v) * k) : [...b]; } this.fromLow = this.low(); this.from = cur; const p = POSES[pose] || pose; this.pose = { ...(p.t ? {} : { u: this.pose.u, f: this.pose.f, t: this.pose.t, s: this.pose.s, back: this.pose.back, seat: this.pose.seat }), ...p }; if (!this.pose.ur) { this.pose.ur = this.pose.u; this.pose.fr = this.pose.f; } this.blend = secs ? 0 : 1; this.secs = secs || 1; this.posture = p.t ? pose : this.posture; }
  /** 앉으면 엉덩이가 방석에 닿게 내린다 */
  low() { const want = this.pose.t?.[2] > 0.5 ? this.seat + 0.085 - this.hips : 0, was = this.fromLow ?? want; return was + (want - was) * ease(this.blend); }
  put(x, z, ry) { this.group.position.set(x, 0, z); this.group.rotation.y = ry; this.path = null; this.walk = 0; }
  /** 걸어간다. 끝나면 then을 부른다 */
  go(x, z, ry, then, speed = 1.15) { const p = this.group.position, far = Math.hypot(x - p.x, z - p.z); this.path = { from: p.clone(), to: V(x, 0, z), secs: Math.max(0.5, far / speed), t: 0, ry, start: this.group.rotation.y, dir: far > 0.1 ? Math.atan2(x - p.x, z - p.z) : ry, then }; return this.path.secs; }
  spin(ry, secs = 0.8) { this.path = { from: this.group.position.clone(), to: this.group.position.clone(), secs, t: 0, ry, start: this.group.rotation.y, dir: null }; }
  /** 손에 물건을 붙인다. 없애려면 null */
  carry(id, opt = {}) {
    if (this.hand) { this.hand.removeFromParent(); this.hand.traverse((o) => o.geometry?.dispose()); this.hand = null; } this.item = id; this.left = id === 'umbrella' && this.group.position.x < 0; // 우산대가 얼굴을 가리지 않게 카메라에서 먼 손에 든다
    if (!id || !PROPS[id]) return; const k = new Kit(), g = new T.Group(); k.layer = this.layer ?? 0; PROPS[id].make(k, opt); k.build(g); g.traverse((o) => { if (o.isMesh) { o.layers.set(this.layer ?? 0); o.castShadow = true; } }); this.hand = g; this.group.add(g); g.userData.id = id;
  }
  hold() { // 손바닥 자리를 따라가되 물건은 똑바로 세운다
    if (!this.hand) return; const b = this.actor.vrm.humanoid.getRawBoneNode(this.left ? 'leftHand' : 'rightHand'), t = this.actor.vrm.humanoid.getRawBoneNode(this.left ? 'leftMiddleProximal' : 'rightMiddleProximal') || b, id = this.hand.userData.id, p = b.getWorldPosition(V()).lerp(t.getWorldPosition(V()), 0.8); this.group.worldToLocal(p); const R = this.hand.rotation; R.set(0, 0, 0);
    if (id === 'phone') { const near = this.talking; near ? R.set(1.25, 0.2, -1.35) : R.set(1.0, 0, 0); p.y += near ? 0.02 : 0.03; p.z += 0.02; } else if (id === 'umbrella') { R.set(-0.05, 0, this.left ? -0.1 : 0.1); p.y += 0.14; } else if (id === 'bouquet') { R.set(1.1, 0, 0); p.y += 0.05; p.z -= 0.09; } else if (['letter', 'papers', 'book', 'photo', 'money'].includes(id)) { R.set(id === 'photo' ? 0.2 : 0.85, 0, 0); p.y += 0.02; p.z += 0.07; p.x += 0.03; } else { p.y -= 0.01; p.z += 0.035; }
    this.hand.position.copy(p);
  }
  headAt(out = V()) { return this.actor.vrm.humanoid.getRawBoneNode('head').getWorldPosition(out).add(V(0, 0.045, 0)); }
  /** 상대를 보게 고개와 눈을 돌린다. 몸을 튼 만큼 말투에 적힌 각도에 더한다 */
  cue(c, at = null) { this.last = c; this.look = at; this.apply(); }
  apply() { const c = this.last || {}, b = { ...(c.body || {}) }; if (this.look) { const h = this.headAt(), a = Math.atan2(this.look.x - h.x, this.look.z - h.z) - this.group.rotation.y, yaw = T.MathUtils.radToDeg(Math.atan2(Math.sin(a), Math.cos(a))), far = Math.hypot(this.look.x - h.x, this.look.z - h.z), pitch = T.MathUtils.radToDeg(Math.atan2(h.y - this.look.y, far)); b.yaw = T.MathUtils.clamp((b.yaw || 0) + yaw * 0.72, -62, 62); b.lookX = T.MathUtils.clamp((b.lookX || 0) + yaw * 0.2, -26, 26); b.pitch = T.MathUtils.clamp((b.pitch || 0) + pitch * 0.5, -22, 26); b.lookY = T.MathUtils.clamp((b.lookY || 0) + pitch * 0.3, -18, 18); } this.actor.cue({ ...c, body: b }); this.actor.goal.yaw = b.yaw || 0; }
  step(dt) {
    if (this.blend < 1) this.blend = Math.min(1, this.blend + dt / this.secs); const p = this.path;
    if (p) { p.t += dt; const k = Math.min(1, p.t / p.secs), turnTo = (a, b, q) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * ease(Math.min(1, Math.max(0, q))); this.group.position.lerpVectors(p.from, p.to, p.secs > 1 ? T.MathUtils.clamp(k * 1.02, 0, 1) : ease(k)); if (p.dir === null) this.group.rotation.y = turnTo(p.start, p.ry, k); else { const left = p.secs - p.t; this.group.rotation.y = left < 0.45 ? turnTo(p.dir, p.ry, 1 - left / 0.45) : turnTo(p.start, p.dir, p.t / 0.4); this.walk += ((left < 0.3 ? 0 : 1) - this.walk) * Math.min(1, dt * 7); this.phase += dt * 5.6 * (0.8 + 0.2 * this.tall); } if (k >= 1) { this.path = null; const f = p.then; if (this.look) this.apply(); f?.(); } }
    else if (this.stroll) { const s = this.stroll; this.walk = 1; this.phase += dt * 5.4; this.group.position.x += Math.sin(this.group.rotation.y) * dt * 1.05; if (Math.abs(this.group.position.x) > 8) this.group.position.x = -Math.sign(this.group.position.x) * 7.8; }
    else this.walk *= Math.exp(-dt * 8);
    this.actor.root.position.set(this.base.x, this.base.y + this.low() - Math.abs(Math.cos(this.phase)) * 0.018 * this.walk, this.base.z); this.actor.step(dt); if (this.pose.back) this.tip(); this.hold();
  }
  /** 엑스트라는 옷과 머리 색을 바꾸고 키를 조금 다르게 해서 주연과 다른 사람으로 보이게 한다 */
  recolor(cloth, hair, tall) { const c = new T.Color(cloth), h = new T.Color(hair); this.actor.root.scale.setScalar(tall); this.actor.root.traverse((o) => { for (const m of [].concat(o.material || [])) { const t = /CLOTH/.test(m.name) ? c : /HAIR/.test(m.name) ? h : null; if (!t || !m.color) continue; const u = (m.userData.plain ||= [m.color.clone(), m.shadeColorFactor?.clone()]); m.color.copy(u[0]).multiply(t); if (u[1]) m.shadeColorFactor.copy(u[1]).multiply(t); } }); }
  /** 얼굴이 실제로 향하는 쪽 */
  faceDir() { const a = this.group.rotation.y + T.MathUtils.degToRad(this.actor.goal.yaw || 0); return V(Math.sin(a), 0, Math.cos(a)); }
  tip() { const h = this.actor.bone('hips'); h.rotation.x = this.pose.back * this.sign * -1 * -1; }
  onLayer(layer) { this.layer = layer; this.group.traverse((o) => { if (o.isMesh) o.layers.set(layer); }); }
}
export const FARAWAY = FAR;
