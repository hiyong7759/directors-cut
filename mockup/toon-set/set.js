// 세트 꾸미기. 정해진 장소에 감독이 바꾼 것(벽, 바닥, 바깥 풍경, 좌우, 옮기거나 빼거나 더한 물건, 배우 자리)을 입힌다.
// 그리고 위에서 내려다본 평면도를 그려 끌어서 옮기게 한다
import { PROPS } from './props.js';
import { FLOOR } from './place.js';

export const SEASONS = { auto: '장소대로', spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' };
export const WALLS = { '#efe2cb': '크림', '#f3f0e8': '흰색', '#cfe0dc': '민트', '#a9bccb': '하늘', '#e6c3b8': '살구', '#b88a62': '나무', '#8d9a86': '풀빛', '#77849a': '푸른 회색', '#6e4a4a': '포도주', '#4a4f5c': '먹색' };
export const FLOORS = { wood: '나무', tile: '타일', carpet: '카펫', concrete: '시멘트', metal: '쇠' }, GROUNDS = { paving: '보도블록', asphalt: '아스팔트', grass: '잔디', sand: '모래', concrete: '시멘트' }, BACKDROPS = { city: '도시', low: '낮은 동네', trees: '숲과 언덕', river: '강', sea: '바다', peaks: '높은 산' };
export const VIEWS = { city: '도시', high: '높은 곳', street: '거리', sky: '하늘', forest: '숲', runway: '활주로', space: '우주' };

const HINTS = [['winter', /겨울|눈이 (내|오|쌓)|함박눈|첫눈|크리스마스|성탄|한파/], ['spring', /봄날|봄비|봄이|봄밤|초봄|벚꽃|개나리|꽃잎이|새 학기/], ['autumn', /가을|단풍|낙엽|은행잎/], ['summer', /여름|매미|무더|땡볕|장마(?!차)|열대야/]];
export const guessSeason = (text) => HINTS.find(([, r]) => r.test(text))?.[0] || null;
export const seasonOf = (plan) => (plan.season && plan.season !== 'auto' ? plan.season : plan.weather === 'snow' ? 'winter' : null);

const mirror = ([x, z, ry, ...rest]) => [-x, z, -ry, ...rest];
export function dress(def, set) {
  const s = set || {}, flip = !!s.mirror, n = (v) => (flip ? -(v || 0) : v || 0), out = { ...def }, gone = new Set(s.gone || []), moved = s.moved || {}, mid = [], M = def.marks, spot = def.spot || [0, 0];
  if (FLOOR[s.floor] && def.in) out.floor = s.floor; if (FLOOR[s.ground] && !def.in) out.ground = s.ground; if (s.wall) out.wall = s.wall; if (s.backdrop && !def.in) out.backdrop = s.backdrop; if (s.view) out.window = (def.window || []).map((w) => ({ ...w, view: s.view }));
  out.marks = Object.fromEntries(Object.entries(!flip ? M : { A: mirror(M.B || M.A), B: mirror(M.B ? M.A : M.A), C: M.C && mirror(M.C), D: M.D && mirror(M.D) }).filter(([, m]) => m)); for (const [k, at] of Object.entries(s.marks || {})) if (out.marks[k]) out.marks[k] = [...at, ...out.marks[k].slice(3)];
  out.spot = [n(spot[0]), spot[1]];
  (def.mid || []).forEach(([id, x, z, ry, opt], i) => { const key = `m${i}`, holds = def.top && PROPS[id]?.top && Math.abs(x - spot[0]) < 0.1 && Math.abs(z - spot[1]) < 0.1; if (gone.has(key)) { if (holds) { out.top = def.top > 0.65 ? 0 : def.top; out.on = []; } return; } const at = moved[key] || [n(x), z, n(ry)]; if (holds) out.spot = [at[0], at[1]]; mid.push([id, ...at, { ...opt, key }]); });
  for (const side of ['back', 'left', 'right']) out[side] = []; for (const side of ['back', 'left', 'right']) (def[side] || []).forEach(([id, at, opt], i) => { const key = `${side[0]}${i}`; if (gone.has(key)) return; const to = !flip ? side : { back: 'back', left: 'right', right: 'left' }[side], m = moved[key]; if (m && !PROPS[id]?.wall) mid.push([id, ...m, { ...opt, key }]); else out[to].push([id, m ? (to === 'back' ? m[0] : m[1]) : side === 'back' ? n(at) : at, { ...opt, key }]); });
  (s.added || []).forEach(([id, x, z, ry], i) => { const key = `a${i}`; if (!PROPS[id] || gone.has(key)) return; const m = moved[key] || [x, z, ry]; PROPS[id].wall ? def.in && out.back.push([id, m[0], { key }]) : mid.push([id, ...m, { key }]); });
  out.mid = mid; if (!flip) return out;
  out.over = (def.over || []).map(([id, x, y, z, ry, o]) => [id, -x, y, z, n(ry), o]); if (out.on === def.on) out.on = (def.on || []).map(([id, x, z, ry, o]) => [id, -x, z, n(ry), o]); out.window = (out.window || []).map((w) => ({ ...w, side: { back: 'back', left: 'right', right: 'left' }[w.side], x: w.side === 'back' ? -w.x : w.x })); out.lamp = (def.lamp || []).map(([x, z]) => [n(x), z]); out.light = (def.light || []).map(([x, y, z]) => [n(x), y, z]); out.extras = (def.extras || []).map(mirror); if (def.enter) out.enter = [-def.enter[0], def.enter[1]]; if (def.cover) out.cover = [-def.cover[1], -def.cover[0], def.cover[2], def.cover[3]]; return out;
}
/** 좌우를 바꿀 때는 옮겨 둔 것도 함께 뒤집는다 */
export function flipSet(set) { const f = ([x, z, ry]) => [-x, z, -ry], all = (o = {}) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)])), m = all(set.marks); return { ...set, mirror: !set.mirror, moved: all(set.moved), added: (set.added || []).map(([id, ...p]) => [id, ...f(p)]), marks: { ...(m.B && { A: m.B }), ...(m.A && { B: m.A }), ...(m.C && { C: m.C }), ...(m.D && { D: m.D }) } }; }

