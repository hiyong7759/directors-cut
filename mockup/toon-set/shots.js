// 카메라. 화면 크기와 각도 이름을 받아 실제 자리를 셈하고, 대본을 보고 어느 순간에 어느 화면을 쓸지 정한다.
// 이름과 쓰임은 docs/research/camera-and-shooting.md를 따랐다. 카메라는 두 사람을 잇는 선의 한쪽(+z)에만 둔다
import * as T from 'three';
import { findProps } from './props.js';

export const SHOTS = {
  wide: { name: '모두 보이게', why: '누가 어디 있는지 보여 줍니다' }, place: { name: '장소 전체', why: '여기가 어디인지 보여 줍니다' }, two: { name: '둘이 함께', why: '두 사람 사이의 거리가 보입니다' }, medium: { name: '허리 위', why: '표정과 몸짓이 함께 보입니다' },
  face: { name: '얼굴과 어깨', why: '말하는 사람에게 집중합니다' }, close: { name: '얼굴 크게', why: '작은 표정 변화가 보입니다' }, eyes: { name: '눈 가까이', why: '숨기는 마음이 드러납니다' }, over: { name: '상대 어깨 너머', why: '두 사람의 위치와 표정이 함께 보입니다' },
  low: { name: '올려다보기', why: '강하고 위협적으로 보일 수 있습니다' }, high: { name: '내려다보기', why: '작고 약해 보일 수 있습니다' }, side: { name: '옆얼굴', why: '마주 보지 못하는 마음이 보입니다' }, back: { name: '뒷모습', why: '남겨진 느낌을 줍니다' }, sight: { name: '그 사람의 눈으로', why: '인물이 보는 것을 관객도 봅니다' }, thing: { name: '물건 크게', why: '놓치기 쉬운 물건을 짚어 줍니다' }, act: { name: '온몸 동작', why: '일어서고 돌아서는 동작이 처음부터 끝까지 보입니다' }, hands: { name: '건네는 손', why: '두 손과 두 얼굴이 함께 보입니다' },
};
export const MOVES = { still: '가만히', in: '천천히 다가가기', out: '천천히 물러나기', slide: '옆으로 흐르기', rise: '위로 떠오르기', down: '위에서 내려오기', around: '둘레를 돌기', lens: '렌즈로 당기기', hand: '들고 찍기' };
export const LENSES = { wide: '넓게', normal: '보통', tele: '당겨서' }, CUTS = { cut: '바로', mix: '겹치며', black: '어두워졌다가', glide: '카메라가 이어서' };
/** 두 카메라 사이. 곧게 가면 사람을 뚫을 수 있어 bend면 앞쪽으로 휘어서 간다 */
export const between = (a, b, k, bend) => { const pos = a.pos.clone().lerp(b.pos, k); if (bend) pos.z += Math.sin(k * Math.PI) * Math.min(0.9, Math.abs(a.pos.x - b.pos.x) * 0.3); return { pos, at: a.at.clone().lerp(b.at, k), fov: a.fov + (b.fov - a.fov) * k, blur: a.blur + (b.blur - a.blur) * k }; };
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), D = Math.PI / 180, flat = (v) => v.setY(0).normalize();

