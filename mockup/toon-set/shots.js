// 카메라. 화면 크기와 각도 이름을 받아 실제 자리를 셈하고, 대본을 보고 어느 순간에 어느 화면을 쓸지 정한다.
// 이름과 쓰임은 docs/research/camera-and-shooting.md를 따랐다. 카메라는 두 사람을 잇는 선의 한쪽(+z)에만 둔다
import * as T from 'three';
import { findProps } from './props.js';

export const SHOTS = {
  wide: { name: '모두 보이게', why: '누가 어디 있는지 보여 줍니다' }, place: { name: '장소 전체', why: '여기가 어디인지 보여 줍니다' }, two: { name: '둘이 함께', why: '두 사람 사이의 거리가 보입니다' }, medium: { name: '허리 위', why: '표정과 몸짓이 함께 보입니다' },
  face: { name: '얼굴과 어깨', why: '말하는 사람에게 집중합니다' }, close: { name: '얼굴 크게', why: '작은 표정 변화가 보입니다' }, eyes: { name: '눈 가까이', why: '숨기는 마음이 드러납니다' }, over: { name: '상대 어깨 너머', why: '두 사람의 위치와 표정이 함께 보입니다' },
  low: { name: '올려다보기', why: '강하고 위협적으로 보일 수 있습니다' }, high: { name: '내려다보기', why: '작고 약해 보일 수 있습니다' }, side: { name: '옆얼굴', why: '마주 보지 못하는 마음이 보입니다' }, back: { name: '뒷모습', why: '남겨진 느낌을 줍니다' }, sight: { name: '그 사람의 눈으로', why: '인물이 보는 것을 관객도 봅니다' }, thing: { name: '물건 크게', why: '놓치기 쉬운 물건을 짚어 줍니다' },
};
export const MOVES = { still: '가만히', in: '천천히 다가가기', out: '천천히 물러나기', slide: '옆으로 흐르기', rise: '위로 떠오르기', down: '위에서 내려오기', around: '둘레를 돌기', lens: '렌즈로 당기기', hand: '들고 찍기' };
export const LENSES = { wide: '넓게', normal: '보통', tele: '당겨서' }, CUTS = { cut: '바로', mix: '겹치며', black: '어두워졌다가', glide: '카메라가 이어서' };
/** 두 카메라 사이. 곧게 가면 사람을 뚫을 수 있어 bend면 앞쪽으로 휘어서 간다 */
export const between = (a, b, k, bend) => { const pos = a.pos.clone().lerp(b.pos, k); if (bend) pos.z += Math.sin(k * Math.PI) * Math.min(0.9, Math.abs(a.pos.x - b.pos.x) * 0.3); return { pos, at: a.at.clone().lerp(b.at, k), fov: a.fov + (b.fov - a.fov) * k, blur: a.blur + (b.blur - a.blur) * k }; };
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), D = Math.PI / 180, flat = (v) => v.setY(0).normalize();

