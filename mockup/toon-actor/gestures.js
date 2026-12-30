// 손짓. 오른손 기준이고 왼손은 저절로 뒤집힌다. from 기준 뼈, a 손을 드는 자리, b 힘주는 순간의 자리(m), finger 손끝 방향, palm 손바닥 방향, pole 팔꿈치 방향
// 사람의 손짓은 들기, 힘주기, 머물기, 내리기로 이어지고, 힘주는 순간이 말의 힘주는 자리와 맞는다. 자리와 빠르기는 화면을 보고 정한 게임 설정이다
import * as T from 'three';

const G = {
  펴보이기: { from: 'chest', a: [-0.17, -0.12, 0.2], b: [-0.21, -0.1, 0.25], finger: [-0.25, 0.25, 1], palm: [0.5, 0.85, 0.05], pole: [-0.7, -1, -0.3], open: true, curl: [0.2, 0.5], both: 0.25 },
  강조: { from: 'chest', a: [-0.14, 0.03, 0.27], b: [-0.13, -0.07, 0.32], finger: [0.2, 0.25, 1], palm: [0.85, -0.5, 0], pole: [-0.8, -1, -0.2], curl: [0.22, 0.38], beat: 0.055 },
  가슴: { from: 'chest', a: [-0.12, 0.05, 0.2], b: [-0.075, 0.085, 0.145], fat: [-0.08, 0.11, 0.175], finger: [1, 0.35, 0.05], palm: [0.05, 0, -1], pole: [-1, -0.9, 0.1], curl: [0.15, 0.2], touch: true },
  막기: { from: 'chest', a: [-0.15, 0.0, 0.24], b: [-0.16, 0.07, 0.36], finger: [0.05, 1, 0.12], palm: [0.1, -0.1, 1], pole: [-0.8, -1, -0.1], open: true, curl: [0.05, 0.1], both: 0.35 },
  가리키기: { from: 'chest', a: [-0.16, 0.02, 0.26], b: [-0.1, 0.08, 0.43], finger: [0.12, 0.1, 1], palm: [0.6, -0.8, 0], pole: [-0.8, -1, -0.1], curl: [0, 1.25] },
  으쓱: { from: 'chest', a: [-0.24, -0.13, 0.2], b: [-0.3, -0.05, 0.2], finger: [-0.65, 0.2, 0.8], palm: [0.25, 1, 0.25], pole: [-0.35, -1, -0.5], open: true, curl: [0.1, 0.35], both: 1, body: [{ k: 'shoulder', by: 1.1 }, { k: 'roll', by: 5 }] },
  모으기: { from: 'chest', a: [-0.08, -0.06, 0.22], b: [-0.022, -0.01, 0.235], fat: [-0.022, 0.0, 0.26], finger: [0.3, 0.85, 0.55], palm: [1, -0.1, -0.2], pole: [-1, -0.8, 0], curl: [0.55, 0.6], both: 1, touch: true },
  목: { from: 'head', a: [-0.17, -0.09, 0.08], b: [-0.125, -0.035, 0.03], fat: [-0.115, -0.1, 0.105], finger: [0.3, 0.12, -1], fatFinger: [0.62, 0.72, -0.25], palm: [1, 0.1, 0.25], pole: [-0.75, -1, -0.15], curl: [0.35, 0.35], touch: true, rub: 0.012 },
  입: { from: 'head', a: [-0.13, -0.13, 0.17], b: [-0.08, -0.06, 0.128], fat: [-0.095, -0.075, 0.13], finger: [0.88, 0.48, -0.12], palm: [0.15, 0, -1], pole: [-0.55, -1, 0.25], curl: [0.15, 0.2], touch: true },
  이마: { from: 'head', a: [-0.16, -0.05, 0.14], b: [-0.125, 0.02, 0.075], finger: [0.3, 1, 0.05], palm: [0.85, -0.1, -0.5], pole: [-0.45, -1, 0.2], curl: [0.25, 0.3], touch: true, rub: 0.006, rare: 25, body: [{ k: 'pitch', by: 8 }] },
  눈물닦기: { from: 'head', a: [-0.07, -0.02, 0.13], b: [-0.105, -0.035, 0.105], finger: [0.75, 0.65, 0], palm: [0.1, -0.2, -1], pole: [-0.7, -1, 0.2], curl: [0.55, 0.8], touch: true, rub: 0.015 },
  내젓기: { from: 'chest', a: [-0.17, -0.02, 0.26], b: [-0.13, 0.03, 0.31], finger: [0.1, 1, 0.35], palm: [0, -0.3, 1], pole: [-0.8, -1, -0.1], open: true, curl: [0.1, 0.2], wave: 0.06 },
  손내밀기: { from: 'chest', a: [-0.13, -0.09, 0.24], b: [-0.1, -0.04, 0.4], finger: [0.05, 0.12, 1], palm: [0.35, 0.9, 0], pole: [-0.8, -1, -0.2], open: true, curl: [0.1, 0.3] },
  내려치기: { from: 'chest', a: [-0.17, 0.12, 0.27], b: [-0.15, -0.12, 0.33], finger: [0.25, -0.1, 1], palm: [0.75, -0.65, 0], pole: [-1, -0.5, -0.2], curl: [1.1, 1.15] },
  팔짱: { from: 'chest', a: [-0.04, -0.09, 0.24], b: [0.075, -0.02, 0.165], fat: [0.075, -0.02, 0.195], finger: [0.95, 0.25, -0.15], palm: [0, -0.3, -1], pole: [-1, -0.7, 0.2], curl: [0.2, 0.25], both: 1, touch: true, stay: true, left: { a: [-0.03, -0.12, 0.27], b: [0.07, -0.055, 0.195], fat: [0.07, -0.055, 0.225], finger: [0.95, 0.2, -0.25] } },
  허리: { from: 'hips', a: [-0.23, 0.08, 0.08], b: [-0.15, 0.075, 0.035], fat: [-0.185, 0.08, 0.04], finger: [0.5, -0.6, 0.6], palm: [0.85, 0.1, -0.5], pole: [-1, -0.35, -0.7], curl: [0.3, 0.4], both: 0.4, touch: true, stay: true, rare: 25 },
  손맞잡기: { from: 'hips', a: [-0.13, 0.04, 0.18], b: [-0.055, 0.0, 0.15], fat: [-0.055, 0.0, 0.175], finger: [0.85, -0.55, 0.1], palm: [0.1, 0, -1], pole: [-1, 0, -0.35], curl: [0.35, 0.45], both: 1, touch: true, stay: true, left: { b: [-0.065, 0.025, 0.175], fat: [-0.065, 0.025, 0.2], finger: [0.8, -0.6, 0.1] } },
  턱: { from: 'head', a: [-0.12, -0.17, 0.16], b: [-0.055, -0.115, 0.095], fat: [-0.06, -0.125, 0.115], finger: [0.62, 0.7, -0.35], palm: [0.35, 0.1, -0.95], pole: [-0.45, -1, 0.2], curl: [0.45, 0.85], touch: true },
  머리쓸기: { from: 'head', a: [-0.16, -0.12, 0.1], b: [-0.115, -0.025, 0.03], finger: [0.2, 0.95, -0.35], palm: [0.95, -0.1, 0.1], pole: [-0.4, -1, 0.15], curl: [0.2, 0.35], touch: true, rub: 0.012, rare: 45 }, // 귀 뒤로 넘기는 만큼만. 손이 얼굴을 지나가지 않는다
  손들기: { from: 'chest', a: [-0.24, 0.04, 0.17], b: [-0.255, 0.2, 0.13], finger: [-0.12, 1, 0.1], palm: [0.1, 0, 1], pole: [-0.55, -1, 0.1], open: true, curl: [0.08, 0.14], both: 1, touch: true, stay: true },
};
/** 방금 한 손짓을 또 하면 기계처럼 보인다. 그때 대신 쓸 손짓 */
const ELSE = { 가슴: ['손맞잡기', '펴보이기', '목'], 펴보이기: ['강조', '손내밀기'], 가리키기: ['강조', '펴보이기'], 강조: ['펴보이기', '내려치기'], 목: ['손맞잡기'], 입: ['가슴', '손맞잡기'], 모으기: ['가슴', '손내밀기'], 이마: ['손맞잡기'], 내젓기: ['막기', '펴보이기'], 으쓱: ['펴보이기'], 턱: ['팔짱'], 머리쓸기: ['손맞잡기', '목'], 허리: ['팔짱'] };
export const GESTURES = [...Object.keys(G), '주먹'];
const S = T.MathUtils.smoothstep, V = (a) => new T.Vector3(...a);