/** 카메라와 얼굴 사이를 가구나 사람이 막는지 */
function blocked(from, to, stage, bodies, skip, wide = 0) {
  const ray = new T.Ray(from, to.clone().sub(from).normalize()), far = from.distanceTo(to) - 0.24, hit = V(), across = V(ray.direction.z, 0, -ray.direction.x).normalize(), rays = wide ? [ray, ...[-wide, wide].map((s) => new T.Ray(from, to.clone().addScaledVector(across, s).sub(from).normalize()))] : [ray];
  // 지붕과 기둥이 있는 집은 통째로 재면 그 안에 앉은 사람이 늘 막힌 것이 되므로 기둥 하나하나를 본다
  for (const solid of stage.solids) for (const b of solid.open ? solid.parts : [solid]) { if (b.containsPoint(from)) return true; if (!b.containsPoint(to) && rays.some((q) => q.intersectBox(b, hit) && hit.distanceTo(from) < far)) return true; }
  for (const p of bodies) if (!skip.includes(p)) { const h = p.headAt(), s = new T.Sphere(h.clone().setY(h.y - 0.02), 0.19), chest = new T.Sphere(h.clone().setY(h.y - 0.42), 0.25); for (const q of [s, chest]) { if (q.containsPoint(from)) return true; if (ray.intersectSphere(q, hit) && hit.distanceTo(from) < far) return true; } }
  return false;
}
const track = (type) => !['wide', 'place', 'thing', 'back', 'sight', 'act', 'hands'].includes(type);
/** 화면 하나의 카메라 자리. adj는 감독이 끌어서 바꾼 것(turn 돌리기, tilt 높이, zoom 크기) */
export function solve(shot, film) {
  const { stage, bodies } = film, cast = Object.values(bodies).filter((b) => b.group.visible), me = bodies[shot.who] || cast[0], other = bodies[shot.to] || cast.find((b) => b !== me) || null, adj = shot.adj || {}, inside = !!stage.def.in;
  const H = me.headAt(), P = other ? other.headAt() : H.clone().add(V(Math.sin(me.group.rotation.y), 0, Math.cos(me.group.rotation.y))), facing = V(Math.sin(me.group.rotation.y), 0, Math.cos(me.group.rotation.y)), to = me.away ? facing.clone() : flat(P.clone().sub(H)), turnTo = T.MathUtils.clamp(Math.atan2(facing.z * to.x - facing.x * to.z, facing.dot(to)) * 0.72, -1.05, 1.05), a0 = me.group.rotation.y + turnTo, front = flat(V(Math.sin(a0), 0, Math.max(-0.35, Math.cos(a0))));
  const mids = cast.reduce((v, b) => v.add(b.headAt()), V()).multiplyScalar(1 / Math.max(1, cast.length)), spread = Math.max(1.1, ...cast.map((b) => Math.abs(b.headAt().x - mids.x) * 2 + 0.9)); let pos, at, fov, blur = 1, tryAll = true, skip = [me];
  // 얼굴 화면은 인물이 보는 쪽에서 살짝 비켜 카메라 쪽(+z)에 선다
  const beside = (turn) => { const a = Math.atan2(front.x, front.z), s = Math.abs(a) < 0.35 ? (P.x > H.x ? -1 : 1) * 0.42 : -Math.sign(a) * turn; return V(Math.sin(a + s), 0, Math.cos(a + s)); };
  const near = (r, turn, up, drop, f, lead = 0.07) => { const d = beside(turn); pos = H.clone().addScaledVector(d, r).add(V(0, up, 0)); at = H.clone().add(V(0, drop, 0)).addScaledVector(to, lead); fov = f; };
  switch (shot.type) {
    case 'close': near(1.16, 0.62, 0.02, -0.035, 21); break; case 'eyes': near(1.05, 0.5, 0, -0.022, 15.5, 0.012); break; case 'medium': near(1.85, 0.75, -0.02, -0.2, 28, 0.14); blur = 0.75; break; case 'side': pos = H.clone().add(V(0, 0, 1.08)).addScaledVector(to, 0.98); at = H.clone().add(V(0, -0.05, 0)).addScaledVector(to, 0.09); fov = 23; break;
    case 'low': { const under = other && P.y > H.y + 0.06; near(1.15, 0.36, under ? -0.08 : -0.42, under ? -0.05 : 0, under ? 20 : 22.5); /* 키 큰 상대를 올려다보는 얼굴을 밑에서 찍으면 비는 얼굴이 된다 */ const T0 = stage.def.top || 0; if (T0 > 0.6) pos.y = Math.max(pos.y, T0 + 0.2); break; } case 'high': near(1.35, 0.6, 0.85, -0.12, 27); break;
    case 'over': if (other && Math.abs(to.x) > 0.5 && Math.abs(P.x - H.x) > 0.75) { pos = P.clone().addScaledVector(to, 0.62).add(V(0, 0.1, 0.44)); at = H.clone().lerp(P, 0.055).add(V(0, -0.1, 0)); fov = 22; blur = 0.8; skip = [me, other]; } else near(1.45, 0.7, 0.02, -0.12, 27); break;
    case 'two': { const c = other ? H.clone().lerp(P, 0.5) : H.clone(), w = other ? Math.hypot(P.x - H.x, P.z - H.z) : 0.6; const d = 1.35 + w * 0.8, a = shot.talk && other ? Math.sign(P.x - H.x) * 0.62 : 0.2; if (shot.all && cast.length > 2) { pos = mids.clone().add(V(0.25, 0.06, 1.25 + spread * 0.68)); at = mids.clone().add(V(0, -0.2, 0)); fov = 36; blur = 0.3; skip = cast; break; } pos = c.clone().add(V(Math.sin(a) * d, 0.04, Math.cos(a) * d)); at = c.add(V(0, -0.2, 0)); fov = 34; blur = 0.45; skip = cast; break; }
    case 'act': { const c = H.clone().add(V(0, me.seated ? (shot.rise ? 0.13 : 0.02) : -0.16, 0)); pos = c.clone().addScaledVector(beside(0.95), shot.rise ? 2.5 : 2.15).add(V(0, 0.02, 0)); at = c.addScaledVector(to, 0.18); fov = 36; blur = 0.4; skip = cast; break; }
    case 'hands': { const c = other ? H.clone().lerp(P, 0.5) : H.clone(), w = other ? Math.hypot(P.x - H.x, P.z - H.z) : 0.6; c.y = (Math.max(H.y, P.y) + Math.min(H.y, P.y) - 0.36) / 2; pos = c.clone().add(V(0.12, 0.05, Math.max(1.5, 0.95 + w * 0.62))); at = c; fov = 36; blur = 0.35; skip = cast; break; }
    case 'back': pos = H.clone().addScaledVector(to, -1.75).add(V(0, 0.12, 0.42)); at = H.clone().addScaledVector(to, 0.7).add(V(0, -0.18, 0)); fov = 38; blur = 0.2; skip = cast; break; case 'sight': pos = H.clone().addScaledVector(to, 0.16); at = P.clone().add(V(0, -0.1, 0)); fov = 40; blur = 0.8; skip = cast; break;
    case 'thing': { const t = film.thing(shot.prop); if (t) { const s = Math.max(0.16, Math.min(1.1, t.size)); pos = t.at.clone().add(V(0.25 * s + 0.08, 0.35 + s * 0.45, 0.42 + s * 0.9)); at = t.at.clone(); fov = 27; blur = 0.8; tryAll = false; break; } }
    // eslint-disable-next-line no-fallthrough
    case 'wide': case 'place': { const far = shot.type === 'place', gate = inside && shot.gate ? Math.sign(stage.enter[0]) || 1 : 0; pos = inside ? V(far ? 1.25 : mids.x * 0.5, far ? 2.05 : 1.5, Math.min(3.4, stage.bounds.max[2] - 0.15)) : V(far ? 2.3 : 0.25 + mids.x * 0.6, far ? 2.3 : 1.45, far ? 6.6 : stage.def.feast ? 4.7 : 3.9); if (stage.def.feast && !far) pos.x += 0.35; if (gate) pos.x = -1.5 * gate; at = V(mids.x * (far ? 0.4 : 0.8) + gate * 0.75, inside ? 1.02 : far ? 1.5 : 1.12, inside ? -0.35 : -0.6); fov = far ? (inside ? 50 : 44) : Math.min(52, Math.max(34, 2 * Math.atan(spread * 0.62 / 1.85 / pos.distanceTo(at) * 1.9) / D)); blur = 0; tryAll = !inside || !far; skip = cast; break; }
    default: near(1.4, 0.66, 0.01, -0.085, 23);
  }
  const box = new T.Box3(V(...stage.bounds.min), V(...stage.bounds.max)), aim = ['wide', 'place'].includes(shot.type) ? at : shot.type === 'two' ? at.clone().add(V(0, 0.15, 0)) : H;
  // 막히면 조금씩 돌리고 올려 가며 트인 자리를 찾는다
  let crowded = false; if (tryAll) { const start = pos.clone(), sph = new T.Spherical().setFromVector3(start.clone().sub(at)); let good = null; const face = track(shot.type), pc = new T.PerspectiveCamera(fov, 1.85, 0.05, 60), rest = cast.filter((b) => b !== me && (b !== other || !['two', 'over'].includes(shot.type))), messy = (q) => { pc.position.copy(q); pc.lookAt(at); pc.updateMatrixWorld(true); pc.updateProjectionMatrix(); return rest.some((b) => { const h = b.headAt(), t = h.clone().setY(h.y + 0.15).project(pc), m = h.clone().project(pc), c = h.clone().setY(h.y - 0.45).project(pc); return m.z < 1 && ((Math.abs(m.x) < 0.98 && t.y > 1 && m.y > -0.6 && h.distanceTo(q) < 6) || (Math.abs(m.x) > (cast.length > 2 && face ? 0.55 : 0.74) && Math.abs(m.x) < 1.12 && t.y < 1.3) || (c.y > -0.9 && Math.abs(c.x) > 0.8 && Math.abs(c.x) < 1.22)); }); }, low = H.clone().setY(H.y - 0.27), tries = [[0, 0, 1], [0.22, 0, 1], [-0.22, 0, 1], [0, -0.14, 1], [0.4, -0.08, 1], [-0.4, -0.08, 1], [0, -0.3, 0.95], [0.6, -0.12, 0.9], [-0.6, -0.12, 0.9], [0, 0, 0.72], [0.85, -0.2, 0.8], [-0.85, -0.2, 0.8], [1.15, -0.15, 0.85], [-1.15, -0.15, 0.85]]; for (const [chest, neat] of face ? [[1, 1], [0, 1], [1, 0], [0, 0]] : rest.length && !['wide', 'place', 'back', 'sight'].includes(shot.type) ? [[0, 1], [0, 0]] : [[0, 0]]) for (const [a, b, r] of good ? [] : tries) { const q = V().setFromSpherical(new T.Spherical(sph.radius * r, T.MathUtils.clamp(sph.phi + b, 0.3, 2.2), sph.theta + a)).add(at); if (shot.type !== 'back' && q.z < me.group.position.z - 0.25) continue; box.clampPoint(q, q); if (!blocked(q, aim, stage, cast, skip, face ? 0.09 : 0) && !(chest && blocked(q, low, stage, [], skip)) && !(neat && messy(q))) { good = q; break; } } if (good) pos = good; crowded = face && messy(pos); }
  // 옆 사람에게 막혀 옆얼굴만 보이는 자리로 밀려났으면 한 걸음 다가가 막은 사람 앞쪽에서 찍는다
  if (!shot.near && !adj.pos && ['medium', 'face', 'over'].includes(shot.type)) { const off = (q) => flat(q.clone().sub(H)).angleTo(to); if (off(pos) > 1.08 || (crowded && shot.type !== 'over')) for (const type of shot.type === 'medium' ? ['face', 'close'] : ['close']) { const close = solve({ ...shot, type, adj: {}, near: true }, film); if (off(close.pos) < off(pos) - 0.15 || (crowded && !close.crowded)) return solve({ ...shot, type, near: true }, film); } }
  box.clampPoint(pos, pos); if (!inside) box.set(V(-12, 0.12, -9), V(12, 7, 11)); if (adj.pos) { pos.set(...adj.pos); box.clampPoint(pos, pos); } if (adj.turn || adj.tilt || adj.zoom) { const s = new T.Spherical().setFromVector3(pos.clone().sub(at)); s.theta += adj.turn || 0; s.phi = T.MathUtils.clamp(s.phi + (adj.tilt || 0), 0.25, 2.1); pos.setFromSpherical(s).add(at); box.clampPoint(pos, pos); fov = T.MathUtils.clamp(fov * (adj.zoom || 1), 8, 75); }
  // 서 있는 사람과 앉은 사람을 함께 담을 때 선 사람의 머리가 잘리지 않게 넓힌다
  if (['hands', 'two', 'act'].includes(shot.type) && !adj.pos) { const pc = new T.PerspectiveCamera(fov, 1.85, 0.05, 60), high = () => { pc.fov = fov; pc.position.copy(pos); pc.lookAt(at); pc.updateMatrixWorld(true); pc.updateProjectionMatrix(); return Math.max(...(shot.type === 'act' ? [me] : cast.filter((b) => b === me || b === other || shot.all)).map((b) => b.headAt().add(V(0, 0.24, 0)).project(pc).y)); }; for (let i = 0; i < 8 && high() > 0.97; i++) { at.y += 0.05; fov = Math.min(50, fov + 1.6); } }
  // 렌즈. 인물 크기는 그대로 두고 카메라를 다가가거나 물려서 배경이 넓거나 좁게 보이게 한다
  if (shot.lens === 'wide' || shot.lens === 'tele') { const from = pos.distanceTo(at), tiny = Math.tan(fov * D / 2) * from; for (const f of shot.lens === 'wide' ? [0.58] : [2.1, 1.7, 1.4, 1.2]) { const q = box.clampPoint(at.clone().addScaledVector(pos.clone().sub(at), Math.max(f, 0.42 / from)), V()); if (f < 1.3 || !blocked(q, aim, stage, cast, skip)) { pos = q; break; } } fov = T.MathUtils.clamp(2 * Math.atan(tiny / pos.distanceTo(at)) / D, 6, 80); blur *= shot.lens === 'wide' ? 0.4 : 1.5; }
  const follow = track(shot.type) ? me : null; return { crowded, pos, at, fov, blur, low: shot.type === 'low', track: follow, home: follow ? me.headAt() : null, top: inside ? stage.bounds.max[1] : 99 };
}
/** 컷이 시작된 뒤 k(0~1)만큼 지났을 때의 카메라 */
export function moved(view, move, k, t) {
  const pos = view.pos.clone(), at = view.at.clone(), d = at.clone().sub(pos), e = T.MathUtils.smoothstep(k, 0, 1) * 0.5 + k * 0.5;
  if (view.track) { const now = view.track.headAt(), go = now.sub(view.home); const far = go.length(), quiet = far < (view.fov < 16 ? 0.03 : 0.1) ? 0 : 1; const lift = go.y * (Math.abs(go.y) > 0.05 ? 1 : quiet), was = view.lag?.y || 0; view.lag = (view.lag || V()).lerp(go.multiplyScalar(quiet), far > 0.2 ? 0.24 : 0.12); view.lag.y = was + (lift - was) * (Math.abs(lift - was) > 0.06 ? 0.55 : 0.12); pos.add(view.lag); if (view.low) pos.y -= Math.max(0, view.lag.y) * 0.75; at.add(view.lag); }
  if (move === 'in') pos.addScaledVector(d, 0.2 * e); if (move === 'out') pos.addScaledVector(d, -0.22 * e + 0.06); if (move === 'slide') { const s = V(d.z, 0, -d.x).normalize().multiplyScalar(d.length() * 0.2 * (e - 0.5)); pos.add(s); } if (move === 'rise') { pos.y += 1.1 * e; pos.z += 0.5 * e; at.y += 0.35 * e; }
  let fov = view.fov; if (move === 'down') { pos.y += 1.0 * (1 - e); pos.z += 0.45 * (1 - e); } if (move === 'around') { d.negate().applyAxisAngle(V(0, 1, 0), 0.42 * (e - 0.5)); pos.copy(at).add(d); } if (move === 'lens') fov *= 1 - 0.3 * e;
  if (move === 'hand') { const w = (a, b) => Math.sin(t * a + b) * 0.6 + Math.sin(t * a * 1.7 + b * 2) * 0.4, r = d.length() * 0.0075; pos.add(V(w(1.3, 0) * r, w(1.7, 1) * r, 0)); at.add(V(w(1.1, 2) * r * 1.5, w(1.9, 3) * r * 1.2, 0)); }
  pos.y = Math.min(pos.y, view.top ?? 99); return { pos, at, fov, blur: view.blur };
}