// ── 평면도 ──
const NS = 'http://www.w3.org/2000/svg', svg = (tag, a = {}, ...kids) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) if (v !== null && v !== undefined) n.setAttribute(k, v); n.append(...kids); return n; };
/** 위에서 본 세트. 물건, 배우, 카메라를 끌어 옮긴다. on.move(kind, key, [x, z, ry]), on.pick(kind, key) */
export function floorplan(film, { cam, picked, moveCam, on }) {
  const { stage, plan } = film, S = stage.size, [x0, x1, z0, z1] = S ? [-S[0] / 2 - 0.15, S[0] / 2 + 0.15, S[1] - 0.15, S[2] + 0.15] : [-6.5, 6.5, -5, 4.2], root = svg('svg', { viewBox: `${x0} ${z0} ${x1 - x0} ${z1 - z0}`, class: 'plan', role: 'group', 'aria-label': '위에서 본 세트' }); let drag = null;
  const spot = (e) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(root.getScreenCTM().inverse()); return [p.x, p.y]; };
  root.append(svg('rect', { x: x0, y: z0, width: x1 - x0, height: z1 - z0, class: S ? 'room' : 'ground' }));
  const thing = (kind, key, label, at, shape, still) => { const g = svg('g', { class: `${kind}${picked === key ? ' picked' : ''}${still ? ' still' : ''}`, transform: `translate(${at[0]} ${at[1]})`, ...(still ? {} : { tabindex: 0, role: 'button', 'aria-label': label }) }, svg('title', {}, label), ...shape); root.append(g); if (still) return; const put = (p) => { at = p; g.setAttribute('transform', `translate(${p[0]} ${p[1]})`); }, keep = ([x, z, ry]) => [+Math.min(x1 - 0.2, Math.max(x0 + 0.2, x)).toFixed(2), +Math.min(z1 - 0.2, Math.max(z0 + 0.2, z)).toFixed(2), ry];
    g.addEventListener('pointerdown', (e) => { e.preventDefault(); const p = spot(e); drag = { from: p, was: at, moved: false }; g.setPointerCapture(e.pointerId); }); g.addEventListener('pointermove', (e) => { if (!drag) return; const p = spot(e), dx = p[0] - drag.from[0], dz = p[1] - drag.from[1]; if (Math.hypot(dx, dz) > 0.06) drag.moved = true; if (drag.moved) { put(keep([drag.was[0] + dx, drag.was[1] + dz, at[2]])); if (kind === 'cam') on.move(kind, key, at, true); } }); g.addEventListener('pointerup', () => { if (!drag) return; const m = drag.moved; drag = null; m ? on.move(kind, key, at) : on.pick(kind, key); }); g.addEventListener('pointercancel', () => { if (drag) put(drag.was); drag = null; });
    g.addEventListener('keydown', (e) => { const d = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key]; if (d) { e.preventDefault(); on.move(kind, key, keep([at[0] + d[0], at[1] + d[1], at[2]])); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); on.pick(kind, key); } }); };
  const deg = (ry) => -ry * 180 / Math.PI;
  for (const it of [...stage.items].sort((a, b) => b.w * b.d - a.w * a.d)) { if (it.small || ['pendant', 'panel', 'chair', 'officechair', 'desk', 'stool', 'pilotchair'].includes(it.id) && !it.key) continue; const w = Math.min(it.w, x1 - x0), d = Math.max(0.12, it.d), size = Math.min(0.3, Math.max(0.17, w / Math.max(2, it.name.length))); thing('item', it.key, it.name, [it.x, it.z, it.ry], [svg('rect', { x: -w / 2, y: -d / 2, width: w, height: d, rx: 0.04, transform: `rotate(${deg(it.ry)})` }), svg('text', { 'font-size': size, y: size * 0.35 }, it.name.length * size > w * 1.7 && w < 0.7 ? it.name.slice(0, 2) : it.name)], !it.key || moveCam); }
  plan.people.forEach((name, i) => { const k = 'ABCD'[i], m = stage.marks[k]; if (!m) return; thing('who', k, `${name} 자리`, [m[0], m[1], m[2]], [svg('path', { d: 'M -0.12 0.2 L 0 0.42 L 0.12 0.2 Z', transform: `rotate(${deg(m[2])})` }), svg('circle', { r: 0.24 }), svg('text', { 'font-size': 0.2, y: 0.07 }, name.slice(0, 3))], moveCam); });
  if (cam) { const a = Math.atan2(cam.at.x - cam.pos.x, cam.at.z - cam.pos.z), half = Math.atan(Math.tan(cam.fov * Math.PI / 360) * 1.85), L = 1.5; thing('cam', 'cam', '카메라', [cam.pos.x, cam.pos.z, 0], [svg('path', { class: 'sight', d: `M 0 0 L ${Math.sin(a - half) * L} ${Math.cos(a - half) * L} L ${Math.sin(a + half) * L} ${Math.cos(a + half) * L} Z` }), svg('circle', { r: 0.2 })], !moveCam); }
  return root;
}