/** 카메라와 얼굴 사이를 가구나 사람이 막는지 */
function blocked(from, to, stage, bodies, skip) {
  const ray = new T.Ray(from, to.clone().sub(from).normalize()), far = from.distanceTo(to) - 0.24, hit = V(); for (const b of stage.solids) { if (b.containsPoint(from)) return true; if (ray.intersectBox(b, hit) && hit.distanceTo(from) < far && !b.containsPoint(to)) return true; }
  for (const p of bodies) if (!skip.includes(p)) { const h = p.headAt(), s = new T.Sphere(h.clone().setY(h.y - 0.02), 0.19), chest = new T.Sphere(h.clone().setY(h.y - 0.42), 0.25); for (const q of [s, chest]) { if (q.containsPoint(from)) return true; if (ray.intersectSphere(q, hit) && hit.distanceTo(from) < far) return true; } }
  return false;
}
/** 화면 하나의 카메라 자리. adj는 감독이 끌어서 바꾼 것(turn 돌리기, tilt 높이, zoom 크기) */
export function solve(shot, film) {
  const { stage, bodies } = film, cast = Object.values(bodies).filter((b) => b.group.visible), me = bodies[shot.who] || cast[0], other = bodies[shot.to] || cast.find((b) => b !== me) || null, adj = shot.adj || {}, inside = !!stage.def.in;
  const H = me.headAt(), P = other ? other.headAt() : H.clone().add(V(Math.sin(me.group.rotation.y), 0, Math.cos(me.group.rotation.y))), facing = V(Math.sin(me.group.rotation.y), 0, Math.cos(me.group.rotation.y)), to = flat(P.clone().sub(H)), turnTo = T.MathUtils.clamp(Math.atan2(facing.z * to.x - facing.x * to.z, facing.dot(to)) * 0.72, -1.05, 1.05), a0 = me.group.rotation.y + turnTo, front = flat(V(Math.sin(a0), 0, Math.max(-0.35, Math.cos(a0))));
  const mids = cast.reduce((v, b) => v.add(b.headAt()), V()).multiplyScalar(1 / Math.max(1, cast.length)), spread = Math.max(1.1, ...cast.map((b) => Math.abs(b.headAt().x - mids.x) * 2 + 0.9)); let pos, at, fov, blur = 1, tryAll = true, skip = [me];
  // 얼굴 화면은 인물이 보는 쪽에서 살짝 비켜 카메라 쪽(+z)에 선다
  const beside = (turn) => { const a = Math.atan2(front.x, front.z), s = Math.abs(a) < 0.35 ? (P.x > H.x ? -1 : 1) * 0.42 : -Math.sign(a) * turn; return V(Math.sin(a + s), 0, Math.cos(a + s)); };
  const near = (r, turn, up, drop, f, lead = 0.07) => { const d = beside(turn); pos = H.clone().addScaledVector(d, r).add(V(0, up, 0)); at = H.clone().add(V(0, drop, 0)).addScaledVector(to, lead); fov = f; };
  switch (shot.type) {
    case 'close': near(1.16, 0.62, 0.02, -0.035, 21); break; case 'eyes': near(1.05, 0.5, 0, -0.008, 13.5, 0.012); break; case 'medium': near(1.85, 0.75, -0.02, -0.2, 28, 0.14); blur = 0.75; break; case 'side': pos = H.clone().add(V(0, 0, 1.25)).addScaledVector(to, 0.62); at = H.clone().add(V(0, -0.05, 0)).addScaledVector(to, 0.09); fov = 23; break;
    case 'low': near(1.15, 0.6, -0.42, 0.0, 27); break; case 'high': near(1.35, 0.6, 0.85, -0.12, 27); break;
    case 'over': if (other && Math.abs(to.x) > 0.5 && Math.abs(P.x - H.x) > 0.75) { pos = P.clone().addScaledVector(to, 0.62).add(V(0, 0.1, 0.44)); at = H.clone().lerp(P, 0.055).add(V(0, -0.1, 0)); fov = 22; blur = 0.8; skip = [me, other]; } else near(1.45, 0.7, 0.02, -0.12, 27); break;
    case 'two': { const c = other ? H.clone().lerp(P, 0.5) : H.clone(), w = other ? Math.hypot(P.x - H.x, P.z - H.z) : 0.6; pos = c.clone().add(V(0.32, 0.04, 1.35 + w * 0.8)); at = c.add(V(0, -0.2, 0)); fov = 34; blur = 0.45; skip = cast; break; }
    case 'back': pos = H.clone().addScaledVector(to, -1.75).add(V(0, 0.12, 0.42)); at = H.clone().addScaledVector(to, 0.7).add(V(0, -0.18, 0)); fov = 38; blur = 0.2; skip = cast; break; case 'sight': pos = H.clone().addScaledVector(to, 0.16); at = P.clone().add(V(0, -0.1, 0)); fov = 40; blur = 0.8; skip = cast; break;
    case 'thing': { const t = film.thing(shot.prop); if (t) { const s = Math.max(0.16, Math.min(1.1, t.size)); pos = t.at.clone().add(V(0.25 * s + 0.08, 0.35 + s * 0.45, 0.42 + s * 0.9)); at = t.at.clone(); fov = 27; blur = 0.8; tryAll = false; break; } }
    // eslint-disable-next-line no-fallthrough
    case 'wide': case 'place': { const far = shot.type === 'place'; pos = inside ? V(far ? 1.25 : mids.x * 0.5, far ? 2.05 : 1.5, Math.min(3.4, stage.bounds.max[2] - 0.15)) : V(far ? 2.3 : 0.25 + mids.x * 0.6, far ? 2.3 : 1.45, far ? 6.6 : 3.9); at = V(mids.x * (far ? 0.4 : 0.8), inside ? 1.02 : far ? 1.5 : 1.12, inside ? -0.35 : -0.6); fov = far ? (inside ? 50 : 44) : Math.min(52, Math.max(34, 2 * Math.atan(spread * 0.62 / 1.85 / pos.distanceTo(at) * 1.9) / D)); blur = 0; tryAll = !inside || !far; skip = cast; break; }
    default: near(1.4, 0.66, 0.01, -0.085, 23);
  }
  const box = new T.Box3(V(...stage.bounds.min), V(...stage.bounds.max)), aim = ['wide', 'place'].includes(shot.type) ? at : shot.type === 'two' ? at.clone().add(V(0, 0.15, 0)) : H;
  // 막히면 조금씩 돌리고 올려 가며 트인 자리를 찾는다
  if (tryAll) { const start = pos.clone(), sph = new T.Spherical().setFromVector3(start.clone().sub(at)); let good = null; for (const [a, b, r] of [[0, 0, 1], [0.22, 0, 1], [-0.22, 0, 1], [0, -0.14, 1], [0.4, -0.08, 1], [-0.4, -0.08, 1], [0, -0.3, 0.95], [0.6, -0.12, 0.9], [-0.6, -0.12, 0.9], [0, 0, 0.72], [0.85, -0.2, 0.8], [-0.85, -0.2, 0.8]]) { const q = V().setFromSpherical(new T.Spherical(sph.radius * r, T.MathUtils.clamp(sph.phi + b, 0.3, 2.2), sph.theta + a)).add(at); if (shot.type !== 'back' && q.z < me.group.position.z - 0.25) continue; box.clampPoint(q, q); if (!blocked(q, aim, stage, cast, skip)) { good = q; break; } } if (good) pos = good; }
  box.clampPoint(pos, pos); if (!inside) box.set(V(-12, 0.12, -9), V(12, 7, 11)); if (adj.pos) { pos.set(...adj.pos); box.clampPoint(pos, pos); } if (adj.turn || adj.tilt || adj.zoom) { const s = new T.Spherical().setFromVector3(pos.clone().sub(at)); s.theta += adj.turn || 0; s.phi = T.MathUtils.clamp(s.phi + (adj.tilt || 0), 0.25, 2.1); pos.setFromSpherical(s).add(at); box.clampPoint(pos, pos); fov = T.MathUtils.clamp(fov * (adj.zoom || 1), 8, 75); }
  // 렌즈. 인물 크기는 그대로 두고 카메라를 다가가거나 물려서 배경이 넓거나 좁게 보이게 한다
  if (shot.lens === 'wide' || shot.lens === 'tele') { const from = pos.distanceTo(at), tiny = Math.tan(fov * D / 2) * from; for (const f of shot.lens === 'wide' ? [0.58] : [2.1, 1.7, 1.4, 1.2]) { const q = box.clampPoint(at.clone().addScaledVector(pos.clone().sub(at), Math.max(f, 0.42 / from)), V()); if (f < 1.3 || !blocked(q, aim, stage, cast, skip)) { pos = q; break; } } fov = T.MathUtils.clamp(2 * Math.atan(tiny / pos.distanceTo(at)) / D, 6, 80); blur *= shot.lens === 'wide' ? 0.4 : 1.5; }
  const track = ['wide', 'place', 'thing', 'back', 'sight'].includes(shot.type) ? null : me; return { pos, at, fov, blur, track, home: track ? me.headAt() : null, top: inside ? stage.bounds.max[1] : 99 };
}
/** 컷이 시작된 뒤 k(0~1)만큼 지났을 때의 카메라 */
export function moved(view, move, k, t) {
  const pos = view.pos.clone(), at = view.at.clone(), d = at.clone().sub(pos), e = T.MathUtils.smoothstep(k, 0, 1) * 0.5 + k * 0.5;
  if (view.track) { const now = view.track.headAt(), go = now.sub(view.home); const quiet = go.length() < (view.fov < 16 ? 0.03 : 0.1) ? 0 : 1; view.lag = (view.lag || V()).lerp(go.multiplyScalar(quiet), 0.12); pos.add(view.lag); at.add(view.lag); }
  if (move === 'in') pos.addScaledVector(d, 0.2 * e); if (move === 'out') pos.addScaledVector(d, -0.22 * e + 0.06); if (move === 'slide') { const s = V(d.z, 0, -d.x).normalize().multiplyScalar(d.length() * 0.2 * (e - 0.5)); pos.add(s); } if (move === 'rise') { pos.y += 1.1 * e; pos.z += 0.5 * e; at.y += 0.35 * e; }
  let fov = view.fov; if (move === 'down') { pos.y += 1.0 * (1 - e); pos.z += 0.45 * (1 - e); } if (move === 'around') { d.negate().applyAxisAngle(V(0, 1, 0), 0.42 * (e - 0.5)); pos.copy(at).add(d); } if (move === 'lens') fov *= 1 - 0.3 * e;
  if (move === 'hand') { const w = (a, b) => Math.sin(t * a + b) * 0.6 + Math.sin(t * a * 1.7 + b * 2) * 0.4, r = d.length() * 0.0075; pos.add(V(w(1.3, 0) * r, w(1.7, 1) * r, 0)); at.add(V(w(1.1, 2) * r * 1.5, w(1.9, 3) * r * 1.2, 0)); }
  pos.y = Math.min(pos.y, view.top ?? 99); return { pos, at, fov, blur: view.blur };
}