const HEAT = { cry: 1, angry: 0.95, alive: 0.85, hold: 0.8, swallow: 0.8, mask: 0.62, flutter: 0.6, lie: 0.55, doubt: 0.55, low: 0.55, truly: 0.45, happy: 0.35, bright: 0.3, plain: 0.2 };
/** 같은 대본은 늘 같은 컷이 나오되, 대본마다 다르게 고르는 주사위 */
const dice = (text) => { let s = [...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 17); return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
/** 화면에 잡힌 사람의 크기. 같은 사람을 비슷한 크기로 이어 붙이면 튀어 보인다 */
const SIZE = { place: 0, wide: 1, two: 2, act: 2, hands: 2, medium: 3, over: 3, high: 3, face: 4, low: 4, side: 4, close: 5, eyes: 6 }, FACES = ['medium', 'face', 'close', 'eyes', 'over', 'low', 'side', 'two'];
/**
 * 대사마다 어떤 화면을 언제부터 쓸지 정한다. 감독이나 AI가 정한 화면이 있으면 그것을 따른다.
 * 지문의 동작(deeds)은 시작부터 끝까지 한 화면에 담는다. 괄호 지시가 있는 대사와 저마다의 첫 두 마디는 말하는 얼굴로 시작해 핵심 낱말까지 붙잡는다.
 * 나머지는 말하는 사람만 따라다니지 않고, 듣는 얼굴이 바뀌는 것을 본다
 */
export function plan(beats, times, total, people, things, leave = null, deeds = [], closing = null) {
  const out = [], n = beats.length, r = dice(beats.map((b) => b.line).join('')), lone = people.length < 2, seen = {};
  /** 컷 하나를 이어 붙인다. until이 있으면 그때까지, must면 1.3초는 다른 컷이 끼지 못한다 */
  const add = (at, type, who, more = {}) => {
    const { until, must, lock, punch, ...rest } = more, firm = lock || must || until; let last = out.at(-1);
    if (last) {
      const free = last.until ?? last.at + (last.firm ? 1.3 : 1.05); if (at < free - 0.02) { if (last.firm && !(until && !last.until && at > last.at + 0.5)) { if (more.by && free > more.by) return false; at = free; } else if (!last.firm) { out.pop(); last = out.at(-1); } }
      if (last && last.who === who && !until && !(punch && last.type !== type) && type !== 'thing' && last.type !== 'thing' && (last.type === type || (Math.abs(SIZE[last.type] - SIZE[type]) < 2 && last.type !== 'side' && type !== 'side'))) { if (must) { last.firm = true; if (last.until) last.until = null; } return false; } // 같은 얼굴이면 자르지 않고 이어 간다
    }
    out.push({ at: Math.max(0, at), type, who, move: 'still', ...rest, firm: !!firm, until }); (seen[who] ||= []).push(type); return true;
  };
  const heat = beats.map((b, i) => Math.min(1, (HEAT[b.tone] ?? 0.3) + (/!/.test(b.line) ? 0.08 : 0) + (i / Math.max(1, n - 1)) * 0.28 - 0.06)), top = Math.max(...heat), peak = top > 0.75 ? heat.lastIndexOf(top) : -1, fun = beats.filter((b) => ['happy', 'bright', 'lie', 'alive'].includes(b.tone)).length > n * 0.4;
  const partner = (i) => { const b = beats[i], prev = beats[i - 1], next = beats[i + 1]; return b.to || (prev && prev.who !== b.who ? prev.who : next && next.who !== b.who ? next.who : people.find((p) => p !== b.who)); };
  // 화면 크기는 이야기의 세기를 따라 다가간다. 이야기의 앞쪽에서는 큰 얼굴을 아껴 둔다
  const cap = (i, type) => (n > 4 && i < n * 0.4 && i !== peak && (type === 'eyes' || (type === 'close' && heat[i] < 0.85)) ? 'face' : type);
  const size = (i, who) => { const h = heat[i], b = beats[i], had = seen[who] || [], prev = out.at(-1); if (i === peak && n > 3) return 'eyes'; if (b.tone === 'angry' && !had.includes('low')) return 'low'; if (h > 0.72) return had.at(-1) === 'close' && h < 0.9 ? 'face' : 'close'; if (['low', 'mask', 'lie'].includes(b.tone) && times[i].end - times[i].at < 2.4 && !had.includes('side') && i > 1 && r() < 0.5) return 'side'; if (h > 0.42) return had.at(-1) === 'face' && r() < 0.45 ? 'close' : 'face'; const calm = prev && ['over', 'medium', 'face'].includes(prev.type) && prev.who !== who && had.at(-1) !== prev.type ? prev.type : ['over', 'medium', 'face', 'over'][Math.floor(r() * 4)]; return had.at(-1) === calm && had.at(-2) === calm ? (calm === 'face' ? 'medium' : 'face') : calm; };
  const drift = (i, type) => beats[i]?.move || (type === 'low' || (beats[i]?.tone === 'angry' && type !== 'eyes') ? 'hand' : heat[i] > 0.6 || i === n - 1 ? 'in' : ['over', 'medium'].includes(type) && r() < 0.4 ? 'slide' : 'still');
  /** 지문의 동작을 담는 화면 */
  const show = (q) => {
    const at = Math.max(0, q.at - 0.12), hold = { until: q.until, to: q.to };
    if (q.kind === 'enter' && q.door && q.until - at > 2.6) { add(at, 'place', q.who, { ...hold, until: at + 2, gate: true }); return add(at + 2, 'medium', q.who, hold); } if (['enter', 'exit', 'walk'].includes(q.kind)) return add(at, 'wide', q.who, hold); if (q.fall) { add(at, 'act', q.who, { ...hold, until: q.fall }); return add(q.fall, 'thing', q.who, { prop: q.prop, until: q.until, move: 'in' }); } if (q.kind === 'give' || q.kind === 'shake') return add(at, 'hands', q.who, { ...hold, prop: q.prop }); if (['standup', 'sitdown', 'turn', 'fury'].includes(q.kind)) return add(at, 'act', q.who, { ...hold, rise: q.rise }); if (q.kind === 'tidy') return add(at, 'act', q.who, hold);
    if (q.kind === 'down') return add(at, 'close', q.who, { until: q.until }); if (q.kind === 'hangup') return add(at, 'medium', q.who, { until: q.until }); if (q.kind === 'pull') return add(at, 'medium', q.who, { until: q.until }); if (q.kind === 'phone') return add(at, 'medium', q.who, { until: q.until }); if (['ring', 'hold', 'drop'].includes(q.kind) && things(q.prop)) return add(q.at + (q.kind === 'hold' ? 0.35 : 0), 'thing', q.who || people[0], { prop: q.prop, move: 'in', lock: true });
  };

  // 여는 화면. 장소부터 보여 준다. 누가 들어오면 다 들어올 때까지 본다
  const open = lone ? 0 : r(), early = deeds.filter((q) => q.beat === 0), come = early.find((q) => q.kind === 'enter'); add(0, 'place', beats[0].who, { until: come ? come.until : null, gate: !!come?.door, lock: true, move: come || open <= 0.62 ? 'in' : open > 0.82 ? 'down' : 'slide' }); for (const q of early) if (q !== come && q.at > 0.9) show(q);
  let same = 0; const turns = {};
  beats.forEach((b, i) => { // eslint-disable-line
    const t = times[i], prev = beats[i - 1], next = beats[i + 1], to = partner(i), swap = i && prev.who !== b.who, long = t.end - t.at, mine = (turns[b.who] = (turns[b.who] || 0) + 1), must = !!b.note || mine <= 2 || i === peak; if (i) for (const q of deeds) if (q.beat === i && q.at < t.at) show(q); if (b.shot === 'side' && long > 2.4) b = { ...b, shot: 'face' };
    // 넘어가는 때. 앞말이 끝나기 전에 듣는 얼굴로 가거나, 틈에서 가거나, 말이 시작되고 나서 간다
    const quiet = i ? t.at - times[i - 1].end : 0, dash = r(), was = i ? times[i - 1] : null, noted = i && (!!prev.note || i - 1 === peak); let cut = !i ? Math.max(1.9, t.at - 0.25) : swap && (heat[i - 1] > 0.5 || dash < 0.34) ? was.end - (noted ? 0.02 : Math.min(0.12 + r() * 0.5, (was.end - was.at) * 0.25)) : t.at - 0.08 - r() * Math.max(0, quiet - 0.2); if (!must && swap && dash > 0.62 && long > 1.5 && heat[i] < 0.5) cut = t.at + 0.25 + r() * 0.45;
    let type = b.shot && SHOTS[b.shot] ? b.shot : null, punch = false;
    if (type === 'thing') { const id = [b.acts.find((a) => a.prop)?.prop, ...findProps(`${b.before} ${b.note} ${b.line}`)].find((x) => x && things(x)); if (id && !must) { add(cut, 'thing', b.who, { to, prop: id, lock: true, move: drift(i, 'thing') }); if (long > 2.2) add(cut + 1.5, 'face', b.who, { to }); return; } type = 'face'; }
    if (must && type && !FACES.includes(type)) type = null;
    // 분위기가 바뀌는 자리에서는 둘을 함께 보여 준다. 우스운 장면은 둘을 나란히 두고 가만히 본다
    if (!type && !must && !lone && i > 1 && i < n - 1 && same > (fun ? 2 : 4) && heat[i] < 0.75) { type = 'two'; same = 0; } type ||= lone ? ['medium', 'face', 'close', 'side'][i % 4] : size(i, b.who); type = cap(i, type); if (n > 3 && (i === peak || (/소리|버럭|고함|외치/.test(b.note) && heat[i] > 0.7)) && SIZE[type] < 5) { type = b.tone === 'angry' && i !== peak ? 'low' : 'close'; punch = true; } same++; if (must) cut = Math.min(cut, t.at - 0.06); add(cut, type, b.who, { to, must, punch, move: drift(i, type), talk: type === 'two' }); if (type === 'two' && long > 2.6 && !lone && !deeds.some((q) => q.beat === i && q.until > t.at && q.at < t.end)) add(t.at + Math.max(1.3, Math.min(2, long * 0.4)), heat[i] > 0.6 ? 'close' : 'face', b.who, { to, lock: true, move: drift(i, 'face') });
    // 긴 대사는 뜻이 끊기는 자리에서 듣는 사람을 본다. 말하는 얼굴이 꼭 보여야 하는 대사는 핵심 낱말이 지나간 뒤에만 넘긴다
    if (!lone && to && i !== peak && long > (must ? 3.6 : 3) && type !== 'two') { const from = must ? long * 0.62 : Math.max(1, long * 0.45), stops = (t.words || []).filter((w) => /[.?!,…]["”’]?$/.test(w.text) && w.to < long - 0.7 && w.to > from).map((w) => w.to), mid = stops.sort((x, y) => Math.abs(x - long * 0.62) - Math.abs(y - long * 0.62))[0] ?? (long > 4.4 && !must ? long * 0.62 : null); if (mid !== null) { const at = t.at + mid - 0.05; add(at, cap(i, heat[i] > 0.65 ? 'close' : 'face'), to, { to: b.who, move: heat[i] > 0.7 ? 'in' : 'still', by: t.end - 0.4 }); if (long - mid > 2.3 && (next?.who === b.who || long > 5)) add(at + 1.4, type === 'eyes' ? 'close' : type, b.who, { to, move: drift(i, type) }); } }
    for (const q of deeds) if (q.beat === i && q.at >= t.at) show(q);
    // 말이 끝난 뒤의 침묵에서는 들은 사람의 얼굴을 본다
    const gap = next ? times[i + 1].at - t.end : 0; if (!lone && to && gap > 1 && !deeds.some((q) => q.beat === i + 1) && (next.who === b.who || r() < 0.3)) add(t.end + 0.1 + r() * 0.2, cap(i, heat[i] > 0.6 ? 'close' : 'face'), to, { to: b.who, by: times[i + 1].at - 0.7 });
  });
  const last = beats.at(-1), e = times.at(-1).end; for (const q of deeds) if (q.beat === n && q.kind !== 'exit') show(q); if (leave) { add(leave.at - 0.1, 'wide', leave.who, { until: leave.at + 2.2 }); const left = people.find((p) => p !== leave.who); add(leave.at + 2.3, left ? 'close' : 'place', left || leave.who, { to: leave.who, move: 'in', lock: true }); return done(out, beats, times); }
  // 닫는 화면. 우스우면 둘을 멀뚱히, 무거우면 얼굴에 오래, 나머지는 물러난다
  const listener = closing?.to || (!lone && people.find((p) => p !== last.who)), after = total - e; if (closing) { add(e + 0.45, 'close', closing.to, { to: closing.who, lock: true }); add(closing.at, 'two', closing.who, { to: closing.to, all: true, lock: true, move: 'in', until: total }); return done(out, beats, times); } if (fun && listener) { add(e + 0.2 + r() * 0.3, 'close', listener, { to: last.who }); if (after > 3) add(e + 1.7, 'two', last.who, { to: listener, lock: true }); return done(out, beats, times); }
  const heavy = heat.at(-1) > 0.72 || !!last.note, stay = heavy ? 0.9 + r() * 0.4 : 0.15 + r() * 0.5; if (listener) add(e + stay, 'close', listener, { to: last.who, move: 'in', lock: true }); add(Math.max(e + stay + (listener ? 1.5 : 0.6), total - Math.min(2.6, after * 0.45)), people.length === 2 && r() < 0.55 ? 'two' : r() < 0.6 ? 'wide' : 'place', last.who, { to: listener, move: 'out', lock: true }); return done(out, beats, times);
}
/** 마지막 손질. 말하는 얼굴이 절반도 안 보이는 대사는 말하는 얼굴로 바꾸고, 번쩍이고 지나가는 짧은 컷은 없앤다 */
function done(cuts, beats, times) {
  const seen = (c, who) => (c.who === who && !['place', 'wide', 'thing', 'back', 'hands', 'sight'].includes(c.type)) || (c.type === 'two' && c.to === who), stop = (i) => cuts[i + 1]?.at ?? Infinity;
  beats.forEach((b, i) => {
    const { at, end } = times[i], long = end - at, shown = () => cuts.reduce((s, c, j) => s + (seen(c, b.who) ? Math.max(0, Math.min(end, stop(j)) - Math.max(at, c.at)) : 0), 0); if (long < 0.9 || shown() > long * 0.55) return;
    // 동작을 담은 컷은 그대로 두고, 듣는 얼굴만 뒤로 물린다
    const mine = cuts.findIndex((c, j) => j && seen(c, b.who) && c.at > at && c.at < end && !cuts[j - 1].until); if (mine > 0) { cuts[mine].at = Math.max(at - 0.05, cuts[mine - 1].at + 0.8); if (shown() > long * 0.55) return; }
    const j = cuts.findLastIndex((c) => c.at <= at + 0.05), from = cuts[j]?.until ? Math.max(at - 0.05, cuts[j].until) : at - 0.05; if (end - from < 0.8) return; cuts = cuts.filter((c) => c.until || c.at < from - 0.01 || c.at > end - 0.3); cuts.push({ at: from, type: 'face', who: b.who, to: b.to || beats[i - 1]?.who || beats[i + 1]?.who, move: 'still' }); cuts.sort((x, y) => x.at - y.at);
  });
  for (let i = 1; i < cuts.length; i++) { const long = stop(i) - cuts[i].at; if (long < 0.75) { if (i + 1 < cuts.length && !cuts[i].until) { cuts[i + 1].at = cuts[i].at; cuts.splice(i, 1); } else if (i + 1 < cuts.length) cuts.splice(i, 1); i--; } }
  return cuts.map(({ firm, until, by, ...c }) => c);
}