/** 배우의 두 팔에 걸린 손짓을 맡는다 */
export class Hands {
  constructor(actor) { this.actor = actor; this.done = {}; this.arm = { right: { up: 0 }, left: { up: 0 } }; }
  clear() { this.done = {}; this.rest = 0; for (const s in this.arm) this.arm[s] = { up: 0 }; }
  /** busy는 물건을 들고 있어서 쓸 수 없는 손 */
  start({ name, stroke = 0.42, secs = 1.2, size = 1, side = 'right' }, busy, mood) {
    const now = this.actor.t, low = (k) => this.actor.body.desk && G[k]?.from === 'hips', fresh = (k) => !low(k) && !(now - this.done[k] < (G[k]?.rare || 14)); // 탁자 앞에서는 손이 이미 탁자 위에 있다
    if (G[name]?.stay && this.arm.right.name === name && this.arm.right.up > 0.5 && now < this.arm.right.till + 0.3) { for (const s of ['right', 'left']) if (this.arm[s].name === name) this.arm[s].till = Math.min(this.arm[s].from + (name === '손들기' ? 60 : 6.5), Math.max(this.arm[s].till, now + secs)); return; } // 팔짱처럼 머무는 손은 풀었다 다시 끼지 않는다
    if (name !== '손들기' && name !== '주먹' && now < (this.rest || 0)) return; // 손짓과 손짓 사이에는 손이 쉰다
    if (!fresh(name) && (!G[name]?.stay || G[name].rare)) name = (ELSE[name] || []).find(fresh) || name; if (low(name)) return; this.done[name] = now; if (G[name]) this.rest = now + stroke + secs + 1.6; const g = G[name], free = (s) => busy !== s && busy !== 'both'; if (!g) { if (name === '주먹') for (const s of ['right', 'left']) this.arm[s].fist = now + secs; return; }
    const P = this.actor.part, to = P && (typeof P.toward === 'function' ? P.toward() : P.toward), yaw = to ? T.MathUtils.clamp(to.yaw, -60, 60) : 0, aimed = ['가리키기', '손내밀기', '막기', '펴보이기', '강조', '내려치기'].includes(name); if (aimed && Math.abs(yaw) > 8) side = yaw > 0 ? 'left' : 'right'; // 상대가 있는 쪽 손을 쓴다. 반대 손을 쓰면 팔이 몸을 가로지른다
    if (!free(side)) side = side === 'right' ? 'left' : 'right'; if (!free(side)) return; const both = g.both && free('left') && free('right') && (g.both === 1 || mood < g.both), B = this.actor.look.bulky || (name === '목' && this.actor.body.desk), /* 탁자 앞에서는 팔꿈치가 카메라 쪽으로 솟지 않게 목 앞쪽을 만진다 */ reach = g.touch ? 0.92 : 0.8 + 0.2 * Math.min(1.3, size);
    for (const s of both ? ['right', 'left'] : [side]) { const late = both && s !== side ? 0.05 : 0, own = s === 'left' && g.left ? { ...g, ...g.left } : g, a = V(own.a), b = V(B && own.fat ? own.fat : own.b); if (!g.touch) b.lerpVectors(a, b, reach); const m = s === 'left' ? -1 : 1, face = ['가리키기', '손내밀기', '막기'].includes(name) ? T.MathUtils.degToRad(yaw * 0.6) * m : 0, around = (v) => v.applyAxisAngle(new T.Vector3(0, 1, 0), face); if (face) around(b); Object.assign(this.arm[s], { g, a, b, name, from: now + late, stroke: g.touch ? Math.max(0.55, stroke) : stroke, till: now + late + stroke + secs, size, place: { from: this.actor.bone(g.from), at: a.clone(), finger: around(V(B && own.fatFinger ? own.fatFinger : own.finger)), palm: around(V(g.palm)), pole: V(g.pole), open: g.open } }); }
    for (const m of g.body || []) this.actor.beat({ ...m, by: m.by * Math.min(1.2, size), secs: secs + stroke });
  }
  step(dt) {
    const { actor } = this, t = actor.t; for (const s of ['right', 'left']) {
      const A = this.arm[s], g = A.g, live = g && t >= A.from && t < A.till; const speed = live ? 1 / (A.stroke * 0.95) : 1 / 0.65; A.up = T.MathUtils.clamp(A.up + (live ? dt : -dt) * speed, 0, 1); const clench = A.fist > t ? 1 : 0; A.clench = (A.clench || 0) + (clench - (A.clench || 0)) * (1 - Math.exp(-dt * 7)); const fist = Math.max(actor.now.fist, A.clench), c = live && g.curl ? g.curl : actor.held?.[s] || [0.28 + fist * 0.9, 0.42 + fist * 0.8]; A.curl = A.curl ? A.curl.map((v, i) => v + (c[i] - v) * (1 - Math.exp(-dt * 9))) : [...c]; actor.curl(s, ...A.curl);
      if (!g || A.up <= 0) { actor.hands[`${s}Act`] = null; if (!live && g && t > A.till) A.g = null; continue; }
      const p = t - A.from, k = S(p, A.stroke * 0.5, A.stroke * 1.05), over = p > A.stroke ? Math.exp(-(p - A.stroke) * 7) * Math.sin((p - A.stroke) * 14) * 0.25 : 0; A.place.at.lerpVectors(A.a, A.b, k + (g.touch ? 0 : over)); const after = Math.max(0, p - A.stroke), hold = live ? 1 : 0;
      if (g.wave) A.place.at.x += Math.sin(after * 11) * g.wave * Math.exp(-after * 0.9) * hold; if (g.rub) A.place.at.y += Math.sin(after * 6) * g.rub * hold; if (g.beat) A.place.at.y += (Math.max(0, Math.sin(after * 7.5 - 0.4)) * g.beat * Math.exp(-after * 0.7) + actor.open * -0.012) * hold; if (!g.touch) A.place.at.y -= actor.open * 0.012 * A.size;
      // 탁자 앞에서는 손이 상판 아래로 들어가지 않게 올린다
      const desk = actor.body.desk; if (desk && !g.touch) { const big = actor.root.getWorldScale(new T.Vector3()).x, y = (A.place.from.getWorldPosition(new T.Vector3()).y - actor.root.getWorldPosition(new T.Vector3()).y); A.place.at.y = Math.max(A.place.at.y, (desk + 0.075 - y) / big); }
      actor.reach(A.up, A.place, s, `${s}Act`);
    }
  }
}