const HEAT = { cry: 1, angry: 0.95, alive: 0.85, hold: 0.8, swallow: 0.8, mask: 0.62, flutter: 0.6, lie: 0.55, doubt: 0.55, low: 0.55, truly: 0.45, happy: 0.35, bright: 0.3, plain: 0.2 };
/** 같은 대본은 늘 같은 컷이 나오되, 대본마다 다르게 고르는 주사위 */
const dice = (text) => { let s = [...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 17); return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
/**
 * 대사마다 어떤 화면을 언제부터 쓸지 정한다. 감독이나 AI가 정한 화면이 있으면 그것을 따른다.
 * 말하는 사람만 따라다니지 않는다. 말이 끝나기 조금 전에 듣는 사람으로 넘어가 그 얼굴이 바뀌는 것을 보고, 그 얼굴에서 다음 대사가 나온다
 */
export function plan(beats, times, total, people, things, leave = null) {
  const out = [], n = beats.length, r = dice(beats.map((b) => b.line).join('')), lone = people.length < 2, seen = {}, add = (at, type, who, more = {}) => {
    const last = out.at(-1); if (last && !last.lock && !more.lock && last.who === who && (last.type === type || at - last.at < 1.3)) return false; // 같은 얼굴이면 자르지 않고 이어 간다
    if (last?.lock && !more.lock && at - last.at < 1.3) at = last.at + 1.3; if (last && at - last.at < 1.05) { if (last.lock) return false; out.pop(); if (out.at(-1)?.who === who && out.at(-1).type === type) return false; } out.push({ at: Math.max(0, at), type, who, to: more.to, move: more.move || 'still', prop: more.prop, lock: more.lock }); (seen[who] ||= []).push(type); return true;
  };
  const heat = beats.map((b, i) => Math.min(1, (HEAT[b.tone] ?? 0.3) + (/!/.test(b.line) ? 0.08 : 0) + (i / Math.max(1, n - 1)) * 0.28 - 0.06)), top = Math.max(...heat), peak = top > 0.75 ? heat.lastIndexOf(top) : -1, fun = beats.filter((b) => ['happy', 'bright', 'lie', 'alive'].includes(b.tone)).length > n * 0.4;
  const partner = (i) => { const b = beats[i], prev = beats[i - 1], next = beats[i + 1]; return b.to || (prev && prev.who !== b.who ? prev.who : next && next.who !== b.who ? next.who : people.find((p) => p !== b.who)); };
  // 화면 크기는 이야기의 세기를 따라 다가간다. 주고받는 두 사람은 같은 크기로 맞춘다
  const size = (i, who) => { const h = heat[i], b = beats[i], had = seen[who] || [], prev = out.at(-1); if (i === peak && n > 3) return 'eyes'; if (b.tone === 'angry' && !had.includes('low')) return 'low'; if (h > 0.72) return had.at(-1) === 'close' && h < 0.9 ? 'face' : 'close'; if (['low', 'mask', 'lie'].includes(b.tone) && !had.includes('side') && i > 1 && r() < 0.5) return 'side'; if (h > 0.42) return had.at(-1) === 'face' && r() < 0.45 ? 'close' : 'face'; const calm = prev && ['over', 'medium', 'face'].includes(prev.type) && prev.who !== who && had.at(-1) !== prev.type ? prev.type : ['over', 'medium', 'face', 'over'][Math.floor(r() * 4)]; return had.at(-1) === calm && had.at(-2) === calm ? (calm === 'face' ? 'medium' : 'face') : calm; };
  const drift = (i, type) => beats[i]?.move || (type === 'low' || (beats[i]?.tone === 'angry' && type !== 'eyes') ? 'hand' : heat[i] > 0.6 || i === n - 1 ? 'in' : ['over', 'medium'].includes(type) && r() < 0.4 ? 'slide' : 'still');

  // 여는 화면. 장소부터 보여 주거나, 물건이나 얼굴에서 시작해 장소로 물러난다
  const first = times[0].at, late = beats[0].acts.some((a) => a.kind === 'enter'), item = beats[0].acts.find((a) => a.prop && a.kind !== 'phone' && things(a.prop)), open = late || lone ? 0 : r(); add(0, 'place', beats[0].who, { move: 'in', lock: true });
  if (!late && item && first > 2.4) add(first - 1.35, 'thing', beats[0].who, { prop: item.prop, move: 'in', lock: true }); else if (open > 0.62 && !lone) { out[0].move = open > 0.82 ? 'down' : 'slide'; }
  let same = 0;
  beats.forEach((b, i) => {
    const t = times[i], prev = beats[i - 1], next = beats[i + 1], to = partner(i), swap = i && prev.who !== b.who, enter = b.acts.find((a) => a.kind === 'enter' || a.kind === 'exit'), prop = i && b.acts.find((a) => a.prop && a.kind !== 'phone' && things(a.prop));
    if (enter && i) add(t.start, 'wide', enter.who, { lock: true }); else if (prop && t.at - t.start > 0.8) add(t.start, 'thing', b.who, { prop: prop.prop, move: 'in', lock: true });
    // 넘어가는 때. 세게 받은 말일수록 듣는 얼굴을 먼저 본다
    const quiet = i ? t.at - times[i - 1].end : 0, early = swap && (heat[i - 1] > 0.5 || quiet > 0.6 || r() < 0.4), cut = !i ? Math.max(late ? 2.3 : 1.9, t.at - 0.25) : early ? times[i - 1].end - Math.min(0.4, (times[i - 1].end - times[i - 1].at) * 0.2) : t.at - 0.12; let type = b.shot && SHOTS[b.shot] ? b.shot : null;
    if (type === 'thing') { const id = [b.acts.find((a) => a.prop)?.prop, ...findProps(`${b.before} ${b.note} ${b.line}`)].find((x) => x && things(x)); if (id) { const at = b.acts.length || !i ? t.start : cut; add(at, 'thing', b.who, { to, prop: id, lock: true, move: drift(i, 'thing') }); if (t.end - at > 2.4) add(at + 1.5, 'face', b.who, { to }); } type = id ? null : 'close'; if (id) return; }
    // 분위기가 바뀌는 자리에서는 둘을 함께 보여 준다. 우스운 장면은 둘을 나란히 두고 가만히 본다
    if (!type && !lone && i > 1 && i < n - 1 && same > (fun ? 2 : 4) && heat[i] < 0.75) { type = 'two'; same = 0; } type ||= lone ? ['medium', 'face', 'close', 'side'][i % 4] : size(i, b.who); same++; add(cut, type, b.who, { to, move: drift(i, type) });
    // 긴 대사는 뜻이 끊기는 자리에서 듣는 사람을 본다
    const long = t.end - t.at; if (!lone && to && (long > 3 || (heat[i] > 0.7 && long > 2.1)) && type !== 'two') { const stops = (t.words || []).filter((w) => /[.?!,…]["”’]?$/.test(w.text) && w.to < long - 0.7 && w.to > 1).map((w) => w.to), mid = stops.sort((x, y) => Math.abs(x - long * 0.6) - Math.abs(y - long * 0.6))[0] ?? (long > 3.6 ? long * 0.62 : null); if (mid !== null) { const at = t.at + mid - 0.05; add(at, heat[i] > 0.65 ? 'close' : 'face', to, { to: b.who, move: heat[i] > 0.7 ? 'in' : 'still' }); if (long - mid > 2.3 && (next?.who === b.who || long > 5)) add(at + 1.4, type === 'eyes' ? 'close' : type, b.who, { to, move: drift(i, type) }); } }
    // 같은 사람이 이어서 말하면 그 사이 상대를 본다
    if (!lone && to && next?.who === b.who && times[i + 1].at - t.end > 0.45) { add(t.end - 0.2, heat[i] > 0.6 ? 'close' : 'face', to, { to: b.who }); }
  });
  const last = beats.at(-1), e = times.at(-1).end; if (leave) { add(leave.at - 0.1, 'wide', leave.who, { lock: true }); const left = people.find((p) => p !== leave.who); add(leave.at + 2.3, left ? 'close' : 'place', left || leave.who, { to: leave.who, move: 'in', lock: true }); return out; }
  // 닫는 화면. 우스우면 둘을 멀뚱히, 무거우면 얼굴에 오래, 나머지는 물러난다
  const listener = !lone && people.find((p) => p !== last.who); if (fun && listener) { add(e + 0.35, 'close', listener, { to: last.who }); add(e + 1.7, 'two', last.who, { to: listener, lock: true }); return out; }
  if (listener) add(e + 0.3, heat.at(-1) > 0.8 ? 'eyes' : 'close', listener, { to: last.who, move: 'in' }); if (heat.at(-1) < 0.72 || r() < 0.4) add(total - 2.6, r() < 0.5 ? 'wide' : 'place', last.who, { move: 'out', lock: true }); return out;
}
