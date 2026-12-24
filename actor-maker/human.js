// 배우 한 사람을 숫자 묶음으로 받아 3D 사람으로 만든다. 얼굴을 바꾸면 머리카락과 옷도 같은 점을 따라가므로 따로 맞출 일이 없다
import * as THREE from 'three';
import { drawFace, AREA } from './face.js';
import { camera, uniforms, aim, GLSL, GRAIN, LIT, growShell, growWisps, shellMaterial, volume, growBack, flipSide, hem, fleshDepth, pixels, drape, tailor, trace } from './photo.js';
import { growHair, hairMaterial, scalp, STYLES, field } from './hair.js';
export { STYLES, field, BODY as RAW };

const DATA = new URL('data/', import.meta.url);
const TYPE = { float32: Float32Array, uint32: Uint32Array, uint16: Uint16Array, int16: Int16Array, uint8: Uint8Array };
const M = 0.1; // 원본 자료의 1은 10cm다. 화면에서는 1을 1m로 쓴다

// ── 파일 읽기 ──
const files = new Map();
let onBytes = () => {};
export const watchLoading = (f) => { onBytes = f; };
const keep = (key, make) => { if (!files.has(key)) files.set(key, make().catch((e) => { files.delete(key); throw e; })); return files.get(key); };
const bin = (name) => keep(name, async () => {
  const res = await fetch(new URL(`${name}.bin`, DATA));
  if (!res.ok) throw new Error(`${name} 파일을 받지 못했습니다`);
  const raw = await res.arrayBuffer(); onBytes(raw.byteLength);
  const b = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  const out = { meta: h.meta };
  for (const [key, type, at, len] of h.arrays) out[key] = new TYPE[type](b, 4 + n + at, len);
  return out;
});
const image = (name) => keep(`${name}.webp`, () => new Promise((ok, no) => {
  const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error(`${name} 그림을 받지 못했습니다`)); im.src = new URL(`${name}.webp`, DATA);
}));
const texture = (name, color = true) => keep(`t:${name}`, async () => {
  const t = new THREE.Texture(await image(name));
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t;
});
export const LIST = await (await fetch(new URL('list.json', DATA))).json();
const [BODY, DETAIL, FACE] = await Promise.all(['body', 'detail', 'face'].map(bin));
const COUNT = BODY.pos.length / 3;

// ── 모양 계산 ──
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
function add(P, set, key, w) {
  const at = set.meta.at[key]; if (!at || !w) return;
  const k = w * set.meta.step / 1000, { i, x, y, z } = set;
  for (let n = at[0], end = at[0] + at[1]; n < end; n++) { const v = i[n] * 3; P[v] += x[n] * k; P[v + 1] += y[n] * k; P[v + 2] += z[n] * k; }
}
// 원본 자료가 1살, 10살, 25살, 90살 몸을 갖고 있다. 그 사이 나이는 둘을 섞는다
const AGES = [['baby', 1], ['child', 10], ['young', 25], ['old', 90]];
function ageMix(age) {
  for (let i = 0; i < 3; i++) if (age <= AGES[i + 1][1]) { const t = clamp((age - AGES[i][1]) / (AGES[i + 1][1] - AGES[i][1])); return [[AGES[i][0], 1 - t], [AGES[i + 1][0], t]].filter((a) => a[1] > 0.001); }
  return [['old', 1]];
}
const three = (v) => (v < 0.5 ? [['min', 1 - v * 2], ['average', v * 2]] : [['average', 2 - v * 2], ['max', v * 2 - 1]]).filter((a) => a[1] > 0.001);
const races = (a) => { const s = a.asian + a.caucasian + a.african || 1; return [['asian', a.asian / s], ['caucasian', a.caucasian / s], ['african', a.african / s]].filter((r) => r[1] > 0.001); };
const sexes = (a) => [['female', 1 - a.gender], ['male', a.gender]].filter((g) => g[1] > 0.001);

export async function shapeOf(a) {
  const P = new Float32Array(BODY.pos);
  const parts = sexes(a).flatMap(([g, gw]) => ageMix(a.age).map(([n, aw]) => [`macro-${g}-${n}`, gw * aw]));
  const sets = await Promise.all(parts.map(([n]) => bin(n)));
  parts.forEach(([, w], k) => {
    for (const [r, rw] of races(a)) add(P, sets[k], r, w * rw);
    for (const [m, mw] of three(a.muscle)) for (const [f, fw] of three(a.fat)) add(P, sets[k], `${m}-${f}`, w * mw * fw);
  });
  for (const [key, v] of Object.entries(a.parts)) {
    const d = PART[key]; if (!d || !v) continue;
    for (const t of v < 0 ? d.lo : d.hi) add(P, DETAIL, t, Math.abs(v) * d.gain);
  }
  // 사람 얼굴은 좌우가 조금씩 다르다. 배우마다 정해진 씨앗값으로 늘 같은 비대칭이 나온다
  if (a.uneven) { const r = seeded(a.seed); for (const t of UNEVEN) add(P, DETAIL, `${t}-${r() < 0.5 ? 'l' : 'r'}`, a.uneven * r()); }
  // 키는 cm로 받는다. 키에 따라 달라지는 비율을 먼저 섞고, 그걸로 모자라면 전체 크기로 맞춘다
  const now = tallOf(P), side = a.cm < now ? 'min' : 'max', Q2 = new Float32Array(P);
  parts.forEach(([, w], k) => { for (const [m, mw] of three(a.muscle)) for (const [f, fw] of three(a.fat)) add(Q2, sets[k], `${m}-${f}-${side}`, w * mw * fw); });
  const t = clamp((a.cm - now) / (tallOf(Q2) - now)); for (let i = 0; i < P.length; i++) P[i] += (Q2[i] - P[i]) * t;
  const size = a.cm / tallOf(P); for (let i = 0; i < P.length; i++) P[i] *= size;
  // 원본 자료는 윗니가 입술 뒤로 숨고 아랫니가 앞에 보인다. 웃을 때 윗니가 보이게 내린다
  for (let i = 15060; i < 15128; i++) { P[i * 3 + 1] -= 0.045; P[i * 3 + 2] -= 0.03; } for (let i = 14992; i < 15060; i++) { P[i * 3 + 1] -= 0.09; P[i * 3 + 2] -= 0.05; } for (let i = 13380; i < 13606; i++) { P[i * 3 + 1] -= 0.05 + 0.2 * smooth(0.7, 1.1, P[i * 3 + 2]); P[i * 3 + 2] -= 0.13; }
  if (a.sculpt) { const d = a.sculpt; for (let i = 0; i < P.length; i++) P[i] += d[i]; for (let i = 13380; i < 15128; i++) if (i < 13606 || i >= 14992) P[i * 3] += 0.022; } // 얼굴을 빚으면서 옮겨 간 입 한가운데로 혀와 치아를 맞춘다
  if (a.neck) { // 어깨를 내려 목을 길게 한다. 머리는 그대로 두고 발은 제자리에 둔다
    const name = BODY.meta.bones.map((b) => b.name), H = name.indexOf('head'), N = name.indexOf('neck_01'), high = middle(P, BODY.meta.bones[H].head)[1], base = middle(P, BODY.meta.bones[N].head)[1]; let low = 1e9; for (let i = 0; i < 13380; i++) low = Math.min(low, P[i * 3 + 1]);
    for (let i = 0; i < P.length / 3; i++) { const y = P[i * 3 + 1]; let w = 0, own = 0; for (let k = 0; k < 4; k++) { const b = BODY.bone[i * 4 + k], q = BODY.weight[i * 4 + k] / 255; own += q; w += q * (b === H ? 0 : b === N ? 0.5 : 1); } if (own < 0.5) w = 1 - smooth(base, high, y); P[i * 3 + 1] -= a.neck * w * smooth(low, base, y); }
  }

  return P;
}
export function tallOf(P) { let lo = 1e9, hi = -1e9; for (let i = 1; i < 13380 * 3; i += 3) { if (P[i] < lo) lo = P[i]; if (P[i] > hi) hi = P[i]; } return (hi - lo) * 10; }
export const seeded = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const UNEVEN = Object.keys(DETAIL.meta.at).filter((k) => /^asym-.*-l$/.test(k)).map((k) => k.slice(0, -2));
const middle = (P, list) => { const c = [0, 0, 0]; for (const i of list) for (let k = 0; k < 3; k++) c[k] += P[i * 3 + k]; return c.map((v) => v / list.length); };

// ── 고칠 수 있는 부위 목록. [이름표, 왼쪽 끝, 오른쪽 끝, 줄일 때 쓰는 변형, 늘릴 때 쓰는 변형]. l-로 시작하면 반대쪽도 함께 바뀐다 ──
const ud = (k) => [`${k}-down`, `${k}-up`], di = (k) => [`${k}-decr`, `${k}-incr`], io = (k) => [`${k}-in`, `${k}-out`], one = (k) => [null, k];
export const GROUPS = {
  얼굴형: [['얼굴 폭', '좁게', '넓게', ...di('head-scale-horiz')], ['얼굴 길이', '짧게', '길게', ...di('head-scale-vert')], ['얼굴 살', '마르게', '통통하게', ...di('head-fat')],
    ['이마 높이', '낮게', '높게', ...di('forehead-scale-vert')], ['이마 볼록함', '납작하게', '볼록하게', 'forehead-trans-backward', 'forehead-trans-forward'], ['관자놀이', '꺼지게', '차게', ...di('forehead-temple')],
    ['뒤통수', '납작하게', '나오게', ...di('head-back-scale-depth')], ['달걀형', '', '', ...one('head-oval')], ['둥근형', '', '', ...one('head-round')], ['긴 네모형', '', '', ...one('head-rectangular')],
    ['네모형', '', '', ...one('head-square')], ['아래가 넓은 세모형', '', '', ...one('head-triangular')], ['역세모형', '', '', ...one('head-invertedtriangular')], ['마름모형', '', '', ...one('head-diamond')]],
  눈: [['눈 앞쪽 뜬 정도', '가늘게', '크게', ...di('l-eye-height1')], ['눈 뒤쪽 뜬 정도', '가늘게', '크게', ...di('l-eye-height3')], ['눈 크기', '작게', '크게', ...di('l-eye-scale'), 2], ['눈 뜬 정도', '가늘게', '동그랗게', ...di('l-eye-height2')], ['눈 사이', '가깝게', '멀게', ...io('l-eye-trans')], ['눈 높이', '아래로', '위로', ...ud('l-eye-trans')],
    ['눈꼬리', '처지게', '올라가게', ...ud('l-eye-corner1')], ['눈 앞머리', '아래로', '위로', ...ud('l-eye-corner2')], ['눈 바깥 길이', '짧게', '길게', ...io('l-eye-push1')], ['눈 안쪽 길이', '짧게', '길게', ...io('l-eye-push2')],
    ['앞머리 덮개', '트이게', '덮이게', ...io('l-eye-epicanthus')], ['눈두덩 주름', '낮게', '높게', ...ud('l-eye-eyefold')], ['눈두덩', '꺼지게', '도톰하게', 'l-eye-eyefold-concave', 'l-eye-eyefold-convex'],
    ['눈밑 살', '없게', '도톰하게', ...di('l-eye-bag')], ['눈밑 처짐', '덜하게', '더하게', ...di('l-eye-bag-height')]],
  눈썹: [['눈썹 높이', '낮게', '높게', ...ud('eyebrows-trans')], ['눈썹 기울기', '처지게', '치켜들게', ...ud('eyebrows-angle')], ['눈썹 뼈', '들어가게', '나오게', 'eyebrows-trans-backward', 'eyebrows-trans-forward']],
  코: [['코 아래 너비', '좁게', '넓게', ...di('nose-width3')], ['코 길이', '짧게', '길게', ...di('nose-scale-vert')], ['코 너비', '좁게', '넓게', ...di('nose-scale-horiz')], ['코 높이', '낮게', '높게', ...di('nose-scale-depth')], ['콧대 시작', '낮게', '높게', ...di('nose-greek')],
    ['콧대 굴곡', '오목하게', '볼록하게', 'nose-curve-concave', 'nose-curve-convex'], ['매부리', '없게', '있게', ...di('nose-hump')], ['콧대 위 너비', '좁게', '넓게', ...di('nose-width1')], ['콧대 가운데 너비', '좁게', '넓게', ...di('nose-width2')],
    ['코끝 방향', '내려가게', '올라가게', ...ud('nose-point')], ['코끝 너비', '뾰족하게', '뭉툭하게', ...di('nose-point-width')], ['콧방울', '작게', '크게', ...di('nose-flaring')], ['콧구멍 너비', '좁게', '넓게', ...di('nose-nostrils-width')], ['코 위치', '아래로', '위로', ...ud('nose-trans')]],
  입: [['입 너비', '좁게', '넓게', ...di('mouth-scale-horiz')], ['입 위치', '아래로', '위로', ...ud('mouth-trans')], ['입꼬리', '처지게', '올라가게', ...ud('mouth-angles')], ['윗입술 두께', '얇게', '두껍게', ...di('mouth-upperlip-height')], ['윗입술 볼륨', '납작하게', '도톰하게', ...di('mouth-upperlip-volume')],
    ['아랫입술 두께', '얇게', '두껍게', ...di('mouth-lowerlip-height')], ['아랫입술 볼륨', '납작하게', '도톰하게', ...di('mouth-lowerlip-volume')], ['윗입술 산', '밋밋하게', '또렷하게', ...di('mouth-cupidsbow')], ['인중', '평평하게', '깊게', 'mouth-philtrum-volume-incr', 'mouth-philtrum-volume-decr'],
    ['입가 주름', '없게', '깊게', 'mouth-laugh-lines-out', 'mouth-laugh-lines-in'], ['입매 나오기', '들어가게', '나오게', ...di('mouth-scale-depth')]],
  '턱과 볼': [['턱 너비', '좁게', '넓게', ...di('chin-width')], ['턱 길이', '짧게', '길게', ...di('chin-height')], ['턱끝', '들어가게', '나오게', ...di('chin-prominent')], ['아래턱', '들어가게', '나오게', ...di('chin-prognathism')], ['턱뼈 각', '부드럽게', '각지게', ...di('chin-bones')],
    ['턱선', '올라가게', '내려가게', ...di('chin-jaw-drop')], ['세모 턱', '', '', ...one('chin-triangle')], ['턱 갈라짐', '없게', '있게', ...di('chin-cleft')], ['턱밑 살', '없게', '있게', ...di('neck-double')], ['광대', '작게', '크게', ...di('l-cheek-bones')], ['볼살', '홀쭉하게', '통통하게', ...di('l-cheek-volume')], ['앞볼', '꺼지게', '차게', ...di('l-cheek-inner')], ['볼 높이', '아래로', '위로', ...ud('l-cheek-trans')]],
  귀: [['귀 크기', '작게', '크게', ...di('l-ear-scale')], ['귀 벌어짐', '붙게', '벌어지게', ...di('l-ear-wing')], ['귓불', '작게', '크게', ...di('l-ear-lobe')], ['귀 길이', '짧게', '길게', ...di('l-ear-scale-vert')], ['귀 기울기', '뒤로', '앞으로', 'l-ear-rot-backward', 'l-ear-rot-forward']],
  몸: [['어깨 너비', '좁게', '넓게', ...di('measure-shoulder-dist')], ['윗몸 너비', '좁게', '넓게', ...di('torso-scale-horiz')], ['윗몸 두께', '얇게', '두껍게', ...di('torso-scale-depth')], ['윗몸 길이', '짧게', '길게', ...di('torso-scale-vert')], ['허리', '가늘게', '굵게', ...di('measure-waist-circ')],
    ['배', '들어가게', '나오게', 'stomach-tone-incr', 'stomach-tone-decr'], ['골반', '좁게', '넓게', ...di('hip-scale-horiz')], ['목 길이', '짧게', '길게', ...di('neck-scale-vert')], ['목 굵기', '가늘게', '굵게', ...di('neck-scale-horiz')], ['윗팔 굵기', '가늘게', '굵게', ...di('l-upperarm-fat')],
    ['허벅지 굵기', '가늘게', '굵게', ...di('l-upperleg-fat')], ['허벅지 길이', '짧게', '길게', ...di('upperlegs-height')], ['종아리 길이', '짧게', '길게', ...di('lowerlegs-height')], ['손 크기', '작게', '크게', ...di('l-hand-scale')]],
};
const both = (k) => (!k ? [] : k.startsWith('l-') ? [k, `r-${k.slice(2)}`] : [k]).map((n) => { if (!DETAIL.meta.at[n]) throw new Error(`없는 변형: ${n}`); return n; });
export const PART = {};
for (const [group, rows] of Object.entries(GROUPS)) for (const [name, lo, hi, a, b, gain = 1] of rows) PART[name] = { gain, group, name, loText: lo, hiText: hi, lo: both(a), hi: both(b), half: !a };

// 얼굴의 한 점을 짚으면 어느 부위인지. 그 점을 가장 크게 움직이는 묶음이 그 부위다
let owner;
export function areaAt(v) {
  if (!owner) {
    const names = ['눈', '눈썹', '코', '입', '턱과 볼', '귀'], best = new Float32Array(COUNT); owner = new Array(COUNT).fill('얼굴형');
    for (const g of names) for (const d of Object.values(PART).filter((q) => q.group === g)) for (const k of [...d.lo, ...d.hi]) {
      const [at, len] = DETAIL.meta.at[k], { i, x, y, z } = DETAIL; let top = 1; for (let n = at; n < at + len; n++) top = Math.max(top, Math.hypot(x[n], y[n], z[n]));
      for (let n = at; n < at + len; n++) { const s = Math.hypot(x[n], y[n], z[n]) / top; if (s > 0.25 && s > best[i[n]]) { best[i[n]] = s; owner[i[n]] = g; } }
    }
  }
  return owner[v];
}

// 원본 자료에 없는 움직임. 웃을 때 윗입술이 들리고 볼이 올라가야 자연스럽다
const OWN = (() => {
  const open = new Float32Array(COUNT * 3), P = BODY.pos, lip = [], cheek = []; add(open, FACE, 'asian/mouth-open', 1);
  for (let i = 0; i < 13380; i++) {
    const X = P[i * 3], x = Math.abs(X), y = P[i * 3 + 1], z = P[i * 3 + 2]; if (z < 0.9 || y < 6.3 || y > 7.3) continue;
    if (y > 6.55 && y < 6.9 && x < 0.27 && z > 1.3 && Math.abs(open[i * 3 + 1]) < 0.05) lip.push([i, 0, 0.075 * (1 - (x / 0.27) ** 2) * smooth(6.88, 6.68, y), -0.012]);
    const g = Math.exp(-(((x - 0.38) / 0.17) ** 2) - ((y - 6.98) / 0.15) ** 2); if (g > 0.03) cheek.push([i, Math.sign(X) * 0.012 * g, 0.05 * g, 0.04 * g]);
  }
  return { 'lip-up': lip, 'cheek-up': cheek };
})();
// 감은 눈. 원본 변형은 윗눈꺼풀이 아래에 닿기 전에 멈춰서 흰자가 샌다. 눈꺼풀 끝을 아랫눈꺼풀 위까지 내리려고 두 선을 이루는 점과 눈꺼풀 점마다 따라 내려갈 비율과 실제로 움직이는 정도를 적어 둔다
const SHUT = (() => {
  const P = BODY.pos, share = new Float32Array(26760), top = [6847, 6844, 6841, 6838, 6785, 6784, 6790, 6793, 6796, 6799, 6802, 6805], low = [6848, 6837, 6834, 6831, 6828, 6825, 6820, 6817, 6811], sides = [];
  const twin = (v) => { let b = 0, d = 1e9; for (let i = 0; i < 13380; i++) { const e = Math.hypot(P[i * 3] + P[v * 3], P[i * 3 + 1] - P[v * 3 + 1], P[i * 3 + 2] - P[v * 3 + 2]); if (e < d) { d = e; b = i; } } return b; };
  for (const [k, sign] of [['left', 1], ['right', -1]]) {
    const move = new Float32Array(COUNT * 3); add(move, FACE, `asian/eye-${k}-closure`, 1); const rim = (sign > 0 ? top : top.map(twin)), under = (sign > 0 ? low : low.map(twin)), list = [];
    const far = (v) => Math.hypot(move[v * 3], move[v * 3 + 1], move[v * 3 + 2]), at = curve(rim.map((v) => [P[v * 3] * sign, far(v)]));
    for (let i = 0; i < 13380; i++) { const d = far(i); if (d < 0.002 || P[i * 3] * sign < 0 || move[i * 3 + 1] > 0) continue; const w = Math.min(1, d / (at(P[i * 3] * sign) + 0.004)); share[i * 2] = w; share[i * 2 + 1] = Math.min(1, d / 0.05); list.push([i, w]); }
    sides.push({ sign, rim, under, list });
  }
  return { share, sides };
})();
// 그림을 입힌 배우의 눈알을 앞으로 내는 길이. 원본은 눈꺼풀 뒤로 꺼져 있어 옆에서 보이지 않는다
const EYE_OUT = 0.05;
/** x 차례로 늘어선 점들을 곧은 선으로 이어 그 사이 값을 읽는다 */
function curve(pts) { const p = [...pts].sort((a, b) => a[0] - b[0]); return (x) => { if (x <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (x < p[i][0]) { const t = (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t; } return p[p.length - 1][1]; }; }
// ── 표정. 얼굴 근육 이름으로 된 원본 변형을 섞는다 ──
const lr = (k, w) => ({ [k.replace('*', 'left')]: w, [k.replace('*', 'right')]: w });
export const FACES = {
  무표정: {}, 미소: { 'mouth-corner-puller': 0.42, 'mouth-retraction': 0.55, 'cheek-up': 0.7, ...lr('eye-*-slit', 0.16) }, '크게 웃음': { 'mouth-corner-puller': 0.72, 'mouth-retraction': 0.8, 'mouth-open': 0.13, 'lip-up': 0.6, 'cheek-up': 1, ...lr('eye-*-slit', 0.4) },
  슬픔: { 'mouth-depression': 0.7, ...lr('eyebrows-*-inner-up', 1), ...lr('eye-*-slit', 0.3) }, 화남: { ...lr('eyebrows-*-down', 0.8), ...lr('nose-*-elevation', 0.35), 'mouth-compression': 0.3, 'mouth-depression': 0.45, ...lr('eye-*-slit', 0.24) },
  놀람: { ...lr('eyebrows-*-up', 1), ...lr('eye-*-opened-up', 0.85), 'mouth-open': 0.36 }, 참는중: { 'mouth-compression': 0.9, ...lr('eyebrows-*-inner-up', 0.5), ...lr('eyebrows-*-down', 0.4) }, 못마땅: { 'mouth-upward-retraction': 0.4, 'eyebrows-left-extern-up': 0.8, 'eyebrows-right-down': 0.7, ...lr('eye-*-slit', 0.4) },
};

// ── 피부. 나이와 얼굴 계열이 다른 그림 여러 장을 섞어 한 장으로 굽는다 ──
function skinMix(a) {
  const t = a.age < 32 ? [['young', 1]] : a.age < 50 ? [['young', (50 - a.age) / 18], ['middleage', (a.age - 32) / 18]] : a.age < 72 ? [['middleage', (72 - a.age) / 22], ['old', (a.age - 50) / 22]] : [['old', 1]];
  const g = a.age < 14 ? [['female', 1]] : sexes(a);
  return t.flatMap(([n, w]) => races(a).flatMap(([r, rw]) => g.map(([s, gw]) => [`skin-${n}_${r}_${s}`, w * rw * gw]))).filter((m) => m[1] > 0.02);
}
async function paintSkin(canvas, a) {
  const mix = skinMix(a), pics = await Promise.all(mix.map(([n]) => image(n)));
  const c = canvas.getContext('2d'); let sum = 0;
  mix.forEach(([, w], i) => { sum += w; c.globalAlpha = w / sum; c.drawImage(pics[i], 0, 0, canvas.width, canvas.height); }); c.globalAlpha = 1;
  // 볼 언저리 평균색. 이 색으로 나눠 얼룩만 남긴다
  const s = document.createElement('canvas'); s.width = s.height = 1; const k = s.getContext('2d', { willReadFrequently: true }), W = canvas.width; k.imageSmoothingQuality = 'high'; const px = [0, 0, 0]; for (let i = 0; i < 40; i++) { k.drawImage(canvas, (0.83 + (i % 8) * 0.008) * W, (0.4 + Math.floor(i / 8) * 0.03) * W, W * 0.008, W * 0.03, 0, 0, 1, 1); const d = k.getImageData(0, 0, 1, 1).data; for (let q = 0; q < 3; q++) px[q] += d[q] / 40; }
  return new THREE.Color().setRGB(px[0] / 255, px[1] / 255, px[2] / 255, THREE.SRGBColorSpace);
}
// 살결. 피부 그림만으로는 가까이 찍을 때 뭉개져 보여서 잔 요철을 더한다
const pores = (() => {
  const n = 256, r = seeded(7), h = new Float32Array(n * n).fill(0.6);
  for (let k = 0; k < 2600; k++) { const x = r() * n, y = r() * n, s = 1.1 + r() * 1.7, d = 0.25 + r() * 0.45; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const q = ((Math.floor(y + j) + n) % n) * n + (Math.floor(x + i) + n) % n; h[q] -= d * Math.exp(-(i * i + j * j) / (s * s)); } }
  const px = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { px[i * 4] = clamp(h[i] + (r() - 0.5) * 0.12) * 255; px[i * 4 + 1] = r() * 255; px[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(px, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
})();
// 살은 빛을 조금 통과시켜 그늘 가장자리가 붉다. 이게 없으면 플라스틱 인형처럼 보인다
const softLight = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = dotNL * directLight.color;\n#define SOFT\nvec3 wrap = vec3( 0.36, 0.24, 0.21 ); vec3 soft = clamp( ( dot( geometryNormal, directLight.direction ) + wrap ) / ( 1.0 + wrap ), 0.0, 1.0 ); vec3 softLight = soft * soft * ( 1.0 + wrap * 0.4 ) * directLight.color;').replace('reflectedLight.directDiffuse += irradiance *', 'reflectedLight.directDiffuse += softLight *')); };
// 아주 얇은 면은 깊이가 틀어져 살 앞으로 점처럼 튀어나온다. 제자리의 깊이와 다르면 버린다
const STRAY = '{ vec3 un = cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ); if ( !( abs( normalize( un ).z ) > 0.12 ) ) discard; }\n';
function skinMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0, envMapIntensity: 0.85 }), col = (v) => ({ value: new THREE.Color(v) }), num = (v) => ({ value: v });
  const u = m.userData.u = { eyePhoto: { value: null }, facing: { value: 0 }, exact: { value: 0 }, still: { value: 0 }, stare: { value: 0 }, aside: { value: 0 }, headBack: { value: new THREE.Matrix4() }, seat: { value: new THREE.Matrix3() }, crown: { value: new THREE.Vector3() }, shut: { value: 0 }, droop: { value: 0 }, grin: { value: 0 }, skinColor: col('#e8c9b8'), mean: col('#c9a184'), clean: num(0.7), lip: col('#a03c46'), lipOn: num(0), lipFade: num(0.5), beard: num(0), beardColor: col('#1c1714'), scalpOn: num(1), rough: num(0.5), lips: num(null), pores: num(pores), paint: num(null), tint: num(null), tintOn: num(0), gape: num(0), ...uniforms() };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); softLight(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float facing; uniform mat4 headBack; attribute vec4 zone; attribute float neck; attribute vec2 lidShare; attribute float inner; centroid varying float vInner; centroid varying float vNeck; centroid varying vec2 vLidShare; attribute vec3 front, rest, restN, twin, twinN, ear, earN; centroid varying vec4 vZone; centroid varying vec3 vFront, vRest, vRestN, vTwin, vTwinN;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = mix( objectNormal, earN, 1.0 - smoothstep( 0.05, 0.45, facing ) );').replace('#include <begin_vertex>', '#include <begin_vertex>\nvZone = zone; vInner = inner; vNeck = neck; vLidShare = lidShare; vFront = front; { float side = 1.0 - smoothstep( 0.05, 0.45, facing ); transformed += ear * side; vRest = rest + ear * side * 10.0; vRestN = mix( restN, earN, side ); } vTwin = twin; vTwinN = twinN;').replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvRest = mix( vRest, ( headBack * modelMatrix * vec4( transformed, 1.0 ) ).xyz * 10.0, neck * smoothstep( 0.9, 1.0, facing ) ); // 목은 고개와 다르게 돌아가므로 찍은 자리에서는 보이는 자리대로 그림을 얹는다');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      centroid varying vec4 vZone; centroid varying float vInner; centroid varying float vNeck; centroid varying vec2 vLidShare; uniform float shut, droop, grin; uniform vec3 crown; ${GRAIN} centroid varying vec3 vFront, vTwin, vTwinN; uniform float exact, stare, facing, aside, clean, gape, lipOn, lipFade, beard, rough, scalpOn; uniform vec3 skinColor, mean, lip, beardColor; uniform sampler2D lips, pores, paint, tint, eyePhoto; uniform float tintOn; float onLip; ${GLSL}`)
      .replace('#include <map_fragment>', `{ vec3 fine = texture2D( map, vMapUv ).rgb / mean, wide = texture2D( map, vMapUv, 4.6 ).rgb / mean; onLip = texture2D( lips, vMapUv ).r;
        // 원본 그림에서는 얼룩과 주름만 가져오고 살색은 따로 고른 색을 쓴다
        float flat_ = clean * ( 1.0 - vZone.z ); vec3 k = mix( fine, mix( vec3( 1.0 ), wide, 0.3 ) * mix( vec3( 1.0 ), fine / max( wide, 0.05 ), 0.25 ), flat_ );
        vec3 c = skinColor * mix( k, vec3( dot( k, vec3( 0.33 ) ) ), 0.35 * flat_ );
        float n1 = texture2D( pores, vMapUv * 23.0 ).g, hair = beard * vZone.x * ( 1.0 - onLip );
        c = mix( c, beardColor, clamp( hair * ( 0.35 + 0.7 * smoothstep( 0.35, 0.9, n1 ) ), 0.0, 0.92 ) );
        c = mix( c, beardColor * 0.3, scalpOn * vZone.y * 0.96 );
        vec2 f = ( vFront.xy - vec2( ${AREA.x.toFixed(2)}, ${AREA.y.toFixed(2)} ) ) / vec2( ${AREA.w.toFixed(2)}, ${AREA.h.toFixed(2)} );
        float inner = exp( - pow( ( vFront.y - 6.61 ) / 0.062, 2.0 ) ), shape = smoothstep( 0.25, 0.8, onLip );
        c = mix( c, lip * ( 0.75 + 0.35 * fine.g ), shape * lipOn * mix( 1.0, inner, lipFade ) );
        if ( tintOn > 0.0 ) c *= mix( vec3( 1.0 ), texture2D( tint, f ).rgb * 2.0, tintOn * vFront.z ); vec4 o = texture2D( paint, f ); c = mix( c, o.rgb, o.a * vFront.z );
        if ( photoOn > 0.5 ) { vec3 n = normalize( vRestN ), m = normalize( vTwinN ); vec4 a, b; // 그림에 안 보이는 쪽은 반대쪽을 뒤집어 쓴다
          bool lobe = vFront.x < -0.6 && vFront.y > 6.65 && vFront.y < 7.75 && vFront.z < 0.3; float under = lobe ? 1.0 : smoothstep( 0.45, 0.8, vNeck ); a = lookUp( vRest, n, under ); b = lookUp( vTwin, m, lobe ? 0.0 : under ); float wa = max( mix( smoothstep( -0.3, -0.02, a.a ), smoothstep( 0.05, 0.25, a.a ), smoothstep( 0.1, 0.35, b.a - a.a ) ), ( 1.0 - smoothstep( -0.1, 0.2, b.a ) ) * smoothstep( -0.9, -0.6, a.a ) ); wa = mix( wa, max( wa, smoothstep( -0.7, -0.35, a.a ) ), vNeck ); float ax = abs( vFront.x ); if ( vFront.z > 0.3 && ( ax > 0.08 && ax < 0.58 && vFront.y > 7.02 && vFront.y < 7.5 || ax < 0.34 && vFront.y > 6.4 && vFront.y < 6.85 ) ) wa = 1.0; if ( ax > 0.74 && vFront.y > 6.65 && vFront.y < 7.6 ) wa = vFront.x > 0.0 ? max( wa, smoothstep( -0.25, 0.0, a.a ) ) : wa; if ( lobe ) wa = smoothstep( -0.1, 0.1, a.a ); if ( vFront.z > 0.95 && vFront.y < 6.5 ) wa = max( wa, smoothstep( -0.6, -0.35, a.a ) ); if ( vFront.x > 0.3 ) wa = max( wa, smoothstep( -0.5, -0.2, a.a ) ); /* 눈꺼풀과 입술 안쪽 모서리는 늘 제자리 색을 쓴다 */ if ( vFront.x < -0.3 && vFront.y > 6.3 && vFront.z < 0.95 ) wa = smoothstep( -0.12, 0.06, a.a ); /* 귓속처럼 어디서도 안 보이는 살은 귀 그늘 색으로 채운다 */ float ear = step( 0.58, ax ) * step( 6.65, vFront.y ) * step( vFront.y, 7.7 ) * smoothstep( 0.36, 0.26, vFront.z ); if ( vFront.y > 6.95 ) { vec4 ha = hairOver( vRest, facing ), hb = hairOver( vTwin, facing ); a.rgb = mix( a.rgb, ha.rgb, smoothstep( 0.5, 1.0, ha.a ) * ( 1.0 - ear ) ); b.rgb = mix( b.rgb, hb.rgb, smoothstep( 0.4, 0.95, hb.a ) * ( 1.0 - ear ) ); } if ( vFront.x < 0.0 ) wa *= mix( 1.0, max( facing, smoothstep( 0.03, 0.09, dot( a.rgb, vec3( 0.333 ) ) ) ), ear ); /* 머리카락에 가린 살에는 머리카락 색을 비춘다 */ float mb = vFront.x < -0.3 ? smoothstep( -0.5, -0.2, b.a ) : smoothstep( 0.1, 0.45, b.a ); if ( vFront.x < -0.2 && vFront.y < 6.4 ) mb *= smoothstep( 0.17, 0.27, dot( b.rgb, vec3( 0.333 ) ) ); /* 목에 뒷머리 색이 얼룩지지 않게 한다 */ if ( vFront.x > 0.0 && ax < 0.36 && vFront.y > 6.4 && vFront.y < 6.95 && vFront.z > 0.3 ) { float far = smoothstep( 0.02, 0.1, vFront.x ) * smoothstep( 8.085, 8.115, vRest.y ) * smoothstep( 8.26, 8.2, vRest.y ) * smoothstep( 0.36, 0.3, ax ) * smoothstep( 1.42, 1.62, b.r / max( b.g, 0.01 ) ) * smoothstep( 0.05, 0.0, dot( b.rgb - a.rgb, vec3( 0.333 ) ) ) * ( 1.0 - smoothstep( 0.8, 0.95, facing ) ); wa = mix( wa, 0.0, far ); if ( far > 0.0 ) mb = 1.0; } /* 왼쪽 윗입술은 그림에서 그늘져 있어 돌리면 흙빛으로 보인다. 오른쪽 입술 색을 비춰 쓴다 */ float wb = mb * ( 1.0 - wa ), wc = ( 1.0 - wa ) * ( 1.0 - mb ), head = smoothstep( 5.45, 5.8, vFront.y ) * step( 0.001, vFront.y );
          c = mix( plain * mix( vec3( 1.0 ), k, 0.5 ), a.rgb * wa + b.rgb * wb + mix( plain, vec3( 0.2, 0.135, 0.13 ), ear ) * wc, head ); { // 그림에 안 보이는 오른쪽 볼과 목은 뒤집은 색이 층져서 고른 살색으로 덮는다. 머리카락과 귀는 둔다
            float shell = smoothstep( 0.74, 0.82, ax ) * smoothstep( 0.4, 0.3, vFront.z ) * smoothstep( 6.6, 6.75, vFront.y ), low = smoothstep( 6.75, 6.45, vFront.y ), jaw = max( 1.0 - vNeck, smoothstep( 6.4, 6.75, vFront.y ) );
            float calmOn = smoothstep( -0.42 + 0.38 * low, -0.62 + 0.36 * low, vFront.x ) * smoothstep( 0.72, 0.36, a.a ) * ( 1.0 - shell ) * max( smoothstep( 0.05, 0.12, dot( c, vec3( 0.333 ) ) ), smoothstep( 6.86, 6.76, vFront.y ) ) * ( 1.0 - smoothstep( 0.9, 1.0, facing ) );
            calmOn = max( calmOn, smoothstep( -0.02, -0.15, vFront.x ) * max( smoothstep( -0.66, -0.58, vFront.x ), smoothstep( 6.62, 6.54, vFront.y ) ) * smoothstep( 0.2, 0.05, vFront.z ) * smoothstep( 7.05, 6.95, vFront.y ) * ( 1.0 - smoothstep( 0.9, 1.0, facing ) ) ); // 귀 뒤 목에 반대쪽 귀 그림이 비치지 않게 한다
            calmOn = max( calmOn, vNeck * smoothstep( 0.0, -0.3, vFront.x ) * smoothstep( 0.75, 0.4, a.a ) * ( 1.0 - smoothstep( 0.9, 1.0, facing ) ) );
            calmOn = max( calmOn, step( 0.3, vFront.x ) * max( smoothstep( 0.95, 0.25, vFront.z ) * smoothstep( 0.6, 0.25, a.a ), smoothstep( 0.55, 0.45, vFront.z ) * smoothstep( 0.55, 0.62, ax ) * smoothstep( 6.6, 6.7, vFront.y ) ) * ( 1.0 - shell ) * max( smoothstep( 7.3, 7.15, vFront.y ) * smoothstep( 0.012, 0.03, dot( c, vec3( 0.333 ) ) ), smoothstep( 6.86, 6.76, vFront.y ) ) * ( 1.0 - mix( smoothstep( 0.4, 0.68, facing ), smoothstep( 0.9, 1.0, facing ), max( smoothstep( 0.3, 0.7, vNeck ) * smoothstep( 0.4, 0.25, vFront.z ), ( 1.0 - smoothstep( -0.35, -0.2, vFront.z ) ) * ( 1.0 - smoothstep( 6.79, 6.83, vFront.y ) ) ) ) ) ); // 원본 가까이에서는 원본의 턱선을 남긴다. 왼쪽은 귀 앞과 턱 끝만 다듬는다
            c = mix( c, mix( vec3( 0.2, 0.15, 0.148 ), vec3( 0.365, 0.278, 0.28 ), jaw ) * ( 0.9 + 0.12 * smoothstep( 0.1, 0.9, vFront.z ) ) * mix( 0.42, 1.0, smoothstep( -0.72, -0.12, normalize( vRestN ).y ) ) * mix( 0.9, 1.06, smoothstep( -0.5, 0.6, normalize( vRestN ).z ) ), 0.92 * calmOn * step( 0.001, vFront.y ) ); }
          { vec2 d = vec2( vFront.y - 6.77, vFront.z - 0.84 ) / vec2( 0.2, 0.19 ); c *= 1.0 + 0.5 * exp( - dot( d, d ) ) * smoothstep( 0.34, 0.62, vFront.x ) * head * ( 1.0 - facing ); } // 그림에서 볼 옆에 진 그늘은 돌려 보면 얼룩으로 보인다. 찍은 자리를 벗어나면 걷어 낸다
          c = mix( c, vec3( 0.03, 0.02, 0.03 ), smoothstep( 0.985, 1.0, facing ) * head * smoothstep( -0.36, -0.46, vFront.x ) * step( vFront.y, 7.75 ) * max( step( vFront.y, 6.95 ), step( vFront.x, -0.68 ) ) * smoothstep( 6.05, 6.2, vFront.y ) * 0.8 * smoothstep( 0.24, 0.04, a.a ) * smoothstep( 0.4, 0.2, abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ) ) ); /* 그림의 얼굴 왼쪽 테두리에 있는 가는 그늘 */ c = mix( c, vec3( 0.012, 0.011, 0.013 ), step( 0.001, vFront.y ) * max( smoothstep( 0.25, 0.7, vZone.y ) * ( 1.0 - vFront.z ) * smoothstep( 7.6, 7.8, vFront.y ), smoothstep( 0.45, 0.58, ax ) * smoothstep( 7.8, 8.0, vFront.y ) ) ); /* 머리카락 사이로 맨살이 비치지 않게 머리 밑을 어둡게 둔다 */ }
        if ( photoOn > 0.5 && vRest.z > 0.9 && vRest.y > 8.6 && vRest.y < 9.15 ) { // 원본 가까이에서는 눈 둘레 살에도 원본 눈을 비춘다. 그래야 눈알과 아래 눈꺼풀이 이어진다
          vec3 q = refR * ( vRest - refO ); float w = refK.w - q.z; vec2 at = vec2( refK.x + refK.z * q.x / w, refK.y - refK.z * q.y / w ), e = at.x < 480.0 ? ( at - vec2( 306.0, 563.0 ) ) / vec2( 82.0, 40.0 ) : ( at - vec2( 640.0, 563.0 ) ) / vec2( 88.0, 40.0 );
          c = mix( c, texture2D( eyePhoto, vec2( at.x / 1040.0, 1.0 - at.y / 1250.0 ) ).rgb, max( smoothstep( 1.0, 0.75, length( e ) ) * max( smoothstep( 0.2, 0.9, exact ), smoothstep( 0.08, 0.5, facing ) * stare ), smoothstep( 1.0, 0.7, length( at.x < 480.0 ? ( at - vec2( 312.0, 512.0 ) ) / vec2( 100.0, 52.0 ) : ( at - vec2( 655.0, 510.0 ) ) / vec2( 125.0, 56.0 ) ) ) * smoothstep( 1.0, 1.25, length( e / vec2( 0.95, 0.62 ) ) + smoothstep( 0.0, 0.4, facing ) * max( stare, exact ) ) * mix( 0.75, 1.0, facing ) /* 눈꺼풀에 드리운 밝은 머리 가닥 */ ) * ( 1.0 - smoothstep( 0.0, 0.25, shut ) ) ); }
        if ( photoOn > 0.5 && facing < 0.6 && vRest.z > 1.25 && vRest.y > 8.8 && vRest.y < 9.1 ) { // 눈꺼풀 안쪽에는 그림 속 밝은 머리 가닥이 비쳐 있다. 돌려 보면 흰 줄로 늘어나므로 눈꺼풀 살색으로 덮는다
          vec2 e = vec2( abs( vRest.x ) - 0.36, vRest.y - 8.955 ) / vec2( 0.15, 0.09 ); float l = dot( c, vec3( 0.333 ) ); c = mix( c, mix( vec3( 0.19, 0.138, 0.14 ), vec3( 0.27, 0.2, 0.2 ), smoothstep( 0.36, 0.22, abs( vRest.x ) ) ) * mix( 1.0, 0.8, smoothstep( 8.94, 9.02, vRest.y ) ), 0.85 * smoothstep( 1.0, 0.5, length( e ) ) * smoothstep( 0.12, 0.2, l ) * ( 1.0 - smoothstep( 0.3, 0.6, facing ) ) ); }
        if ( photoOn > 0.5 && facing < 0.97 && vRest.y > 7.2 && vRest.y < 8.05 ) { // 턱 밑은 그림에 안 보인다. 턱선 그늘이 늘어나 멍처럼 보이므로 고른 그늘 살색으로 칠한다
          vec3 n = normalize( vRestN ); float dip = smoothstep( -0.25, -0.62, n.y ) * smoothstep( 8.02, 7.9, vRest.y ) * smoothstep( 7.2, 7.45, vRest.y ) * smoothstep( 0.1, 0.4, vRest.z ); dip = max( dip, smoothstep( 7.2, 7.5, vRest.y ) * smoothstep( 7.95, 7.75, vRest.y ) * smoothstep( 0.2, 0.5, vRest.z ) * smoothstep( 1.4, 1.25, vRest.z ) * smoothstep( -0.2, -0.45, ( normalize( vViewPosition ) * mat3( viewMatrix ) ).y ) );
          c = mix( c, mix( vec3( 0.4, 0.305, 0.305 ), vec3( 0.29, 0.21, 0.208 ), smoothstep( 1.45, 0.7, vRest.z ) ) * mix( 1.0, 0.68, smoothstep( 0.0, 0.5, facing ) * smoothstep( 0.05, 0.35, vRest.x ) ) /* 원본 가까이에서는 턱 밑 그늘을 남긴다. 밝게 칠하면 턱이 넓어 보인다 */, dip * ( 1.0 - mix( smoothstep( 0.84, 0.95, facing ), smoothstep( 0.45, 0.72, facing ), smoothstep( 0.2, 0.42, vRest.x ) ) ) );
          float under = smoothstep( 0.0, 0.5, facing ) * ( 1.0 - smoothstep( 0.9, 0.97, facing ) ), hid = smoothstep( 1.2, 1.05, vRest.z ) * smoothstep( 0.3, 0.45, vRest.z ) * smoothstep( 7.9, 7.75, vRest.y ); c *= 1.0 - under * hid * max( 0.62 * smoothstep( 7.42, 7.64, vRest.y ) * smoothstep( 0.2, 0.04, vRest.x ), 0.36 * smoothstep( -0.1, -0.22, vRest.x ) ); /* 원본에서는 턱 바로 밑 목에 그늘이 진다. 없으면 턱과 목이 붙어 보인다 */ c *= 1.0 - 0.22 * under * smoothstep( 1.2, 1.3, vRest.z ) * smoothstep( -0.3, -0.7, n.y ); }
        if ( photoOn > 0.5 && facing < 0.97 && vNeck > 0.5 && vRest.y > 5.0 && vRest.y < 7.5 && vRest.z > 0.0 ) { // 그림은 목 아래에서 끝난다. 끝 색이 늘어나 가슴에 세로 경계가 지므로 고른 살색으로 잇는다
          vec3 n = normalize( vRestN ); c = mix( c, mix( vec3( 0.262, 0.192, 0.192 ), vec3( 0.335, 0.258, 0.254 ), smoothstep( 7.3, 6.4, vRest.y ) ) * ( 0.72 + 0.4 * clamp( dot( mix( n, normalize( vec3( vRest.x * 1.3, 0.1, 0.9 ) ), smoothstep( 0.45, 0.25, abs( vRest.x ) ) ) /* 가슴 한가운데 접힌 면이 칼금처럼 보인다 */, vec3( 0.42, 0.1, 0.9 ) ), 0.0, 1.0 ) ), smoothstep( 7.42, 7.05, vRest.y ) * ( 1.0 - smoothstep( 0.87, 0.97, facing ) ) ); c = mix( c, vec3( 0.028 ), smoothstep( 0.007, 0.0, vRest.x + mix( 0.027, 0.012, smoothstep( -0.9, -0.97, aside ) ) ) * smoothstep( 6.55, 6.62, vRest.y ) * smoothstep( 6.9, 6.8, vRest.y ) * smoothstep( -0.5, -0.65, aside ) /* 오른쪽에서 볼 때만. 다른 쪽에서는 드러난 가슴이다 */ ); /* 앞섶이 겹친 틈으로 살이 실금처럼 비친다 */ }
        if ( photoOn > 0.5 && facing < 0.99 && vFront.z < 0.3 ) { // 오른쪽 귀는 그림에 가장자리만 보인다. 돌려 보면 늘어난 자국이 지므로 귀의 굴곡대로 살빛을 칠한다
          vec3 n = normalize( vRestN ); float k = 0.5 + 0.62 * clamp( dot( n, vec3( -0.55, 0.3, 0.78 ) ), 0.0, 1.0 ) - 0.3 * smoothstep( 0.1, 0.8, n.x ) - 0.12 * smoothstep( 0.2, 0.9, -n.y );
          c = mix( c, vec3( 0.375, 0.277, 0.265 ) * k * mix( vec3( 1.0 ), vec3( 0.72, 0.5, 0.47 ), smoothstep( 0.35, 0.8, facing ) ) /* 원본에서 이 귀는 그늘져 붉다 */, smoothstep( 0.24, 0.0, vFront.z ) * smoothstep( -0.63, -0.69, vFront.x ) * smoothstep( 6.62, 6.72, vFront.y ) * smoothstep( 7.8, 7.7, vFront.y ) * ( 1.0 - smoothstep( 0.8, 0.98, facing ) ) ); }
        if ( photoOn > 0.5 && facing < 0.8 && abs( vFront.x ) > 0.3 && vFront.y > 5.9 && vFront.y < 7.9 ) { // 볼 뒤와 왼쪽 귀는 그림에서 비스듬히 보인다. 옆으로 돌려 보면 그늘과 턱선이 얼룩과 줄로 늘어나므로 걷어 낸다
          vec3 n = normalize( vRestN ); float away = 1.0 - smoothstep( 0.05, 0.55, facing ), z = vFront.z, y = vFront.y, l = dot( c, vec3( 0.3, 0.59, 0.11 ) );
          float ear = smoothstep( 0.63, 0.69, vFront.x ) * smoothstep( 0.24, 0.0, z ) * smoothstep( 6.62, 6.72, y ) * smoothstep( 7.8, 7.7, y );
          float cheek = ( vFront.x > 0.0 ? 1.0 : ( 1.0 - smoothstep( 0.6, 0.66, - vFront.x ) * smoothstep( 0.34, 0.2, z ) * smoothstep( 6.55, 6.68, y ) ) ) * smoothstep( 0.36, 0.56, abs( vFront.x ) ) * mix( 1.0, 0.82, smoothstep( 0.7, 1.5, vRest.z ) ) * smoothstep( -0.1, 0.05, z ) * smoothstep( 5.98, 6.3, y - 0.12 * z ) * smoothstep( 7.35, 7.1, y ) * smoothstep( 0.05, 0.12, l );
          vec3 side = mix( vec3( 0.342, 0.258, 0.252 ), vec3( 0.388, 0.291, 0.29 ), smoothstep( 0.0, 1.3, vRest.z ) ) * mix( 0.72, 1.0, smoothstep( 6.05, 6.6, y - 0.15 * z ) );
          float k = 0.5 + 0.62 * clamp( dot( n, vec3( 0.55, 0.3, 0.78 ) ), 0.0, 1.0 ) - 0.3 * smoothstep( 0.1, 0.8, -n.x ) - 0.12 * smoothstep( 0.2, 0.9, -n.y );
          c = mix( c, side, cheek * away ); c = mix( c, vec3( 0.362, 0.276, 0.277 ) * k, ear * away ); }
        if ( photoOn > 0.5 && facing < 0.99 && abs( vFront.x ) > 0.6 && vFront.y > 6.55 && vFront.y < 7.85 ) { float l = dot( c, vec3( 0.3, 0.59, 0.11 ) ); c = mix( c, vec3( 1.32, 0.9, 0.87 ) * min( l, 0.3 ), smoothstep( -0.02, 0.03, c.b - c.r * 0.86 ) * ( 1.0 - smoothstep( 0.9, 0.99, facing ) ) ); } // 귓바퀴 끝에 묻은 배경의 푸른빛을 살빛으로 바꾼다
        if ( photoOn > 0.5 && facing < 0.99 && vFront.x > 0.2 && vFront.y > 5.6 && vFront.y < 7.6 ) { // 원본에서는 왼쪽 볼 뒤와 턱 끝이 서서히 그늘진다. 원본 가까운 각도에서 이 그늘이 없으면 얼굴이 넓고 밋밋해 보인다
          float want = mix( 0.5, 0.21, smoothstep( 0.98, 0.62, vFront.z ) ) , l = dot( c, vec3( 0.3, 0.59, 0.11 ) ), on = smoothstep( 0.12, 0.55, facing ) * ( 1.0 - smoothstep( 0.93, 0.99, facing ) ) * smoothstep( 0.25, 0.45, vFront.x ) * smoothstep( 7.55, 7.2, vFront.y ) * smoothstep( 6.15, 6.45, vFront.y - 0.1 * vFront.z ) * ( 1.0 - smoothstep( 0.62, 0.68, vFront.x ) * smoothstep( 0.3, 0.2, vFront.z ) );
          c *= mix( 1.0, min( 1.0, want / max( l, 0.01 ) ), on ); }
        if ( photoOn > 0.5 && facing < 0.95 && vFront.y > 5.6 && vFront.y < 7.9 ) { // 고르게 칠한 볼 뒤와 귀는 밋밋해서 마네킹처럼 보인다. 광대 아래 그늘, 볼의 혈색, 귀의 붉은 기, 살결의 얼룩을 얹는다
          vec3 n = normalize( vRestN ); float ax = abs( vFront.x ), y = vFront.y, z = vFront.z, on = ( 1.0 - smoothstep( 0.6, 0.95, facing ) ) * smoothstep( 0.05, 0.12, dot( c, vec3( 0.3, 0.59, 0.11 ) ) ) * smoothstep( 0.34, 0.56, ax ) * ( 1.0 - smoothstep( 0.95, 1.15, z ) );
          float auricle = smoothstep( 0.63, 0.69, ax ) * smoothstep( 0.24, 0.05, z ) * smoothstep( 6.62, 6.72, y ), hollow = exp( - pow( ( y - ( 6.98 - 0.42 * z ) ) / 0.17, 2.0 ) ) * smoothstep( 0.1, 0.3, z ), bone = exp( - pow( ( y - ( 7.2 - 0.12 * z ) ) / 0.13, 2.0 ) ) * smoothstep( 0.2, 0.6, z );
          vec2 rosy = vec2( y - 6.98, z - 0.86 ) / vec2( 0.3, 0.42 ); float spot = texture2D( pores, vMapUv * 3.1 ).r - texture2D( pores, vMapUv * 3.1, 6.0 ).r, fleck = texture2D( pores, vMapUv * 19.0 ).r - 0.5;
          vec3 d = c * ( 1.0 - 0.09 * hollow * ( 1.0 - auricle ) + 0.07 * bone * ( 1.0 - auricle ) ) * ( 1.0 + 0.05 * spot + 0.04 * fleck ) * mix( vec3( 1.0, 0.99, 1.035 ), vec3( 1.0 ), auricle ) * mix( vec3( 1.0 ), vec3( 1.02, 0.985, 0.995 ), exp( - dot( rosy, rosy ) ) * ( 1.0 - auricle ) );
          d *= mix( vec3( 1.0 ), vec3( 1.045, 0.965, 0.985 ), auricle * ( 0.45 + 0.55 * smoothstep( 0.35, 0.2, dot( c, vec3( 0.333 ) ) ) ) ); c = mix( c, d, on ); }
        if ( photoOn > 0.5 && facing < 0.97 && vRest.x < -0.35 && vRest.y > 8.2 && vRest.y < 9.8 && vRest.z > -0.7 ) { // 그림에 안 보이는 오른쪽 관자놀이. 살에 그린 머리가 가로로 뚝 잘려 있어서 헤어라인을 따라 머리 껍질과 같은 결로 다시 칠한다
          float z = vRest.z, over = 0.09 * smoothstep( 0.6, 0.8, ( normalize( vViewPosition ) * mat3( viewMatrix ) ).y ) * smoothstep( 0.8, 0.95, z ), line = z > 1.34 ? mix( 9.1, 9.3, ( z - 1.34 ) / 0.1 ) : z > 1.24 ? mix( 8.95, 9.1, ( z - 1.24 ) / 0.1 ) : z > 1.02 ? mix( 8.8, 8.95, ( z - 1.02 ) / 0.22 ) : z > 0.75 ? mix( 8.69, 8.8, ( z - 0.75 ) / 0.27 ) : mix( 8.6, 8.69, ( z - 0.6 ) / 0.15 );
          vec3 out3 = normalize( vRest - crown ); float a = atan( vRest.x, vRest.z - 0.3 ), turn = ( atan( out3.x, out3.z ) / 6.2831853 + 0.5 ) * 16.0 + whorl( atan( out3.x, out3.z ), acos( out3.y ) / 2.7018 ), tip = ( grain( a * 38.0 ) - 0.5 ) * 0.045 + ( grain( a * 130.0 ) - 0.5 ) * 0.045, lean = a - vRest.y * 0.75 /* 곧게 선 가닥은 빗살처럼 보인다. 뒤로 눕힌다 */, fine = mix( tip, ( grain( lean * 24.0 ) - 0.5 ) * 0.04 + ( grain( lean * 95.0 ) - 0.5 ) * 0.035 + ( grain( lean * 260.0 ) - 0.5 ) * 0.05, smoothstep( 0.85, 0.95, z ) );
          vec3 rear = crownHair( hairPhoto, atan( out3.x, out3.z ), acos( clamp( out3.y, -1.0, 1.0 ) ) / 2.7018 ) * ( 0.62 + 0.36 * grain( a * 120.0 + vRest.y * 0.7 ) );
          c = mix( c, rear, smoothstep( -0.05, 0.05, vRest.y - line + fine + over /* 위에서 보면 머리끝 사이로 살이 빗살처럼 비치므로 헤어라인을 조금 내린다 */ ) * smoothstep( -0.38, -0.46, vRest.x ) * smoothstep( 0.5, 0.62, z ) * ( 1.0 - smoothstep( 0.8, 0.95, facing ) ) );
          { float y = vRest.y, front = y > 8.7 ? mix( 0.86, 1.02, ( y - 8.7 ) / 0.1 ) : y > 8.6 ? mix( 0.77, 0.86, ( y - 8.6 ) / 0.1 ) : y > 8.5 ? mix( 0.71, 0.77, ( y - 8.5 ) / 0.1 ) : mix( 0.665, 0.71, ( y - 8.4 ) / 0.1 ), behind = mix( 0.655, 0.6, ( y - 8.4 ) / 0.22 ), ruffle = ( grain( y * 70.0 + z * 40.0 ) - 0.5 ) * 0.014, hairs = z - 0.38 * y, wisp = ( grain( hairs * 95.0 ) - 0.5 ) * 0.05 + ( grain( hairs * 260.0 ) - 0.5 ) * 0.06 /* 앞쪽 끝은 비스듬히 내려온 잔머리로 흩어진다. 매끈하면 가위로 오린 듯하다 */;
            c = mix( c, rear, smoothstep( 0.02, -0.02, z + wisp * smoothstep( 8.4, 8.5, y ) - front ) * smoothstep( -0.008, 0.012, z + ruffle - behind ) * smoothstep( 8.4, 8.43, y ) * smoothstep( 8.84, 8.8, y ) * smoothstep( -0.45, -0.55, vRest.x ) * ( 1.0 - smoothstep( 0.5, 0.75, facing ) ) ); } // 귀 앞에 끝이 뾰족한 구레나룻을 그린다. 가까운 쪽과 같은 모양이라야 머리가 일자로 잘려 보이지 않는다
          float scalp = max( smoothstep( -0.768, -0.752, vFront.x ), smoothstep( 7.4, 7.44, vFront.y ) ); /* 귓바퀴가 아니라 두피인 곳. 귀에 머리를 칠하면 귀 위가 톱니처럼 잘려 보인다 */
          c = mix( c, rear, scalp * smoothstep( 7.2, 7.26, vFront.y + tip * smoothstep( 0.4, 0.25, z ) - 0.07 * smoothstep( 0.25, 0.4, z ) ) * smoothstep( -0.45, -0.55, vRest.x ) * smoothstep( -0.65, -0.55, z ) * smoothstep( 0.7, 0.6, z ) * ( 1.0 - smoothstep( 0.8, 0.95, facing ) ) ); /* 귀 바로 위. 귀 뿌리까지 머리를 채운다 */
          { float l = dot( c, vec3( 0.333 ) ), on = smoothstep( -0.62, -0.7, vRest.x ) * smoothstep( 0.05, 0.12, z ) * smoothstep( 0.62, 0.5, z ) * smoothstep( 8.35, 8.45, vRest.y ) * smoothstep( 8.9, 8.86, vRest.y ) * ( 1.0 - smoothstep( 0.8, 0.95, facing ) ); c = mix( c, mix( rear, vec3( 0.36, 0.265, 0.253 ), smoothstep( 0.05, 0.09, l + ( grain( a * 90.0 ) - 0.5 ) * 0.05 ) ), on * smoothstep( 0.27, 0.2, l ) * ( 1.0 - scalp * smoothstep( 7.24, 7.3, vFront.y ) ) ); } /* 귀 위뿌리에 머리 색이 번져 때처럼 보인다. 살과 머리로 갈라 준다 */ }
        if ( photoOn > 0.5 && facing < 0.45 && vRest.x > 0.4 && vRest.y > 8.2 && vRest.y < 9.4 && vRest.z > -0.7 && vRest.z < 1.1 ) { // 보이는 쪽도 돌려 보면 그림 속 머리 끝이 갈고리처럼 귀를 덮는다. 반대쪽과 같은 구레나룻과 귀 뿌리 선으로 바꾼다
          float y = vRest.y, z = vRest.z, away = 1.0 - smoothstep( 0.31, 0.36, facing ); vec3 out3 = normalize( vRest - crown ); float a = atan( vRest.x, z - 0.3 ), turn = ( atan( out3.x, out3.z ) / 6.2831853 + 0.5 ) * 16.0 + whorl( atan( out3.x, out3.z ), acos( out3.y ) / 2.7018 ), tip = ( grain( a * 38.0 ) - 0.5 ) * 0.045 + ( grain( a * 130.0 ) - 0.5 ) * 0.045;
          vec3 rear = crownHair( hairPhoto, atan( out3.x, out3.z ), acos( clamp( out3.y, -1.0, 1.0 ) ) / 2.7018 ) * ( 0.62 + 0.36 * grain( a * 120.0 + y * 0.7 ) );
          float front = y > 8.7 ? mix( 0.86, 1.02, ( y - 8.7 ) / 0.1 ) : y > 8.6 ? mix( 0.77, 0.86, ( y - 8.6 ) / 0.1 ) : y > 8.5 ? mix( 0.71, 0.77, ( y - 8.5 ) / 0.1 ) : mix( 0.665, 0.71, ( y - 8.4 ) / 0.1 ), behind = mix( 0.655, 0.6, ( y - 8.4 ) / 0.22 ), ruffle = ( grain( y * 70.0 + z * 40.0 ) - 0.5 ) * 0.014, hairs = z - 0.38 * y, wisp = ( grain( hairs * 95.0 ) - 0.5 ) * 0.05 + ( grain( hairs * 260.0 ) - 0.5 ) * 0.06 /* 앞쪽 끝은 비스듬히 내려온 잔머리로 흩어진다. 매끈하면 가위로 오린 듯하다 */;
          c = mix( c, rear, smoothstep( -0.03, 0.03, y + ( grain( a * 130.0 ) - 0.5 ) * 0.06 - mix( 8.95, 8.36, 1.0 - smoothstep( 0.29, 0.38, facing ) ) ) * smoothstep( 0.02, -0.02, z + wisp * smoothstep( 8.4, 8.5, y ) - front ) * smoothstep( -0.008, 0.012, z + ruffle - behind ) * smoothstep( 8.4, 8.43, y ) );
          float scalp = max( smoothstep( 0.768, 0.752, vFront.x ), smoothstep( 7.4, 7.44, vFront.y ) );
          c = mix( c, rear, away * scalp * smoothstep( 7.2, 7.26, vFront.y + tip * smoothstep( 0.4, 0.25, z ) - 0.07 * smoothstep( 0.25, 0.4, z ) ) * smoothstep( -0.65, -0.55, z ) * smoothstep( 0.7, 0.6, z ) ); }
        if ( photoOn > 0.5 && shut > 0.0 && vLidShare.x > 0.0 ) { // 감은 눈꺼풀에 눈가 그림이 늘어나면 멍든 듯 보인다. 고른 살빛을 칠하고 끝에 속눈썹 선을 긋는다
          float w = vLidShare.x, moved = vLidShare.y, hair = texture2D( pores, vec2( vFront.x * 9.0, 0.37 ) ).r; vec3 lid = mix( vec3( 0.36, 0.262, 0.262 ), vec3( 0.29, 0.196, 0.2 ), smoothstep( 0.35, 0.9, w ) );
          float on = smoothstep( 0.08, 0.5, shut ); c = mix( c, lid, smoothstep( 0.06, 0.5, w ) * smoothstep( 0.05, 0.6, moved ) * on * 0.92 );
          c = mix( c, vec3( 0.02, 0.013, 0.015 ), smoothstep( 0.8, 0.93, w + 0.1 * ( hair - 0.5 ) ) * smoothstep( 0.3, 0.6, moved ) * on ); }
        if ( photoOn > 0.5 && grin > 0.0 && vNeck < 0.5 && vRest.z > 0.9 ) { // 웃으면 볼이 밀려 올라가 코 옆에서 입꼬리 밖으로 골이 진다. 이게 없으면 입만 웃는 듯하다
          float fall = clamp( ( 8.52 - vRest.y ) / 0.5, 0.0, 1.0 ), d = abs( vRest.x ) - ( 0.205 + 0.235 * pow( fall, 0.8 ) ), on = grin * grin * smoothstep( 8.56, 8.36, vRest.y ) * smoothstep( 8.02, 8.26, vRest.y );
          c *= 1.0 - on * ( 0.17 * exp( - pow( ( d + 0.008 ) / ( d < 0.0 ? 0.075 : 0.045 ), 2.0 ) ) - 0.07 * exp( - pow( ( d - 0.09 ) / 0.06, 2.0 ) ) ); }
        if ( photoOn > 0.5 && vLidShare.x > 0.0 ) c = mix( c, vec3( 0.02, 0.013, 0.015 ), 0.9 * smoothstep( 0.82, 0.95, vLidShare.x + 0.08 * ( texture2D( pores, vec2( vFront.x * 9.0, 0.37 ) ).r - 0.5 ) ) * smoothstep( 0.0, 0.05, abs( droop ) ) * ( 1.0 - shut ) ); // 표정으로 움직인 눈꺼풀 끝에도 속눈썹 선이 있어야 눈매가 또렷하다
        if ( photoOn > 0.5 ) c = mix( c, vec3( 0.045, 0.02, 0.02 ), smoothstep( 0.3, 0.7, vZone.w ) * smoothstep( 1.16, 1.1, vRest.z ) * smoothstep( 0.4, 0.36, abs( vRest.x ) ) * smoothstep( 7.9, 7.96, vRest.y ) * smoothstep( 8.3, 8.24, vRest.y ) ); // 다문 입꼬리 틈으로 안쪽 벽의 살색이 흰 점처럼 비친다
        if ( photoOn > 0.5 && max( gape, grin ) > 0.0 && vRest.z > 1.2 ) { // 다문 입꼬리의 갈색 그늘이 입을 움직이면 늘어나 얼룩이 된다. 입술색으로 바꾼다
          float tip = max( gape, grin ) * smoothstep( 0.14, 0.2, abs( vRest.x ) ) * smoothstep( 0.32, 0.28, abs( vRest.x ) ) * smoothstep( 8.0, 8.05, vRest.y ) * smoothstep( 8.2, 8.14, vRest.y ), dim = dot( c, vec3( 0.3, 0.6, 0.1 ) );
          c = mix( c, vec3( 0.17, 0.066, 0.078 ) * ( 0.45 + 0.55 * smoothstep( 0.0, 0.09, dim ) ), 0.85 * tip * smoothstep( 0.16, 0.07, dim ) ); }
        if ( photoOn > 0.5 && gape > 0.0 ) c = mix( c, vec3( 0.03, 0.009, 0.009 ), 0.95 * gape * smoothstep( 1.28, 1.2, vRest.z ) * smoothstep( 0.2, 0.3, vRest.z ) * smoothstep( 0.4, 0.36, abs( vRest.x ) ) * smoothstep( 7.9, 7.98, vRest.y ) * smoothstep( 8.75, 8.65, vRest.y ) ); // 벌린 입 안쪽 벽은 어둡다
        if ( photoOn > 0.5 && vNeck < 0.5 ) c = mix( c, vec3( 0.035, 0.011, 0.011 ), smoothstep( 0.12, 0.17, abs( vRest.x ) ) * smoothstep( 0.62, 0.55, abs( vRest.x ) ) * smoothstep( 7.6, 7.7, vRest.y ) * smoothstep( 8.4, 8.32, vRest.y ) * smoothstep( 0.0, 0.1, vRest.z ) * smoothstep( -0.05, -0.25, normalize( vRestN ).x * sign( vRest.x ) ) ); // 입꼬리 안쪽 볼살은 입술 틈으로 허옇게 비친다. 입안처럼 어둡게 둔다
        c = mix( c, vec3( 0.10, 0.045, 0.045 ), photoOn > 0.5 ? max( vZone.w, 0.0 ) * ( vFront.y < 6.95 ? gape : 1.0 ) : abs( vZone.w ) ); // 입안과 눈구멍 안쪽
        if ( photoOn > 0.5 && facing < 0.7 && vFront.x > 0.4 && vFront.y > 6.5 && vFront.y < 7.4 ) { // 볼 끝 그늘은 원본에서는 얼굴 윤곽인데, 돌리면 볼 한가운데 멍처럼 남는다. 돌린 만큼 옆 살 밝기로 맞춘다
          float l = dot( c, vec3( 0.3, 0.59, 0.11 ) ), on = ( 1.0 - smoothstep( 0.4, 0.68, facing ) ) * smoothstep( 0.45, 0.56, vFront.x ) * smoothstep( 6.5, 6.75, vFront.y ) * smoothstep( 7.4, 7.2, vFront.y ) * smoothstep( 0.05, 0.1, l ) * smoothstep( -0.1, 0.1, vFront.z );
          c = mix( c, mix( c * 0.222 / l, vec3( 0.268, 0.206, 0.206 ), 0.5 ), on * ( 1.0 - smoothstep( 0.17, 0.27, l ) ) ); }
        if ( photoOn > 0.5 && facing < 0.6 && vFront.x < -0.4 && vFront.y > 6.2 && vFront.y < 7.4 ) { // 먼 쪽 볼도 같다. 귓불 옆에 세로 그늘이 남는다
          float l = dot( c, vec3( 0.3, 0.59, 0.11 ) ), on = ( 1.0 - smoothstep( 0.25, 0.55, facing ) ) * smoothstep( 0.42, 0.55, - vFront.x ) * smoothstep( 6.35, 6.6, vFront.y ) * smoothstep( 7.35, 7.15, vFront.y ) * smoothstep( 0.06, 0.12, l ) * max( smoothstep( 0.05, 0.25, vFront.z ), smoothstep( 0.66, 0.6, - vFront.x ) );
          c = mix( c, vec3( 0.352, 0.263, 0.262 ) * mix( 1.0, l / 0.28, 0.35 ), on * ( 1.0 - smoothstep( 0.2, 0.3, l ) ) ); }
        if ( photoOn > 0.5 && facing < 0.99 && vFront.x > 0.2 && vFront.z < 0.15 && vFront.y > 6.68 && vFront.y < 7.0 ) { // 귀밑 목에 원본 윤곽의 주황빛이 점처럼 묻는다. 밝기는 두고 빛깔만 둘레 살에 맞춘다
          float l = dot( c, vec3( 0.3, 0.59, 0.11 ) ); c = mix( c, vec3( 1.23, 0.915, 0.93 ) * l, smoothstep( 6.68, 6.72, vFront.y ) * smoothstep( 1.34, 1.6, c.r / max( c.b, 0.001 ) ) * smoothstep( 0.15, 0.05, vFront.z ) * smoothstep( 7.0, 6.9, vFront.y ) * smoothstep( 0.06, 0.1, l ) * ( 1.0 - smoothstep( 0.9, 0.99, facing ) ) ); }
        if ( photoOn > 0.5 ) { vec3 q = refR * ( vRest - refO ); float w = refK.w - q.z; vec2 at = vec2( refK.x + refK.z * q.x / w, refK.y - refK.z * q.y / w );
          if ( vRest.z > 0.5 && at.y < 350.0 ) c = mix( c, texture2D( eyePhoto, vec2( at.x / 1040.0, 1.0 - at.y / 1250.0 ) ).rgb, smoothstep( 300.0, 312.0, at.x - max( 0.0, at.y - 255.0 ) * 0.4 ) * ( 1.0 - smoothstep( 515.0, 535.0, at.x ) ) * smoothstep( 140.0, 160.0, at.y ) * ( 1.0 - smoothstep( 290.0, 345.0, at.y ) ) ); // 머리 뿌리 밑 그늘은 살에 있어야 이마와 층이 지지 않는다
          if ( facing < 0.7 && abs( vFront.x ) > 0.63 && vFront.z < 0.3 && vFront.y > 6.62 && vFront.y < 7.8 ) { bool far = vFront.x < 0.0; vec2 to = at; vec3 e = q, en = vRestN; if ( far ) { e = refR * ( vTwin - refO ); en = vTwinN; to = vec2( refK.x + refK.z * e.x / ( refK.w - e.z ), refK.y - refK.z * e.y / ( refK.w - e.z ) ); } // 먼 쪽 귀는 가까운 쪽을 뒤집어 쓴다. 가까운 쪽 귀는 원본에 다 보이므로 돌려도 귓속 음영을 그대로 비춘다. 비스듬한 면은 늘어나므로 뺀다
            float rimR = to.y < 595.0 ? 998.0 : to.y < 649.0 ? mix( 998.0, 978.0, ( to.y - 595.0 ) / 54.0 ) : to.y < 689.0 ? mix( 978.0, 968.0, ( to.y - 649.0 ) / 40.0 ) : to.y < 733.0 ? mix( 968.0, 941.0, ( to.y - 689.0 ) / 44.0 ) : mix( 941.0, 889.0, ( to.y - 733.0 ) / 50.0 ),
              rimL = to.y < 582.0 ? 938.0 - 27.0 * smoothstep( 572.0, 582.0, to.y ) : to.y < 714.0 ? mix( 911.0, 862.0, ( to.y - 582.0 ) / 132.0 ) : mix( 862.0, 822.0, ( to.y - 714.0 ) / 69.0 );
            vec3 seen = textureLod( eyePhoto, vec2( to.x / 1040.0, 1.0 - to.y / 1250.0 ), 0.0 ).rgb; /* 경계에서 흐린 단계가 골라지면 흰 점선이 생겨 또렷한 단계로만 읽는다 */ if ( far ) { rimL += 8.0 * smoothstep( 640.0, 700.0, to.y ); seen = max( seen, vec3( 0.09, 0.055, 0.058 ) ); }
            c = mix( c, seen, ( far ? 0.8 * ( 1.0 - smoothstep( 0.15, 0.58, facing ) ) * ( 1.0 - smoothstep( 690.0, 745.0, to.y ) ) * smoothstep( 0.03, 0.1, dot( textureLod( eyePhoto, vec2( ( to.x - 9.0 ) / 1040.0, 1.0 - to.y / 1250.0 ), 0.0 ).rgb, vec3( 0.333 ) ) ) : 1.0 ) * smoothstep( 0.15, 0.45, dot( refR * normalize( en ), normalize( vec3( 0.0, 0.0, refK.w ) - e ) ) ) * smoothstep( rimL + 3.0, rimL + ( far ? 30.0 : mix( 34.0, 14.0, smoothstep( 0.3, 0.8, facing ) ) ), to.x ) * ( 1.0 - smoothstep( rimR - 10.0, rimR - 3.0, to.x ) ) * smoothstep( 530.0, 545.0, to.y ) * ( 1.0 - smoothstep( 765.0, 780.0, to.y ) ) ); }
          if ( facing > 0.35 && facing < 0.99 && vFront.x > 0.63 && vFront.z < 0.3 && vFront.y > 6.62 && vFront.y < 7.8 && at.y > 540.0 ) { // 가까운 쪽 귀는 원본 윤곽 밖으로 뒤쪽 테두리가 겹쳐 보여 잘라낸다
            float rim = at.y < 595.0 ? 998.0 : at.y < 649.0 ? mix( 998.0, 978.0, ( at.y - 595.0 ) / 54.0 ) : at.y < 689.0 ? mix( 978.0, 968.0, ( at.y - 649.0 ) / 40.0 ) : at.y < 733.0 ? mix( 968.0, 941.0, ( at.y - 689.0 ) / 44.0 ) : mix( 941.0, 889.0, ( at.y - 733.0 ) / 50.0 );
            if ( at.x > rim + mix( 60.0, 1.0 + 7.0 * smoothstep( 690.0, 730.0, at.y ), smoothstep( 0.35, 0.65, facing ) ) ) discard; }
          if ( facing > 0.35 && facing < 0.99 && vFront.x < -0.63 && vFront.z < 0.3 && vFront.y > 6.62 && vFront.y < 7.8 ) { // 원본에서 먼 쪽 귀는 머리 그늘 뒤로 테두리만 보인다. 테두리 밖은 잘라내고 안쪽은 원본을 비춘다
            float rim = at.y < 614.0 ? mix( 111.0, 129.0, ( at.y - 561.0 ) / 53.0 ) : at.y < 681.0 ? mix( 129.0, 147.0, ( at.y - 614.0 ) / 67.0 ) : at.y < 730.0 ? mix( 147.0, 164.0, ( at.y - 681.0 ) / 49.0 ) : mix( 164.0, 187.0, ( at.y - 730.0 ) / 33.0 ), near = smoothstep( 0.15, 0.58, facing ), cheek = at.y < 641.0 ? 165.0 : mix( 165.0, 186.0, ( at.y - 641.0 ) / 118.0 );
            if ( at.x < rim - mix( 80.0, 1.0, near ) ) discard; c = mix( c, textureLod( eyePhoto, vec2( ( min( max( at.x, rim + 3.0 ), ( at.y > 718.0 ? rim + 20.0 : cheek ) ) + ( at.y > 718.0 ? 160.0 - rim : 0.0 ) ) / 1040.0, 1.0 - min( at.y, 718.0 ) / 1250.0 ), 0.0 ).rgb, near * smoothstep( -0.63, -0.69, vFront.x ) ); } }
        diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = scalpOn * vZone.y * 0.5 + rough + 0.12 * ( texture2D( pores, vMapUv * 26.0 ).r - 0.5 ) * ( 1.0 - clean ) - 0.05 * onLip;')
      .replace('#include <opaque_fragment>', LIT + ' if ( photoOn > 0.5 && facing < 0.97 && vRest.x > 0.1 && vRest.x < 0.4 && vRest.y > 7.98 && vRest.y < 8.24 && vRest.z > 1.3 ) { float over = smoothstep( 0.075, 0.03, length( vec2( ( vRest.y - 8.135 ) + 0.42 * ( vRest.x - 0.2 ), 0.35 * ( vRest.x - 0.215 ) ) ) ), under = smoothstep( 0.05, 0.02, length( vRest.xy - vec2( 0.295, 8.06 ) ) ), skin = smoothstep( 1.75, 1.4, outgoingLight.r / max( outgoingLight.g, 0.001 ) ) * smoothstep( 0.1, 0.18, outgoingLight.g ); vec3 calm = vec3( 0.402, 0.312, 0.312 ) * mix( 0.93, 1.06, smoothstep( 8.05, 8.18, vRest.y ) ); outgoingLight = mix( outgoingLight, calm, max( over, under ) * skin * 0.85 * ( 1.0 - smoothstep( 0.86, 0.96, facing ) ) ); } /* 입꼬리 위아래에 번진 푸르스름한 얼룩은 돌려 보면 입이 찢긴 듯하다. 둘레 살빛으로 고르게 한다 */  if ( photoOn > 0.5 && facing > 0.3 && facing < 0.97 && vRest.x > 0.5 && vRest.y > 8.3 && vRest.y < 8.8 && vRest.z < 0.95 ) { float root = smoothstep( 0.9, 0.78, vRest.z ) * smoothstep( 0.79, 0.7, vRest.x ) * smoothstep( 8.33, 8.42, vRest.y ) * smoothstep( 8.78, 8.7, vRest.y ) * smoothstep( 0.31, 0.4, facing ) * ( 1.0 - smoothstep( 0.86, 0.96, facing ) ); outgoingLight = mix( outgoingLight, vec3( 0.242, 0.181, 0.191 ) * mix( 1.0, mix( 0.68, 0.95, smoothstep( 8.36, 8.58, vRest.y ) ), smoothstep( 0.46, 0.64, facing ) ), root ); } /* 조금 돌리면 귀뿌리 주름이 구레나룻 앞으로 나와 볼에 귀가 하나 더 있는 듯하다. 둘레 볼빛으로 덮는다 */ if ( photoOn > 0.5 && facing < 0.97 && vRest.y < 8.3 ) { float down = - normalize( vRestN ).y, side = smoothstep( 0.2, 0.45, abs( vRest.x ) ), jaw = smoothstep( 0.32, 0.72, down ) * smoothstep( mix( 7.8, 8.25, side ), mix( 7.7, 8.0, side ), vRest.y ), throat = smoothstep( 0.0, 0.16, down ) * smoothstep( 1.0, 0.75, vRest.z ) * smoothstep( -0.35, 0.25, vRest.z ) * smoothstep( 8.08, 7.8, vRest.y ); outgoingLight *= mix( vec3( 1.0 ), vec3( 0.66, 0.6, 0.6 ), max( 0.6 * jaw, throat ) * smoothstep( 6.6, 7.4, vRest.y ) * smoothstep( 0.13, 0.24, dot( outgoingLight, vec3( 0.333 ) ) ) * ( 1.0 - smoothstep( 0.5, 0.95, facing ) ) ); } /* 원본에 없는 턱 밑. 그늘이 없으면 올려다볼 때 턱과 목이 한 덩어리로 보인다 */ if ( photoOn > 0.5 && facing < 0.45 && vRest.x < -0.15 && vRest.y > 7.45 && vRest.y < 8.36 && vRest.z > 0.0 && vRest.z < 1.35 ) { float y = vRest.y + 0.32 * ( vRest.z - 0.6 ), up = smoothstep( 7.8, 8.12, y ), z = vRest.z, r = mix( 118.0 + 23.0 * smoothstep( 0.7, 1.15, z ), 150.0 + 10.0 * smoothstep( 0.8, 1.2, z ), up ); vec3 flat3 = pow( vec3( r, r - 18.5, r - 17.8 ) / 255.0, vec3( 2.2 ) ); float on = smoothstep( -0.15, -0.28, vRest.x ) * smoothstep( 7.45, 7.65, vRest.y ) * smoothstep( 8.36, 8.2, vRest.y ) * smoothstep( 0.0, 0.2, z ) * smoothstep( 1.35, 1.1, z ) * ( 1.0 - smoothstep( 0.15, 0.45, facing ) ); outgoingLight = mix( outgoingLight, flat3, 0.85 * on ); } /* 먼 쪽 턱선은 면이 잘게 꺾여 주름처럼 보인다. 턱에서 목으로 고르게 넘어가는 그늘로 덮는다 */ if ( vInner > 0.02 && facing < 0.97 && vRest.y < 8.45 ) { vec3 un = cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ); if ( ! ( abs( normalize( un ).z ) > 0.3 ) ) discard; } /* 볼 뒤에 숨은 입안의 얇은 면은 깊이가 틀어져 볼 위에 점으로 새어 나온다 */ if ( photoOn > 0.5 && facing < 0.97 && vNeck < 0.5 && vRest.z > 0.0 && vRest.y > 7.3 && vRest.y < 8.25 && abs( vRest.x ) < 0.7 && dot( normalize( vRestN ), normalize( vRest - vec3( 0.0, 8.3, 0.2 ) ) ) < 0.1 ) ' + STRAY + ' outgoingLight *= 1.0 - 0.85 * ( photoOn > 0.5 ? max( vZone.w, 0.0 ) * ( vFront.y < 6.95 ? gape : 1.0 ) : abs( vZone.w ) ); /* 윗입술 안쪽과 눈구멍 안쪽 벽. 입을 다물면 보일 일이 없는데 화면 계산 틈으로 비쳐 인중과 눈 밑에 어두운 점이 찍혀서 살색으로 둔다 */ if ( photoOn > 0.5 && facing < 0.97 && normalize( vRestN ).z < -0.25 && vRest.z > 0.9 && ( normalize( vViewPosition ) * mat3( viewMatrix ) ).y > -0.2 && ( vRest.y > 8.135 && vRest.y < 8.34 && abs( vRest.x ) < 0.34 || vRest.y > 7.78 && vRest.y < 8.0 && abs( vRest.x ) < 0.34 || vRest.y > 8.55 && vRest.y < 9.05 && abs( vRest.x ) > 0.15 && abs( vRest.x ) < 0.6 ) ) outgoingLight = mix( vec3( 0.46, 0.345, 0.365 ), outgoingLight, gape ); if ( photoOn > 0.5 && facing < 0.97 && vRest.z > 0.3 && vRest.y > 8.0 && vRest.y < 8.135 && abs( vRest.x ) < 0.32 ) outgoingLight = mix( outgoingLight, max( outgoingLight, mix( vec3( 0.03, 0.007, 0.006 ), vec3( 0.13, 0.062, 0.064 ), smoothstep( 8.084, 8.112, vRest.y ) ) ), smoothstep( 0.1, 0.16, abs( vRest.x ) ) * ( 1.0 - smoothstep( 0.0, 0.15, gape ) ) ); /* 다문 입의 입꼬리 안쪽 살. 한 색으로 어두우면 얼룩처럼 보여서 둘레 입술처럼 위로 갈수록 밝힌다 */ if ( photoOn > 0.5 && vRest.z > 0.2 && vRest.z < 1.36 && vRest.y > 8.0 && vRest.y < 8.62 && abs( vRest.x ) < 0.34 ) outgoingLight = mix( outgoingLight, vec3( 0.035, 0.01, 0.009 ), smoothstep( -0.2, -0.35, ( normalize( vViewPosition ) * mat3( viewMatrix ) ).y ) * smoothstep( 1.36, 1.28, vRest.z ) * ( 1.0 - smoothstep( 0.0, 0.15, gape ) ) ); /* 올려다보면 입꼬리 틈으로 입천장이 하얗게 보인다 */ if ( photoOn > 0.5 && facing < 0.9 && vRest.y > 8.9 ) outgoingLight = mix( outgoingLight, vec3( 0.012, 0.012, 0.015 ), smoothstep( 0.82, 0.93, ( normalize( vViewPosition ) * mat3( viewMatrix ) ).y ) * smoothstep( 8.9, 9.1, vRest.y ) * max( smoothstep( 1.4, 1.3, vRest.z ), smoothstep( 0.95, 0.985, ( normalize( vViewPosition ) * mat3( viewMatrix ) ).y ) ) ); /* 바로 위에서 보면 머리카락 틈으로 이마 살이 가는 선처럼 비친다 */ if ( photoOn > 0.5 && facing < 0.85 && vRest.x < -0.4 && vRest.y > 8.6 && vRest.y < 9.4 ) outgoingLight = mix( outgoingLight, temple( outgoingLight, vRest, facing ), 1.0 - smoothstep( 0.03, 0.08, dot( outgoingLight, vec3( 0.333 ) ) ) ); /* 살에 칠한 관자놀이 머리도 위에 얹은 머리와 같은 색을 쓴다 */ if ( photoOn > 0.5 && gape > 0.0 ) { float under = ( 1.0 - smoothstep( 7.9, 7.98, vRest.y ) ), into = step( vRestN.x * sign( vRest.x ), 0.05 ) * step( 0.5, vRest.z ) * ( 1.0 - under ), hole = smoothstep( -0.45, -0.4, vRest.z ) * ( 1.0 - smoothstep( 1.2 + 0.12 * into, 1.28 + 0.12 * into, vRest.z ) ) * ( 1.0 - smoothstep( 0.36 + 0.2 * into, 0.4 + 0.2 * into, abs( vRest.x ) ) ) * smoothstep( 7.72, 7.8, vRest.y ) * ( 1.0 - under * max( smoothstep( 0.27, 0.31, abs( vRest.x ) ), 1.0 - smoothstep( 0.35, 0.55, vRestN.y ) ) ) * ( 1.0 - smoothstep( 8.65, 8.75, vRest.y ) ); if ( hole > 0.5 ) ' + STRAY + ' outgoingLight = mix( outgoingLight, mix( vec3( 0.004, 0.001, 0.001 ), vec3( 0.045, 0.012, 0.012 ), smoothstep( 0.75, 1.35, vRest.z ) ), gape * hole ); }\n#include <opaque_fragment>')
      .replace('#include <normal_fragment_maps>', `{ float a = 0.00016 * ( 1.0 - 0.85 * clean ); vec2 q = vMapUv * 26.0; vec3 dx = dFdx( vViewPosition ), dy = dFdy( vViewPosition );
        float h = texture2D( pores, q ).r, hx = texture2D( pores, q + dFdx( q ) ).r - h, hy = texture2D( pores, q + dFdy( q ) ).r - h;
        vec3 r1 = cross( dy, normal ), r2 = cross( normal, dx ); float det = dot( dx, r1 ) * faceDirection;
        vec3 g = sign( det ) * ( hx * r1 + hy * r2 ) * a; normal = normalize( abs( det ) * normal + g ); }`);
  };
  return m;
}
// 수염, 머리 밑, 귀와 손끝(원래 색을 살리는 곳), 입안이 놓이는 자리. 기본 얼굴에서 한 번만 잰다
const [ZONE, FRONT] = (() => {
  const n = BODY.vert.length, z = new Float32Array(n * 4), f = new Float32Array(n * 3), P = BODY.pos;
  BODY.vert.forEach((v, i) => {
    const X = P[v * 3], x = Math.abs(X), y = P[v * 3 + 1], d = P[v * 3 + 2]; f[i * 3] = X; f[i * 3 + 1] = y; if (y < 5.6 || x > 1.2) { z[i * 4 + 2] = x > 3.4 || y < -7 ? 1 : 0; return; }
    const jaw = smooth(6.92, 6.7, y - x * 0.35) * smooth(5.85, 6.25, y) * smooth(0.25, 0.6, d), lipTop = smooth(6.86, 6.78, y) * smooth(1.25, 1.4, d) * smooth(0.5, 0.3, x), side = smooth(0.52, 0.64, x) * smooth(7.35, 7.0, y) * smooth(0.55, 0.75, d) * smooth(6.2, 6.4, y);
    z[i * 4] = clamp(Math.max(jaw, lipTop, side) * (y > 6.92 && x < 0.5 ? 0 : 1)); z[i * 4 + 1] = scalp(X, y, d);
    const mouth = y > 6.35 && y < 6.9 && x < 0.27 && d < 1.28, socket = x > 0.08 && x < 0.54 && y > 7.08 && y < 7.44 && d < 1.27; z[i * 4 + 3] = mouth || socket ? 1 : y > 6.57 && y < 6.67 && x < 0.275 ? -0.9 * smooth(1.575, 1.525, d + x * x * 2.3) : 0; f[i * 3 + 2] = mouth ? 0 : smooth(0.6, 0.95, d);
  });
  return [z, f];
})();
/** 얼굴 둘레가 각져 보이지 않게 면 하나를 넷으로 나눈다. 새 점은 두 끝점의 기울기를 따라 둥글게 놓인다 */
/** 왼쪽 점마다 오른쪽의 같은 점을 찾아 둔다. 얼굴 좌우가 조금 달라서 단순히 뒤집으면 귀 무늬가 어긋난다 */
function twins(p) {
  const at = new Map(), q = 400, key = (x, y, z) => x + ',' + y + ',' + z, n = p.length / 3; for (let i = 0; i < n; i++) { const k = key(Math.round(p[i * 3] * q), Math.round(p[i * 3 + 1] * q), Math.round(p[i * 3 + 2] * q)); if (!at.has(k)) at.set(k, i); }
  return Int32Array.from({ length: n }, (_, i) => { const x = Math.round(-p[i * 3] * q), y = Math.round(p[i * 3 + 1] * q), z = Math.round(p[i * 3 + 2] * q); for (const a of [0, 1, -1]) for (const b of [0, 1, -1]) for (const c of [0, 1, -1]) { const v = at.get(key(x + a, y + b, z + c)); if (v !== undefined) return v; } return -1; });
}
/** 얼굴 앞면 뒤에 숨은 점(눈구멍, 입안)을 고른다. 0은 겉, 1은 속이다 */
function buried(p, tri) {
  const S = 0.02, X = -0.9, Y = 7.8, W = 90, H = 76, top = new Float32Array(W * H).fill(-9), out = new Float32Array(p.length / 3);
  for (let t = 0; t < tri.length; t += 3) { const [a, b, c] = [tri[t] * 3, tri[t + 1] * 3, tri[t + 2] * 3], xs = [p[a], p[b], p[c]].map((v) => (v - X) / S), ys = [p[a + 1], p[b + 1], p[c + 1]].map((v) => (v - Y) / S), area = (xs[1] - xs[0]) * (ys[2] - ys[0]) - (ys[1] - ys[0]) * (xs[2] - xs[0]); if (Math.abs(area) < 1e-9) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(...ys))); y <= Math.min(H - 1, Math.max(...ys)); y++) for (let x = Math.max(0, Math.ceil(Math.min(...xs))); x <= Math.min(W - 1, Math.max(...xs)); x++) { const u = ((xs[1] - x) * (ys[2] - y) - (ys[1] - y) * (xs[2] - x)) / area, v = ((xs[2] - x) * (ys[0] - y) - (ys[2] - y) * (xs[0] - x)) / area; if (u >= 0 && v >= 0 && u + v <= 1) top[y * W + x] = Math.max(top[y * W + x], u * p[a + 2] + v * p[b + 2] + (1 - u - v) * p[c + 2]); } }
  for (let i = 0; i < out.length; i++) { const x = Math.round((p[i * 3] - X) / S), y = Math.round((p[i * 3 + 1] - Y) / S), z = p[i * 3 + 2]; if (z < 0.6 || p[i * 3 + 1] < 8.2 || Math.abs(p[i * 3]) > (p[i * 3 + 1] < 8.45 ? 0.46 : 0.62) || p[i * 3 + 1] > 8.45 && z < 1.0 || x < 1 || y < 1 || x > W - 2 || y > H - 2) continue; let low = 9; for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) low = Math.min(low, top[(y + j) * W + x + k]); out[i] = smooth(0.06, 0.14, low - z); }
  return out;
}
/** 천이 끝나는 선은 면의 방향만으로는 둥글어지지 않는다. 선을 따라 앞뒤 점을 찾아 두고 나눈 점을 그 곡선 위에 놓는다 */
function rims(src) {
  const T = src.tri, name = Array.from(src.vert), ids = new Map(), M = 1e6, pair = (x, y) => (x < y ? x * M + y : y * M + x);
  if (src.mid) for (let i = src.first; i < src.vert.length; i++) { const e = (i - src.first) * 3, k = pair(name[src.mid[e]], name[src.mid[e + 1]]); if (!ids.has(k)) ids.set(k, src.count + ids.size); name[i] = ids.get(k); } // 그림 이음매에서 겹친 점은 같은 이름으로 묶는다
  const seen = new Map(), next = new Map(), one = new Map();
  for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const x = name[T[t + e]], y = name[T[t + (e + 1) % 3]], k = pair(x, y); seen.set(k, (seen.get(k) || 0) + 1); one.set(x, T[t + e]); }
  for (const [k, n] of seen) if (n === 1) { const x = Math.floor(k / M), y = k % M; for (const [p, q] of [[x, y], [y, x]]) next.set(p, [...(next.get(p) || []), q]); }
  return (a, b) => { const x = name[a], y = name[b]; if (seen.get(pair(x, y)) !== 1) return [-1, -1]; const p = next.get(x).filter((v) => v !== y), q = next.get(y).filter((v) => v !== x); return p.length === 1 && q.length === 1 ? [one.get(p[0]), one.get(q[0])] : [-1, -1]; };
}
function refine(src, bone, weight, pick) {
  const n = src.vert.length, vert = [...src.vert], uv = [...src.uv], tri = [], mid = [], made = new Map(), rough = new Set(), key = (a, b) => (a < b ? `${a}/${b}` : `${b}/${a}`), T = src.tri;
  const cut = (t) => pick(src.vert[T[t]]) && pick(src.vert[T[t + 1]]) && pick(src.vert[T[t + 2]]);
  for (let t = 0; t < T.length; t += 3) if (!cut(t)) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) rough.add(key(src.vert[T[t + a]], src.vert[T[t + b]]));
  const half = (a, b) => { const k = key(a, b); let i = made.get(k); if (i === undefined) { i = vert.length; made.set(k, i); vert.push(src.vert[a]); uv.push((uv[a * 2] + uv[b * 2]) / 2, (uv[a * 2 + 1] + uv[b * 2 + 1]) / 2); mid.push(a, b, rough.has(key(src.vert[a], src.vert[b])) ? 0 : 1); } return i; };
  for (let t = 0; t < T.length; t += 3) { const [a, b, c] = [T[t], T[t + 1], T[t + 2]]; if (!cut(t)) { tri.push(a, b, c); continue; } const x = half(a, b), y = half(b, c), z = half(c, a); tri.push(a, x, z, x, b, y, z, y, c, x, y, z); }
  return { ...src, vert: Uint32Array.from(vert), uv: Float32Array.from(uv), tri: Uint32Array.from(tri), coarse: T, first: n, mid: Uint32Array.from(mid) };
}
/** 이미 나눈 면 가운데 고른 곳만 한 번 더 나눈다. 귀는 작고 굽이가 심해서 한 번으로는 윤곽이 다각형으로 보인다 */
function again(src, P, pick) {
  const n = src.vert.length, vert = [...src.vert], uv = [...src.uv], mid = [...src.mid], tri = [], made = new Map(), ends = new Set(), T = src.tri, pair = (a, b) => (a < b ? `${a}/${b}` : `${b}/${a}`);
  // 그림 이음매에서는 같은 자리의 점이 둘이다. 자리가 같으면 같은 이름을 붙여야 틈이 벌어지지 않는다
  const name = [], at = []; for (let i = 0; i < n; i++) { const e = (i - src.first) * 3; if (e < 0) { name.push(`${src.vert[i]}`); at.push([0, 1, 2].map((k) => P[src.vert[i] * 3 + k])); } else { const [a, b] = [src.mid[e], src.mid[e + 1]]; name.push(`(${pair(name[a], name[b])})`); at.push(at[a].map((v, k) => (v + at[b][k]) / 2)); } }
  const cut = (t) => pick(at[T[t]]) && pick(at[T[t + 1]]) && pick(at[T[t + 2]]);
  for (let t = 0; t < T.length; t += 3) if (!cut(t)) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) ends.add(pair(name[T[t + a]], name[T[t + b]]));
  const half = (a, b) => { const k = pair(a, b); let i = made.get(k); if (i === undefined) { i = vert.length; made.set(k, i); vert.push(src.vert[a]); uv.push((uv[a * 2] + uv[b * 2]) / 2, (uv[a * 2 + 1] + uv[b * 2 + 1]) / 2); mid.push(a, b, ends.has(pair(name[a], name[b])) ? 0 : 1); } return i; };
  // 경계에서 한쪽만 나누면 틈으로 뒤가 점처럼 비친다. 맞닿은 면도 그 변만 같이 나눈다
  const split = new Set(); for (let t = 0; t < T.length; t += 3) if (cut(t)) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) split.add(pair(name[T[t + a]], name[T[t + b]]));
  for (let t = 0; t < T.length; t += 3) { const [a, b, c] = [T[t], T[t + 1], T[t + 2]]; if (!cut(t)) { let ring = []; for (const [p, q] of [[a, b], [b, c], [c, a]]) { ring.push(p); if (split.has(pair(name[p], name[q]))) ring.push(half(p, q)); } const s = ring.findIndex((v) => v >= n); if (s > 0) ring = [...ring.slice(s), ...ring.slice(0, s)]; for (let k = 1; k + 1 < ring.length; k++) tri.push(ring[0], ring[k], ring[k + 1]); continue; } const x = half(a, b), y = half(b, c), z = half(c, a); tri.push(a, x, z, x, b, y, z, y, c, x, y, z); }
  // 귀는 원래 점이 적어 나누기만 해서는 모서리가 남는다. 이웃과 고르게 펼 점들을 골라 둔다
  for (let i = n; i < vert.length; i++) { const e = (i - src.first) * 3, [a, b] = [mid[e], mid[e + 1]]; name.push(`(${pair(name[a], name[b])})`); at.push(at[a].map((v, k) => (v + at[b][k]) / 2)); }
  const spot = new Map(), soft = []; const get = (i) => { let g = spot.get(name[i]); if (!g) { const [x, y, z] = at[i]; g = { all: new Set(), near: new Set(), one: i, w: smooth(0.7, 0.76, Math.abs(x)) * smooth(0.75, 0.6, z) * smooth(6.47, 6.53, y) * smooth(7.9, 7.8, y) }; spot.set(name[i], g); } g.all.add(i); return g; };
  const faces = []; for (let t = 0; t < tri.length; t += 3) { const p = at[tri[t]]; if (Math.abs(p[0]) < 0.55 || p[1] < 6.4 || p[1] > 8 || p[2] > 0.95) continue; const g = [0, 1, 2].map((e) => get(tri[t + e])); g.forEach((q, e) => { q.near.add(g[(e + 1) % 3]); q.near.add(g[(e + 2) % 3]); }); faces.push(g); }
  for (const g of spot.values()) { g.all = [...g.all]; g.near = [...g.near]; if (g.w > 0) soft.push(g); }
  for (const g of soft) if (at[g.one][0] > 0) { const [x, y, z] = at[g.one]; let best = 0.01; for (const q of soft) { const v = at[q.one], d = Math.hypot(v[0] + x, v[1] - y, v[2] - z); if (d < best) { best = d; g.mate = q; } } }
  return { ...src, vert: Uint32Array.from(vert), uv: Float32Array.from(uv), tri: Uint32Array.from(tri), mid: Uint32Array.from(mid), soft, faces };
}
/** 고른 점들을 이웃 쪽으로 당겼다 되돌리기를 되풀이한다. 크기는 그대로 두고 꺾인 데만 둥글어진다 */
function round({ soft, faces }, p, nn, times = 160) {
  const next = new Float32Array(soft.length * 3);
  for (let n = 0; n < times; n++) {
    const s = n % 2 ? -0.52 : 0.5;
    soft.forEach((g, i) => { for (let k = 0; k < 3; k++) { let sum = 0; for (const q of g.near) sum += p[q.one * 3 + k]; const v = p[g.one * 3 + k]; next[i * 3 + k] = v + (sum / g.near.length - v) * s * g.w; } });
    soft.forEach((g, i) => { for (const v of g.all) for (let k = 0; k < 3; k++) p[v * 3 + k] = next[i * 3 + k]; });
  }
  bend(soft, faces, p, nn);
}
/** 고른 점들의 면 방향을 다시 잰다 */
function bend(soft, faces, p, nn) {
  for (const g of soft) g.n = [0, 0, 0];
  for (const [a, b, c] of faces) { const [A, B, C] = [a.one * 3, b.one * 3, c.one * 3], u = [0, 1, 2].map((k) => p[B + k] - p[A + k]), v = [0, 1, 2].map((k) => p[C + k] - p[A + k]), x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const g of [a, b, c]) if (g.n) for (let k = 0; k < 3; k++) g.n[k] += x[k]; }
  for (const g of soft) { const l = Math.hypot(...g.n) || 1; for (const v of g.all) { let m = 0; for (let k = 0; k < 3; k++) { nn[v * 3 + k] = mixTo(nn[v * 3 + k], g.n[k] / l, g.w); m += nn[v * 3 + k] ** 2; } m = Math.sqrt(m) || 1; for (let k = 0; k < 3; k++) nn[v * 3 + k] /= m; } }
}
/** 옆에서 볼 때 쓸 왼쪽 귀. 지금 자리에서 얼마나 옮기는지와 새 면 방향을 준다 */
function spare({ soft, faces }, P, N) {
  const p = P.slice(), nn = N.slice();
  // 원본 윤곽에 맞추느라 끌어당긴 왼쪽 귀는 앞쪽이 구겨져 있다. 자리와 크기는 그대로 두고 온전한 오른쪽 귀를 뒤집은 모양으로 편다
  const pairs = soft.filter((g) => g.mate), sum = [0, 1, 2].map(() => [0, 0, 0, 0, 0]);
  for (const g of pairs) for (let k = 0; k < 3; k++) { const u = p[g.mate.one * 3 + k] * (k ? 1 : -1), v = p[g.one * 3 + k], s = sum[k]; s[0] += g.w; s[1] += u * g.w; s[2] += v * g.w; s[3] += u * u * g.w; s[4] += u * v * g.w; }
  const line = sum.map(([n, u, v, uu, uv]) => { const f = (n * uv - u * v) / (n * uu - u * u); return [f, (v - f * u) / n]; });
  const move = new Map(pairs.length > 20 ? pairs.map((g) => [g, line.map(([f, c], k) => (p[g.mate.one * 3 + k] * (k ? 1 : -1) * f + c - p[g.one * 3 + k]) * g.w)]) : []), rim = pairs.filter((g) => g.w < 0.98), none = [0, 0, 0];
  for (let n = 0; n < 12; n++) for (const g of rim) { const d = [0, 0, 0]; for (const q of g.near) { const v = move.get(q) || none; for (let k = 0; k < 3; k++) d[k] += v[k] / g.near.length; } move.set(g, d); } // 볼과 이어지는 데가 접히지 않게 옮긴 거리를 서서히 줄인다
  for (const [g, d] of move) for (const o of g.all) for (let k = 0; k < 3; k++) p[o * 3 + k] += d[k];
  for (let n = 0; n < 24; n++) { const s = n % 2 ? -0.52 : 0.5, to = pairs.map((g) => [0, 1, 2].map((k) => { let sum = 0; for (const q of g.near) sum += p[q.one * 3 + k]; return p[g.one * 3 + k] + (sum / g.near.length - p[g.one * 3 + k]) * s * Math.min(1, g.w * 4); })); pairs.forEach((g, i) => { for (const o of g.all) for (let k = 0; k < 3; k++) p[o * 3 + k] = to[i][k]; }); }
  bend(pairs, faces, p, nn); return [p.map((v, i) => v - P[i]), nn];
}
const mixTo = (a, b, t) => a + (b - a) * t;
// 턱 아래 목인지. 턱선 그늘이 목에 묻지 않게 하려고 나눈다
const NECK = Float32Array.from(BODY.vert, (v) => { const x = Math.abs(BODY.pos[v * 3]), y = BODY.pos[v * 3 + 1], z = BODY.pos[v * 3 + 2]; return x > 0.76 && y > 6.65 ? 0 : z < -0.1 ? 1 : smooth(0.07, -0.05, y - 6.1 - Math.max(0, 1.15 - z) * 0.55); });
// 뼈에 매달린 비율의 합은 꼭 255여야 한다. 조금만 모자라도 점이 눈에 띄게 떠밀린다
const whole = (w, i) => { w[i] += 255 - w[i] - w[i + 1] - w[i + 2] - w[i + 3]; };
// 턱과 볼은 머리뼈만 따라간다. 목을 따라 조금이라도 움직이면 고개를 돌릴 때 턱선이 어긋난다
(() => {
  const H = BODY.meta.bones.findIndex((b) => b.name === 'head');
  const done = new Set(); BODY.vert.forEach((v, i) => { if (done.has(v)) return; done.add(v);
    const y = BODY.pos[v * 3 + 1], z = BODY.pos[v * 3 + 2], f = v < 13380 ? (1 - NECK[i]) * smooth(5.7, 5.95, y) * smooth(-0.3, 0.1, z) * (Math.abs(BODY.pos[v * 3]) < 1.3 ? 1 : 0) : 0; if (!f) return;
    const w = new Map(); for (let k = 0; k < 4; k++) { const b = BODY.bone[v * 4 + k]; w.set(b, (w.get(b) || 0) + BODY.weight[v * 4 + k] / 255 * (1 - f)); } w.set(H, (w.get(H) || 0) + f);
    const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), all = top.reduce((s, x) => s + x[1], 0); for (let k = 0; k < 4; k++) { BODY.bone[v * 4 + k] = top[k]?.[0] || 0; BODY.weight[v * 4 + k] = Math.floor((top[k]?.[1] || 0) / all * 255); } whole(BODY.weight, v * 4);
  });
})();
// 나눈 점의 값은 두 끝점의 가운데다
const spread = (src, list, k) => { const o = new Float32Array(src.vert.length * k); o.set(list.subarray(0, src.first * k)); for (let i = 0; i < src.mid.length / 3; i++) for (let j = 0; j < k; j++) o[(src.first + i) * k + j] = (o[src.mid[i * 3] * k + j] + o[src.mid[i * 3 + 1] * k + j]) / 2; return o; };
// 눈꺼풀 가장자리. 기본 얼굴에서 잰 값이고 안쪽에서 바깥쪽 순서다
const LIDS = { up: [[0.187, 7.281], [0.21, 7.3], [0.237, 7.309], [0.275, 7.322], [0.318, 7.33], [0.352, 7.329], [0.388, 7.322], [0.412, 7.314], [0.43, 7.301], [0.437, 7.288]], low: [[0.187, 7.279], [0.199, 7.265], [0.223, 7.252], [0.26, 7.245], [0.31, 7.241], [0.349, 7.243], [0.384, 7.25], [0.415, 7.265], [0.437, 7.285]] };

/** 눈알은 그림 없이 계산으로 그린다. 눈동자 색과 크기를 자유롭게 바꾸고, 가까이서도 흐려지지 않는다 */
function eyeMaterial(a, exact, headBack, facing, stare, droop) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.32, envMapIntensity: 0.5 }), u = { iris: { value: new THREE.Color(a.irisColor) }, size: { value: a.irisSize }, irisMap: { value: a.photo?.iris || null }, exact, headBack, facing, stare, droop, pores: { value: pores }, ...uniforms() }; aim(u, a.photo ? camera(a.photo.cam) : null, a.photo?.eye || null); m.toneMapped = !a.photo;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 ball; attribute vec2 lid; centroid varying vec3 vBall; centroid varying vec2 vLid; centroid varying vec3 vRest, vRestN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBall = ball; vLid = lid; vRest = position * 10.0; vRestN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\ncentroid varying vec3 vBall; centroid varying vec2 vLid; uniform vec3 iris; uniform float size; uniform sampler2D pores, irisMap; uniform float exact, facing, stare, droop; uniform mat4 headBack;\n' + GLSL).replace('#include <map_fragment>', `{
      if ( exact < 0.5 ) ${STRAY}      vec3 b = normalize( vBall ); if ( b.z > 0.0 ) { vec3 from = normalize( ( headBack * vec4( cameraPosition, 1.0 ) ).xyz * 10.0 - vRest ); float side = smoothstep( 0.6, 1.0, abs( from.x ) ); b.x *= 1.0 - 0.42 * side * step( 0.0, b.x * from.x ); } // 옆에서 보면 각막이 빛을 꺾어 눈동자가 실제보다 넓게 보인다
      float r = length( b.xy ) / size, w = fwidth( r ), ang = atan( b.y, b.x );
      float fib = texture2D( pores, vec2( ang * 1.9, r * 0.35 ) ).g * 0.5 + texture2D( pores, vec2( ang * 0.7 + 0.3, r * 0.12 ) ).g * 0.5;
      vec3 white = mix( vec3( 0.56, 0.52, 0.52 ), vec3( 0.68, 0.42, 0.38 ), smoothstep( 0.72, 1.05, length( vLid * vec2( 0.95, 0.5 ) ) ) * 0.7 );
      vec3 ring = iris * ( 0.55 + 0.9 * fib ) * mix( 1.3, 0.75, smoothstep( 0.35, 0.95, r ) ) * mix( 0.8, 0.5, smoothstep( -0.6, 0.5, b.y / size ) );
      ring *= 1.0 - 0.85 * smoothstep( 0.78, 1.0, r ); ring = mix( vec3( 0.004 ), ring, smoothstep( 0.42 - w, 0.5 + w, r ) );
      vec3 c = b.z > 0.0 ? mix( ring, white, smoothstep( 0.96 - w, 1.05 + w, r ) ) : white;
      c *= mix( 1.0, 0.3, smoothstep( 0.0, 0.42, vLid.y ) ); c *= 1.0 - 0.25 * smoothstep( -0.35, -0.7, vLid.y ); if ( photoOn > 0.5 ) { vec3 seen = lookUp( vRest, vRestN, 0.0 ).rgb; float lid = smoothstep( 0.0, 0.16, dot( seen, vec3( 0.333 ) ) ); vec2 k = clamp( b.xy / size / 1.4, -0.99, 0.99 ) * 0.5 + 0.5; vec4 dark = textureLod( irisMap, vec2( ( k.x + step( 0.0, vRest.x ) ) * 0.5, k.y ), 0.0 ); dark.a *= max( exact, smoothstep( 1.22, 1.06, length( b.xy / size ) ) ); // 눈동자도 기준 그림에서 떼어 온다. 투명도가 눈동자의 모양이다
        vec3 shot = b.z > 0.0 ? mix( seen, dark.rgb, dark.a ) : seen;
        // 다른 자리에서 보면 그림 조각이 어긋나 눈동자가 두 겹으로 보인다. 그때는 그림의 색으로 둥근 눈동자와 흰자를 새로 그린다
        vec2 q = b.xy / size; vec3 pupil = mix( vec3( 0.0105, 0.0085, 0.0085 ), dark.rgb, smoothstep( 0.62, 0.36, length( q - vec2( 0.0, -0.12 ) ) ) ); pupil += vec3( 0.012, 0.0085, 0.007 ) * smoothstep( 0.35, 0.8, r ) * smoothstep( 0.98, 0.8, r ) * smoothstep( 0.2, -0.7, q.y ) * ( 0.6 + 0.8 * fib );
        // 흰자는 눈꺼풀 가까이에서 그늘지고 눈구석으로 갈수록 살빛이 된다. 눈꺼풀은 가운데가 높은 활 모양으로 본다
        float o = vLid.x * sign( vRest.x ), arch = 1.0 - pow( ( o - 0.05 ) / 0.84, 2.0 ), up = -0.1 + ( 0.37 - 0.85 * droop ) * arch - vLid.y /* 눈꺼풀이 내려온 만큼 그 밑 그늘도 내려온다. 그늘이 없으면 눈이 오려 붙인 듯하다 */, low = vLid.y + 0.1 + ( 0.33 - 0.6 * max( droop, 0.0 ) ) * arch;
        vec3 ball = mix( vec3( 0.44, 0.33, 0.325 ), vec3( 0.56, 0.485, 0.495 ), smoothstep( 0.0, 0.22, low ) ); ball = mix( ball, vec3( 0.235, 0.155, 0.155 ), smoothstep( 0.36, 0.6, o ) ); ball = mix( ball, vec3( 0.27, 0.165, 0.16 ), smoothstep( 0.36, 0.56, -o ) );
        vec3 drawn = b.z > 0.0 ? mix( pupil, ball, smoothstep( 0.92 - w, 1.05 + w, r ) ) : ball; /* 눈구석 쪽 그늘이 짙으면 돌려 볼 때 검은 쐐기가 박힌 듯하다 */ drawn *= mix( mix( 0.03, 0.2, smoothstep( 0.1, 0.45, -o ) ), 1.0, smoothstep( 0.0, 0.26 - 0.55 * max( droop, 0.0 ) /* 가늘게 뜬 눈은 그늘도 얇다. 안 그러면 흰자가 다 묻힌다 */, up - 0.07 + 0.12 * max( droop, 0.0 ) + 0.16 * smoothstep( 0.1, 0.5, -o ) ) ); if ( b.z > 0.0 ) { vec2 g = ( q - vec2( 0.5, -0.34 ) ) * mat2( 0.82, -0.57, 0.57, 0.82 ); drawn += vec3( 0.52, 0.49, 0.5 ) * smoothstep( 1.0, 0.3, length( g / vec2( 0.13, 0.3 ) ) ) * smoothstep( 0.02, 0.14, up ) + vec3( 0.05, 0.045, 0.05 ) * 0.35 * smoothstep( 1.0, 0.2, length( ( q - vec2( -0.25, 0.1 ) ) / vec2( 0.3, 0.2 ) ) ); } /* 원본 눈동자 오른쪽 아래의 눈빛. 없으면 표정을 지을 때 눈이 죽어 보인다 */
        c = mix( drawn, shot, max( smoothstep( 0.2, 0.9, exact ), smoothstep( 0.08, 0.5, facing ) * stare ) ); } // 시선이나 눈매가 그림과 다르면 그림을 덮었을 때 눈동자가 깨진다
      diffuseColor.rgb = c; }`).replace('#include <opaque_fragment>', LIT + `if ( photoOn < 0.5 ) { vec3 b = normalize( vBall ); vec2 k = b.xy / size; if ( b.z > 0.0 ) outgoingLight += vec3( 0.6 ) * smoothstep( 0.2, 0.06, length( ( k - vec2( 0.27, 0.17 ) ) * vec2( 1.0, 0.85 ) ) ) + vec3( 0.02, 0.014, 0.01 ) * smoothstep( 0.6, 0.1, length( k - vec2( -0.2, -0.4 ) ) ); }\n#include <opaque_fragment>`); // 눈빛. 조명이 어디 있든 눈이 살아 보이게 늘 하나 찍는다
  }; return m;
}

// ── 자세. 몸 비율이 저마다 달라서 각도 대신 팔다리가 향할 쪽을 적는다. x는 그 팔의 바깥쪽이다 ──
export const POSES = {
  서기: { upperarm: [0.17, -1, -0.02], lowerarm: [0.07, -1, 0.17], thigh: [0.05, -1, 0], calf: [0.02, -1, -0.04] },
  '짝다리': { upperarm: [0.2, -1, -0.05], lowerarm: [0.1, -1, 0.2], thigh: [0.09, -1, 0.05], calf: [0.02, -1, -0.12], right: { upperarm: [0.62, -0.78, -0.22], lowerarm: [-0.86, -0.42, 0.36] }, hips: -0.05 },
  앉기: { upperarm: [0.14, -1, 0.2], lowerarm: [-0.16, -0.235, 0.95], palm: 1.25, thigh: [0.14, -0.06, 1], calf: [0.03, -1, 0.02] },
  걷기: { upperarm: [0.12, -1, 0.28], lowerarm: [0.0, -0.9, 0.5], thigh: [0.03, -1, -0.32], calf: [0.02, -1, -0.62], right: { upperarm: [0.12, -1, -0.38], lowerarm: [0.04, -1, 0.02], thigh: [0.03, -1, 0.42], calf: [0.02, -1, 0.08] } },
};

// 이어진 천 조각마다 다리 뼈에 많이 매달려 있으면 아래옷으로 본다
function legs(src, bone, weight, bones) {
  const up = Uint32Array.from({ length: src.count }, (_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, leg = bones.map((b) => /thigh|calf|foot|ball/.test(b.name));
  for (let t = 0; t < src.tri.length; t += 3) { const a = root(src.vert[src.tri[t]]); up[root(src.vert[src.tri[t + 1]])] = a; up[root(src.vert[src.tri[t + 2]])] = a; }
  const sum = new Float32Array(src.count), all = new Float32Array(src.count);
  for (let i = 0; i < src.count; i++) { const r = root(i); all[r]++; for (let k = 0; k < 4; k++) if (leg[bone[i * 4 + k]]) sum[r] += weight[i * 4 + k] / 255; }
  return Float32Array.from(src.vert, (v) => { const r = root(v); return sum[r] / all[r] > 0.42 ? 1 : 0; });
}
const V3 = THREE.Vector3, Q = THREE.Quaternion;
const plain = (o = {}) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });

// ── 사람 하나 ──
export class Human {
  constructor() {
    this.root = new THREE.Group(); this.turn = 0; this.gaze = [0, 0]; this.blink = 0; this.face = '무표정'; this.pose = '서기'; this.extra = {}; this.ask = 0; this.worn = {};
    this.bones = BODY.meta.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; return o; });
    BODY.meta.bones.forEach((b, i) => (b.parent < 0 ? this.root : this.bones[b.parent]).add(this.bones[i]));
    this.bone = Object.fromEntries(this.bones.map((b) => [b.name, b])); this.skeleton = new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4()));
    this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = 2048; this.skin = new THREE.CanvasTexture(this.canvas); this.skin.colorSpace = THREE.SRGBColorSpace; this.skin.anisotropy = 8;
    const m = skinMaterial(); m.map = this.skin;
    const fine = this.fine = again(refine({ vert: BODY.vert, uv: BODY.uv, tri: BODY.tri, count: COUNT }, BODY.bone, BODY.weight, (v) => v < 13380 && BODY.pos[v * 3 + 1] > 5.0 && Math.abs(BODY.pos[v * 3]) < 1.6), BODY.pos, (p) => Math.abs(p[0]) > 0.62 && p[1] > 6.45 && p[1] < 7.95 && p[2] < 0.8 && p[2] > -0.4);
    this.body = this.mesh(fine, BODY.bone, BODY.weight, m); this.body.onBeforeRender = (view, __, camera) => { // 기준 그림을 찍은 자리에서 보고 있는지. 귀 앞 그늘은 그때만 그림대로 둔다
      if (!this.cam) { this.body.material.userData.u.facing.value = 0; this.body.material.userData.u.exact.value = 0; return; } const eye = new V3().setFromMatrixPosition(camera.matrixWorld), at = this.bones.indexOf(this.bone.head), mid = new V3(0, 0.85, 0);
      const back = this.body.material.userData.u.headBack.value.multiplyMatrices(this.bone.head.matrixWorld, this.skeleton.boneInverses[at]).invert(); eye.applyMatrix4(back); const off = eye.distanceTo(new V3(...this.cam.eye).multiplyScalar(0.1)); this.sit(view, camera, back, off < 1e-4); const P = camera.projectionMatrix.elements, one = eye.distanceTo(mid) * 20 / this.cam.D * this.cam.F, seen = Math.max(one / P[0] / 1040, one / P[5] / 1250), inside = smooth(1.2, 1.06, seen); /* 화면이 그림 밖까지 넓게 잡으면 그림 전용 처리가 그림 테두리에서 계단처럼 끊긴다. 그때는 조금 돌려 본 모습으로 그린다 */ const cos = eye.sub(mid).normalize().dot(new V3(...this.cam.eye).multiplyScalar(0.1).sub(mid).normalize()); this.body.material.userData.u.aside.value = eye.x;
      this.body.material.userData.u.facing.value = Math.min(0.86 + 0.14 * inside, Math.max(0, 1.04 - Math.acos(Math.min(1, cos)) / 0.26)); /* 15도쯤 돌 때까지 고르게 푼다. 늦게 풀면 조금만 돌려도 그림의 턱선과 배경이 어긋난 채 보인다 */ this.body.material.userData.u.exact.value = smooth(0.9985, 0.9998, cos) * inside; this.body.material.uniformsNeedUpdate = true; if (this.pad) this.pad.visible = eye.x < -0.9; /* 틈은 오른쪽에서 많이 돌려 볼 때만 보인다 */
    };
    this.body.geometry.setAttribute('zone', new THREE.BufferAttribute(spread(fine, ZONE, 4), 4)); this.body.geometry.setAttribute('neck', new THREE.BufferAttribute(spread(fine, NECK, 1), 1)); this.body.geometry.setAttribute('lidShare', new THREE.BufferAttribute(spread(fine, Float32Array.from({ length: BODY.vert.length * 2 }, (_, i) => { const v = BODY.vert[i >> 1]; return v < 13380 ? SHUT.share[v * 2 + (i & 1)] : 0; }), 2), 2)); this.body.geometry.setAttribute('front', new THREE.BufferAttribute(spread(fine, FRONT, 3), 3)); this.mates = twins(spread(fine, Float32Array.from({ length: BODY.vert.length * 3 }, (_, i) => BODY.pos[BODY.vert[Math.floor(i / 3)] * 3 + i % 3]), 3));
    this.paint = document.createElement('canvas'); this.paintMap = new THREE.CanvasTexture(this.paint); this.paintMap.colorSpace = THREE.SRGBColorSpace; this.paintMap.anisotropy = 8;
  }
  /** 눈이 꼭 찍은 자리에 있을 때 화면의 점이 그림의 어느 점인지 구해 둔다. 아니면 비운다 */
  sit(view, camera, back, same) {
    const u = this.body.material.userData.u, seat = u.seat.value; if (!same) { seat.set(0, 0, 0, 0, 0, 0, 0, 0, 0); return; }
    const p = view.getCurrentViewport(new THREE.Vector4()), i = camera.projectionMatrixInverse.elements, k = u.refK.value; // 화면 점 → 카메라에서 뻗는 방향 → 머리 기준 방향 → 그림 점
    const ray = new THREE.Matrix3().set(i[0] * 2 / p.z, i[4] * 2 / p.w, i[12] - i[0] * (1 + 2 * p.x / p.z) - i[4] * (1 + 2 * p.y / p.w), i[1] * 2 / p.z, i[5] * 2 / p.w, i[13] - i[1] * (1 + 2 * p.x / p.z) - i[5] * (1 + 2 * p.y / p.w), 0, 0, -1);
    const turn = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().multiplyMatrices(back, camera.matrixWorld)); seat.copy(u.refR.value).multiply(turn).multiply(ray);
    seat.premultiply(new THREE.Matrix3().set(k.z, 0, -k.x, 0, -k.z, -k.y, 0, 0, -1));
  }
  mesh(src, bone, weight, material) {
    const g = new THREE.BufferGeometry(), n = src.vert.length, si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { si[i * 4 + k] = bone[src.vert[i] * 4 + k]; sw[i * 4 + k] = weight[src.vert[i] * 4 + k]; }
    if (src.mid) for (let i = 0; i < src.mid.length / 3; i++) { // 나눈 점은 두 끝점이 매달린 뼈를 함께 따른다
      const sum = new Map(); for (const e of [src.mid[i * 3], src.mid[i * 3 + 1]]) for (let k = 0; k < 4; k++) if (sw[e * 4 + k]) sum.set(si[e * 4 + k], (sum.get(si[e * 4 + k]) || 0) + sw[e * 4 + k]);
      const top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4), all = top.reduce((a, b) => a + b[1], 0) || 1; for (let k = 0; k < 4; k++) { si[(src.first + i) * 4 + k] = top[k]?.[0] || 0; sw[(src.first + i) * 4 + k] = Math.round((top[k]?.[1] || 0) / all * 255); } whole(sw, (src.first + i) * 4);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(src.uv, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); g.setIndex(new THREE.BufferAttribute(src.tri, 1));
    const m = new THREE.SkinnedMesh(g, material); m.userData.src = src; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.bind(this.skeleton, new THREE.Matrix4()); this.root.add(m); return m;
  }
  /** 같은 모양을 다른 재질로 한 번 더 그린다 */
  twin(m, make, tri) {
    const g = m.geometry; let h = g; if (tri) { h = new THREE.BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(new THREE.BufferAttribute(tri, 1)); }
    const t = new THREE.SkinnedMesh(h, make()); t.frustumCulled = false; t.receiveShadow = true; t.renderOrder = 3; t.bind(this.skeleton, new THREE.Matrix4()); this.root.add(t); m.userData.twin = t; m.userData.again = () => { t.material = make(); };
  }
  // 점 자리를 그림 순서로 옮기고 면이 바라보는 쪽을 다시 잰다
  fill(m, P, fresh) {
    const { vert, count, mid, first, bend } = m.userData.src, tri = m.userData.src.coarse || m.userData.src.tri, g = m.geometry, p = g.attributes.position.array, nn = g.attributes.normal.array, N = m.userData.n ||= new Float32Array(count * 3); N.fill(0);
    for (let t = 0; t < tri.length; t += 3) {
      const a = vert[tri[t]] * 3, b = vert[tri[t + 1]] * 3, c = vert[tri[t + 2]] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; }
    }
    for (let i = 0; i < vert.length; i++) { const v = vert[i] * 3, l = Math.hypot(N[v], N[v + 1], N[v + 2]) || 1; for (let k = 0; k < 3; k++) { p[i * 3 + k] = P[v + k] * M; nn[i * 3 + k] = N[v + k] / l; } }
    if (mid) for (let i = 0; i < mid.length; i += 3) {
      const a = mid[i] * 3, b = mid[i + 1] * 3, o = (first + i / 3) * 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], ua = (dx * nn[a] + dy * nn[a + 1] + dz * nn[a + 2]) * 0.1875 * mid[i + 2], ub = (dx * nn[b] + dy * nn[b + 1] + dz * nn[b + 2]) * 0.1875 * mid[i + 2]; let l = 0;
      for (let k = 0; k < 3; k++) { p[o + k] = (p[a + k] + p[b + k]) / 2 - ua * nn[a + k] + ub * nn[b + k]; nn[o + k] = nn[a + k] + nn[b + k]; l += nn[o + k] ** 2; } l = Math.sqrt(l) || 1; for (let k = 0; k < 3; k++) nn[o + k] /= l;
      if (bend && bend[i / 3 * 2] >= 0) { const c = bend[i / 3 * 2] * 3, d = bend[i / 3 * 2 + 1] * 3; for (let k = 0; k < 3; k++) p[o + k] = (p[a + k] + p[b + k]) * 0.5625 - (p[c + k] + p[d + k]) * 0.0625; }
    }
    const s = m.userData.src; if (s.soft) { // 귀는 표정에 따라 움직이지 않으므로 얼굴을 새로 만들 때만 펴고 그 뒤로는 옮겨 적는다
      if (fresh || !s.kept) { round(s, p, nn); s.kept = s.soft.map((g) => [...p.subarray(g.one * 3, g.one * 3 + 3), ...nn.subarray(g.one * 3, g.one * 3 + 3)]); }
      else s.soft.forEach((g, i) => { for (const v of g.all) for (let k = 0; k < 3; k++) { p[v * 3 + k] = s.kept[i][k]; nn[v * 3 + k] = s.kept[i][k + 3]; } }); }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  }
  // 옷과 머리카락의 점은 몸의 세 점에 매달려 있다
  fit(src, P) {
    const s = [0, 1, 2].map((k) => { const e = src.meta.scale?.[k]; return e ? Math.abs(P[e[0] * 3 + k] - P[e[1] * 3 + k]) / e[2] : 1; }), out = src.out ||= new Float32Array(src.count * 3), { ref, w, off } = src;
    for (let i = 0; i < src.count * 3; i += 3) for (let k = 0; k < 3; k++) out[i + k] = P[ref[i] * 3 + k] * w[i] + P[ref[i + 1] * 3 + k] * w[i + 1] + P[ref[i + 2] * 3 + k] * w[i + 2] + off[i + k] * s[k];
    return out;
  }
  async put(slot, name, material) {
    const now = this.worn[slot]; if (now?.name === name) { if (now.m) { now.m.material = material; now.m.userData.again?.(); } return; }
    const src = name ? { ...await bin(name) } : null; if (now?.m) { this.root.remove(now.m, ...(now.m.userData.twin ? [now.m.userData.twin] : [])); now.m.geometry.dispose(); }
    if (!src) { this.worn[slot] = { name }; return; }
    src.count = src.ref.length / 3; const bone = new Uint8Array(src.count * 4), weight = new Uint8Array(src.count * 4);
    for (let i = 0; i < src.count; i++) {
      const sum = new Map(); for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) { const q = src.ref[i * 3 + k] * 4 + j, w = BODY.weight[q] * Math.max(0, src.w[i * 3 + k]); if (w) sum.set(BODY.bone[q], (sum.get(BODY.bone[q]) || 0) + w); }
      const top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4), all = top.reduce((a, b) => a + b[1], 0) || 1; if (!top.length) top.push([this.bones.indexOf(this.bone.head), 1]);
      top.forEach(([b, w], j) => { bone[i * 4 + j] = b; weight[i * 4 + j] = Math.round(w / all * 255); }); whole(weight, i * 4);
    }
    if (slot === 'outfit') { // 옷은 점이 성겨 깃과 어깨가 각져 보인다. 두 번 나누고 트인 선은 곡선으로 잇는다
      const bend = []; for (let n = 0; n < 2; n++) { const rim = rims(src), old = src.vert.length, more = n ? again(src, this.fit(src, BODY.pos), () => true) : refine(src, bone, weight, () => true); Object.assign(src, more, { soft: null, faces: null }); for (let i = (old - src.first) * 3; i < src.mid.length; i += 3) bend.push(...rim(src.mid[i], src.mid[i + 1])); }
      src.bend = Int32Array.from(bend);
    }
    const m = this.mesh(src, bone, weight, material); this.worn[slot] = { name, m }; m.renderOrder = { brow: 1, lash: 2 }[slot] || 0;
    if (slot === 'outfit') m.geometry.setAttribute('leg', new THREE.BufferAttribute(legs(src, bone, weight, this.bones), 1));
    if (slot === 'hair' && material.alphaTest) this.twin(m, () => Object.assign(m.material.clone(), { transparent: true, depthWrite: false, alphaTest: 0.03, alphaToCoverage: false })); // 끝이 가는 머리카락은 반투명으로 한 번 더 그린다
    if (slot === 'eyeball') { m.userData.film = src.film; this.twin(m, () => new THREE.MeshStandardMaterial({ color: '#000', roughness: 0.04, envMapIntensity: 1.1, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), src.film); }
  }

  /** 배우 정보를 받아 모습을 바꾼다. 받는 도중에 새 요청이 오면 옛것은 버린다 */
  async apply(a) {
    const turn = ++this.ask, find = (k, id) => LIST[k].find((q) => q.id === id), late = () => turn !== this.ask;
    const look = async (row, tint, more = {}) => { // 물들일 색이 있으면 색을 뺀 그림에 입힌다
      const dye = tint && row.dye, m = plain({ roughness: more.roughness ?? row.rough, side: THREE.DoubleSide });
      if (row.map) m.map = await texture(dye ? row.dye : row.map); if (row.bump) m.normalMap = await texture(row.bump, false); if (tint) m.color.set(tint);
      if (row.cut && more.soft) Object.assign(m, { transparent: true, depthWrite: false, alphaTest: 0.02 }); else if (row.cut) { m.alphaTest = 0.5; m.alphaToCoverage = true; }
      return m;
    };
    // 윗옷과 아래옷이 한 벌로 묶인 자료라서 점마다 적어 둔 위아래 표시로 색을 따로 입힌다
    const cloth = async (row, top, bottom, solid) => {
      const m = await look(row), u = { dye: { value: row.dye ? await texture(row.dye) : m.map }, top: { value: new THREE.Color(top || '#fff') }, bottom: { value: new THREE.Color(bottom || '#fff') }, on: { value: new THREE.Vector2(top ? 1 : 0, bottom ? 1 : 0) }, solid: { value: solid ? 0.26 : 9 } };
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float leg; varying float vLeg;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeg = leg;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLeg; uniform sampler2D dye; uniform vec3 top, bottom; uniform vec2 on; uniform float solid;').replace('#include <map_fragment>', '#include <map_fragment>\n{ float low = step( 0.5, vLeg ); diffuseColor.rgb = mix( diffuseColor.rgb, clamp( texture2D( dye, vMapUv ).rgb, vec3( solid < 1.0 ? mix( solid * 0.93, 0.0, low ) : 0.0 ) /* 단색 옷에 재봉선 토막이 검은 자국으로 남는다 */, vec3( mix( solid, 9.0, low ) ) ) * mix( top, bottom, low ) * 1.15, mix( on.x, on.y, low ) ); }');
      }; return m;
    };
    const hair = find('hair', a.hair), fit = find('outfit', a.outfit), shoe = find('shoes', a.shoes), brow = find('brow', a.brow), lash = find('lash', a.lash), dark = new THREE.Color(a.hairColor).multiplyScalar(0.55);
    if (!fit || !shoe) throw new Error('옷이나 신발이 목록에 없습니다');
    const [P, lips, mats] = await Promise.all([shapeOf(a), texture('mask-lips', false), Promise.all([hair && look(hair, a.hairColor, { roughness: 0.6 }), cloth(fit, a.topColor, a.bottomColor, a.plainTop), look(shoe, a.shoesColor), brow && look(brow, `#${dark.getHexString()}`, { soft: 1 }), look(lash, '#1a1412', { soft: 1 }),
      look(LIST.teeth[0], null, { roughness: 0.3 }), look(LIST.tongue[0], a.photo && '#8a5450', { roughness: 0.5 }), null])]);
    const skinKey = JSON.stringify(skinMix(a)); if (late()) return false;
    if (skinKey !== this.skinKey) { this.mean = await paintSkin(this.canvas, a); this.skinKey = skinKey; this.skin.needsUpdate = true; }
    this.locks = STYLES[a.hair]?.traced ? await (await fetch(new URL(`data/${STYLES[a.hair].traced}.json`, import.meta.url))).json() : null;
    const eye = eyeMaterial(a, this.body.material.userData.u.exact, this.body.material.userData.u.headBack, this.body.material.userData.u.facing, this.body.material.userData.u.stare, this.body.material.userData.u.droop);
    const wants = [['hair', hair && `hair-${hair.id}`], ['outfit', `outfit-${fit.id}`], ['shoes', `shoes-${shoe.id}`], ['brow', brow && `brow-${brow.id}`], ['lash', `lash-${lash.id}`], ['teeth', `teeth-${LIST.teeth[0].id}`], ['tongue', `tongue-${LIST.tongue[0].id}`], ['eyeball', 'eyeball-eyes']];
    for (let i = 0; i < wants.length; i++) { await this.put(wants[i][0], wants[i][1] || null, [...mats.slice(0, 7), eye][i]); if (late()) return false; }
    this.worn.lash.m.material.opacity = a.lashOn; this.worn.eyeball.m.userData.twin.visible = !a.photo; this.worn.lash.m.castShadow = this.worn.eyeball.m.castShadow = false;
    const u = this.body.material.userData.u; u.lips.value = lips; u.skinColor.value.set(a.skin); u.clean.value = a.clean; u.lip.value.set(a.lipColor); u.lipOn.value = a.lip; u.lipFade.value = a.lipFade; u.beard.value = a.beard; u.beardColor.value.copy(dark).multiplyScalar(0.8); u.rough.value = 0.58 - a.shine * 0.24; u.scalpOn.value = a.hair ? 1 : 0.35; u.mean.value.copy(this.mean); u.tint.value = a.tint || null; u.tintOn.value = a.tint ? 1 : 0; this.cam = a.photo ? camera(a.photo.cam) : null; aim(u, this.cam, a.photo?.skin || null, a.photo?.neck, a.photo?.hair); u.eyePhoto.value = a.photo?.eye || null; if (a.photo?.shirt) { tailor(this.worn.outfit.m.material, u, a.photo.shirt); this.worn.outfit.m.material.toneMapped = false; } this.body.material.toneMapped = !a.photo;
    const faceKey = JSON.stringify([a.browStyle, a.browThick, a.browDark, a.browColor, a.hairColor, a.contour, a.glow, a.blush, a.blushColor, a.shadow, a.shadowColor, a.aegyo, a.fold, a.liner, a.freckle]);
    if (faceKey !== this.faceKey) { this.faceKey = faceKey; drawFace(this.paint, { browColor: `#${dark.getHexString()}`, ...a }, LIDS, seeded(11)); this.paintMap.dispose(); this.paintMap.needsUpdate = true; } u.paint.value = this.paintMap;
    // 옷에 가려진 살은 그리지 않는다. 움직일 때 옷을 뚫고 나오는 것도 막는다
    const hide = new Uint8Array(COUNT); for (const k of ['outfit', 'shoes']) for (const v of this.worn[k].m.userData.src.hide) if (P[v * 3 + 1] < P[12053 * 3 + 1] - (Math.abs(P[v * 3]) < 1.5 && P[v * 3 + 2] > -0.8 ? 3 : 1.7)) hide[v] = 1; // 옷깃이 트인 끝에서는 살을 남긴다. 빼면 옷 속이 검게 보인다
    this.body.geometry.setIndex(new THREE.BufferAttribute(this.fine.tri.filter((_, i) => { const { tri, vert } = this.fine, t = i - i % 3; return !(hide[vert[tri[t]]] && hide[vert[tri[t + 1]]] && hide[vert[tri[t + 2]]]); }), 1));
    if (this.cam && a.nape) { const H = this.bones.indexOf(this.bone.head); drape(this.cam, P, a.nape, (i) => { if (i >= 13380) return 0; let w = 0; for (let j = 0; j < 4; j++) if (BODY.bone[i * 4 + j] === H) w += BODY.weight[i * 4 + j]; return 1 - smooth(0.6, 0.98, w / 255); }); } // 목 왼쪽 선. 턱은 건드리지 않는다
    if (this.cam && a.edge) drape(this.cam, P, a.edge, (i) => i < 13380 ? 1 : 0); // 얼굴 테두리를 그림의 선에 맞춘다
    if (this.cam) for (let i = 0; i < 13380; i++) { // 원본 얼굴은 눈꼬리가 눈동자만큼 앞으로 나와 있어 옆에서 보면 눈이 없는 듯 보인다. 그림을 찍은 방향 그대로 뒤로 물려 앞에서 본 모습은 바뀌지 않게 한다
      if (P[i * 3] > 0.35) P[i * 3] += 0.075 * Math.exp(-(((P[i * 3 + 2] - 0.62) / 0.19) ** 2)) * smooth(7.7, 8.05, P[i * 3 + 1]) * smooth(8.46, 8.26, P[i * 3 + 1]); // 왼쪽 볼 뒤가 오른쪽보다 꺼져 있어 고개를 조금 돌리면 턱 옆에 접힌 줄이 생긴다. 오른쪽만큼 채운다
      const x = Math.abs(P[i * 3]), y = P[i * 3 + 1], z = P[i * 3 + 2]; if (z < 1.05 || x < 0.1) continue; const w = -0.06 * Math.exp(-(((x - 0.55) / 0.08) ** 2) - ((y - 8.82) / 0.085) ** 2) * smooth(0.38, 0.46, x) - (0.028 + 0.012 * smooth(8.92, 9.0, y)) * smooth(8.8, 8.88, y) * smooth(9.4, 9.02, y) * smooth(1.18, 1.36, z) * smooth(0.12, 0.38, x) * smooth(0.58, 0.4, x) /* 눈썹 아래 살이 눈썹뼈보다 앞으로 나와 옆에서 혹처럼 보인다 */, e = this.cam.eye, d = [e[0] - P[i * 3], e[1] - y, e[2] - z], l = Math.hypot(...d); for (let k = 0; k < 3; k++) P[i * 3 + k] += d[k] / l * w;
    }
    if (this.cam && a.lids) drape(this.cam, P, a.lids, (i) => i < 13380 ? 1 : 0, 11); // 눈꺼풀 선. 그림은 그대로 비추므로 눈이 트인 모양만 바뀐다
    this.actor = a; this.P = P; this.joints(); this.fill(this.body, P, true); { const g = this.body.geometry, [ear, earN] = spare(this.fine, g.attributes.position.array, g.attributes.normal.array); g.setAttribute('ear', new THREE.BufferAttribute(ear, 3)); g.setAttribute('earN', new THREE.BufferAttribute(earN, 3)); } for (const [k, from, s] of [['rest', 'position', 10], ['restN', 'normal', 1]]) this.body.geometry.setAttribute(k, new THREE.BufferAttribute(this.body.geometry.attributes[from].array.map((v) => v * s), 3));
    this.body.geometry.setAttribute('inner', new THREE.BufferAttribute(this.inner = buried(this.body.geometry.attributes.rest.array, this.fine.tri), 1));
    { const g = this.body.geometry, R = g.attributes.rest.array, T = g.index.array, gone = (v) => this.inner[v] > 0 && R[v * 3 + 1] > 8.52 && Math.abs(R[v * 3]) < 0.7; // 눈구멍 안쪽은 눈알에 막혀 안 보인다. 그리면 얇은 면이 볼 위에 점으로 새어 나온다
      g.setIndex(new THREE.BufferAttribute(T.filter((_, i) => { const t = i - i % 3; return !(gone(T[t]) && gone(T[t + 1]) && gone(T[t + 2])); }), 1)); }
    const r = this.body.geometry.attributes; for (const [k, from] of [['twin', r.rest.array], ['twinN', r.restN.array]]) { const o = new Float32Array(from.length); this.mates.forEach((v, i) => { const e = (i - this.fine.first) * 3; for (let c = 0; c < 3; c++) o[i * 3 + c] = v >= 0 ? from[v * 3 + c] : e >= 0 ? (o[this.fine.mid[e] * 3 + c] + o[this.fine.mid[e + 1] * 3 + c]) / 2 : from[i * 3 + c] * (c ? 1 : -1); }); this.body.geometry.setAttribute(k, new THREE.BufferAttribute(o, 3)); }
    this.express(true); this.comb(a); if (a.photo?.trace) { const u = this.body.material.userData.u; trace(this.body.material, u, a.photo.trace, null, 10, true); trace(this.worn.outfit.m.material, u, a.photo.trace, null, 16, false, { value: 1 }); trace(this.worn.eyeball.m.material, u, a.photo.trace, null, 0, false, u.stare); this.shell?.forEach((m, i) => trace(m.material, u, a.photo.trace, i % 2, 10, false, { value: 1 })); } this.stand(); return true;
  }
  /** 직접 키운 머리카락. 얼굴 모양이 바뀌면 새 머리 모양에 맞춰 다시 키운다 */
  comb(a) {
    const own = STYLES[a.hair], ix = (n) => this.bones.indexOf(this.bone[n]); if (this.hair) { this.root.remove(this.hair, this.hairSoft); this.hair.geometry.dispose(); this.hair = null; } for (const m of this.shell || []) { this.root.remove(m); m.geometry.dispose(); } this.shell = null; if (this.wisps) { this.root.remove(this.wisps); this.wisps.geometry.dispose(); this.wisps = null; } if (!own) return;
    const put = (g, make) => [false, true].map((soft) => { const m = new THREE.SkinnedMesh(g, make(soft)); m.frustumCulled = false; m.receiveShadow = false; m.castShadow = !soft; m.renderOrder = soft ? 4 : 0; m.bind(this.skeleton, new THREE.Matrix4()); this.root.add(m); return m; });
    if (this.cam) { // 그림을 비추는 배우는 머리카락도 그림에서 가져온다
      const F = field(this.P, BODY.pos), map = a.photo.hair, V = volume(this.cam, F, map.image), at = ix('head'), depth = fleshDepth(this.cam, map.image, { P: this.P, tri: BODY.tri, vert: BODY.vert });
      const back = growBack(this.cam, V, F, map.image, at, depth, [this.P[12012 * 3 + 1], this.P[12053 * 3 + 1]]); if (a.nape) { const p = back.attributes.position.array, q = Float32Array.from(p, (x) => x / M); drape(this.cam, q, a.nape); q.forEach((x, i) => { p[i] = x * M; }); } // 목을 옮긴 만큼 뒷머리도 옮겨야 목이 뚫고 나오지 않는다
      this.body.material.userData.u.crown.value.set(...F.C); const front = growShell(this.cam, V, map.image, at, depth), flip = flipSide(this.cam, V, F, front, depth); hem(front, V, F, map.image, back); this.shell = [...put(back, (soft) => shellMaterial(map, soft, true, false, this.body.material.userData.u.facing, F.C)), ...put(front, (soft) => shellMaterial(map, soft, false, false, this.body.material.userData.u.facing, F.C)), ...put(flip, (soft) => shellMaterial(map, soft, false, true, this.body.material.userData.u.facing, F.C))]; this.shell[3].renderOrder = 6; { const { g, m } = growWisps(back, F.C, at, seeded(11), this.body.material.userData.u.facing, map), w = this.wisps = new THREE.SkinnedMesh(g, m); w.frustumCulled = false; w.bind(this.skeleton, new THREE.Matrix4()); this.root.add(w); } if (this.worn.outfit) this.lining(); this.gag(); return;
    }
    const g = growHair(this.P, BODY, a.hair, seeded(a.seed + 1), { head: ix('head'), neck: ix('neck_01'), spine: ix('spine_03') }, this.locks); [this.hair, this.hairSoft] = put(g, (soft) => hairMaterial(a.hairColor, soft, seeded(5)));
  }
  /** 왼쪽 깃과 앞섶 사이는 깊이로 벌어져 있어서 오른쪽에서 보면 배경이 세모로 뚫려 보인다. 그 사이를 어두운 안감으로 막는다 */
  lining() {
    if (this.pad) { this.root.remove(this.pad); this.pad.geometry.dispose(); } const p = [[0.62, 7.13, 0.57], [0.61, 7.12, 0.66], [0.63, 6.88, 0.62], [0.62, 6.88, 0.78]], src = this.worn.outfit.m.geometry.attributes, S = src.position, g = new THREE.BufferGeometry(), near = p.map((q) => { let k = 0, best = 9; for (let i = 0; i < S.count; i++) { const d = Math.hypot(S.getX(i) - q[0] * M, S.getY(i) - q[1] * M, S.getZ(i) - q[2] * M); if (d < best) { best = d; k = i; } } return k; });
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.flat().map((x) => x * M)), 3)); g.setIndex([0, 2, 1, 1, 2, 3]); for (const k of ['skinIndex', 'skinWeight']) { const s = src[k]; g.setAttribute(k, new THREE.BufferAttribute(new s.array.constructor(near.flatMap((n) => [...s.array.slice(n * 4, n * 4 + 4)])), 4, s.normalized)); }
    this.pad = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial({ color: 0x29292c, side: THREE.DoubleSide, toneMapped: false })); this.pad.frustumCulled = false; this.pad.bind(this.skeleton, new THREE.Matrix4()); this.root.add(this.pad);
  }
  /** 다문 입술 사이에는 실금 같은 틈이 있어서 아래나 옆에서 보면 뒤 배경이 흰 점으로 비친다. 입술 바로 뒤를 어두운 막으로 막는다 */
  gag() {
    if (this.veil) { this.root.remove(this.veil); this.veil.geometry.dispose(); } const p = [], tri = [], n = 12, src = this.body.geometry.attributes, S = src.position, g = new THREE.BufferGeometry();
    for (let i = 0; i <= n; i++) { const x = -0.28 + 0.56 * i / n, z = 1.475 - 0.7 * x * x; p.push([x, 8.15, z], [x, 8.04, z]); if (i < n) tri.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); } for (const s of [-1, 1]) { const k = p.length, e = s < 0 ? 0 : n * 2; p.push([s * 0.24, 8.15, 0.7], [s * 0.24, 8.04, 0.7]); tri.push(e, e + 1, k, k, e + 1, k + 1); } // 양 끝은 안으로 접어 비스듬히 볼 때도 막는다
    let k = 0, best = 9; for (let i = 0; i < S.count; i++) { const d = Math.hypot(S.getX(i), S.getY(i) - 8.17 * M, S.getZ(i) - 1.6 * M); if (d < best) { best = d; k = i; } }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.flat().map((x) => x * M)), 3)); g.setIndex(tri); for (const q of ['skinIndex', 'skinWeight']) { const s = src[q]; g.setAttribute(q, new THREE.BufferAttribute(new s.array.constructor(p.flatMap(() => [...s.array.slice(k * 4, k * 4 + 4)])), 4, s.normalized)); }
    this.veil = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial({ color: 0x2a1415, side: THREE.DoubleSide, toneMapped: false })); this.veil.frustumCulled = false; this.veil.visible = !!this.quiet; const { facing } = this.body.material.userData.u; this.veil.material.onBeforeCompile = (s) => { s.uniforms.facing = facing; s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float facing;\nvoid main() { if ( facing > 0.97 ) discard; /* 원본 각도에는 틈이 없다 */'); }; this.veil.bind(this.skeleton, new THREE.Matrix4()); this.root.add(this.veil);
  }
  joints() {
    const P = this.P; this.rest = BODY.meta.bones.map((b) => new V3(...middle(P, b.head)).multiplyScalar(M));
    BODY.meta.bones.forEach((b, i) => { this.bones[i].position.copy(this.rest[i]); if (b.parent >= 0) this.bones[i].position.sub(this.rest[b.parent]); this.skeleton.boneInverses[i].makeTranslation(-this.rest[i].x, -this.rest[i].y, -this.rest[i].z); });
    let lo = 1e9, hi = -1e9; for (let i = 0; i < 13380; i++) { const y = P[i * 3 + 1]; if (y < lo) lo = y; if (y > hi) hi = y; } this.floor = lo * M; this.tall = (hi - lo) * 10;
    this.eyes = ['joint-l-eye', 'joint-r-eye'].map((k) => middle(P, BODY.meta.marks[k])); if (this.cam) for (const c of this.eyes) c[2] += EYE_OUT;
  }
  /** 표정, 말하는 입, 눈 깜빡임, 눈길을 얼굴에 얹는다 */
  express(all) {
    if (!this.P) return; const P = this.F ||= new Float32Array(COUNT * 3); P.set(this.P);
    // 원본 얼굴은 입이 살짝 벌어지고 처져 있어 가만히 있을 때 조금 다문다. 그림을 비추는 배우는 그림이 이미 다문 입이다
    const mix = { 'mouth-compression': this.cam ? 0 : 0.1, ...FACES[this.face] }; for (const [k, w] of Object.entries(lr('eye-*-slit', this.actor.sleepy || 0))) mix[k] = (mix[k] || 0) + w;
    for (const [k, w] of Object.entries(this.extra)) mix[k] = (mix[k] || 0) + w;
    for (const s of ['left', 'right']) { const k = `eye-${s}-closure`; mix[k] = Math.max(mix[k] || 0, this.blink); if (this.blink > 0.4) mix[`eye-${s}-opened-up`] = 0; }
    if (this.cam) { // 그림과 똑같은 무표정에 가까울수록 1. 눈길까지 카메라를 볼 때만 눈알도 그림 그대로 둔다
      const u = this.body.material.userData.u, e = this.cam.eye, d = [e[0], e[1] - 7.3, e[2] - 1.1], off = Math.hypot(this.gaze[0] - Math.atan2(d[0], d[2]) + 0.05, this.gaze[1] - Math.atan2(d[1], Math.hypot(d[0], d[2])) + 0.04);
      u.still.value = 1 - clamp(Object.values(mix).reduce((s, w) => s + Math.abs(w), 0) * 8); u.stare.value = u.still.value * (1 - clamp(off * 12)); u.grin.value = clamp((mix['mouth-corner-puller'] || 0) * 1.4); u.droop.value = 0.35 * ((mix['eye-left-slit'] || 0) + (mix['eye-right-slit'] || 0)) - 0.06 * ((mix['eye-left-opened-up'] || 0) + (mix['eye-right-opened-up'] || 0)); }
    for (const [k, w] of Object.entries(mix)) if (OWN[k]) for (const [i, x, y, z] of OWN[k]) { P[i * 3] += x * w; P[i * 3 + 1] += y * w; P[i * 3 + 2] += z * w; } else for (const [r, rw] of races(this.actor)) add(P, FACE, `${r}/${k}`, Math.min(w, 1) * rw);
    if (this.cam) { // 눈을 감을수록 윗눈꺼풀 끝을 아랫눈꺼풀 선 조금 아래까지 끌어내린다
      const b = clamp(this.blink), ease = b * b; this.body.material.userData.u.shut.value = b;
      if (b > 0) for (const { sign, rim, under, list } of SHUT.sides) {
        const X = (v) => P[v * 3] * sign, y1 = curve(rim.map((v) => [X(v), P[v * 3 + 1]])), z1 = curve(rim.map((v) => [X(v), P[v * 3 + 2]])), y2 = curve(under.map((v) => [X(v), P[v * 3 + 1]])), z2 = curve(under.map((v) => [X(v), P[v * 3 + 2]])), a = X(rim[0]), c = X(rim[rim.length - 1]);
        const to = list.map(([i, w]) => { const x = X(i), k = Math.sin(Math.PI * clamp((x - a) / (c - a))); return [i, w * ease * (y2(x) - 0.03 * k - y1(x)), w * ease * (z2(x) + 0.012 * k - z1(x))]; });
        for (const [i, y, z] of to) { P[i * 3 + 1] += y; P[i * 3 + 2] += z; }
      }
    }
    this.fill(this.body, P);
    // 다문 입 안은 빛이 들지 않는다. 벌릴수록 치아와 혀가 밝아진다
    const lit = 0.1 + 0.9 * clamp(((mix['mouth-open'] || 0) + (mix['lip-up'] || 0) * 0.3 + (mix['mouth-part-later'] || 0) * 0.5) * 5); for (const k of ['teeth', 'tongue']) if (this.worn[k]?.m) this.worn[k].m.visible = !this.cam || lit > 0.13; this.quiet = !!this.cam && lit <= 0.13 && !Object.keys(mix).some((k) => /^(mouth|lip)/.test(k) && Math.abs(mix[k]) > 0.02); /* 입을 움직이면 막이 입꼬리 살을 뚫고 나온다 */ if (this.veil) this.veil.visible = this.quiet; for (const k of ['teeth', 'tongue']) this.worn[k]?.m?.material.color[this.cam && k === 'tongue' ? 'setRGB' : 'setScalar'](...(this.cam && k === 'tongue' ? [0.12, 0.034, 0.036].map((x) => x * lit) : [lit * (k === 'tongue' ? 0.45 : this.cam ? 1.25 : 0.85)])); this.body.material.userData.u.gape.value = clamp((lit - 0.1) * 4); if (this.cam && this.worn.tongue?.m) Object.assign(this.worn.tongue.m.material, { roughness: 1, envMapIntensity: 0 });
    for (const k of all ? ['brow', 'lash', 'teeth', 'tongue', 'eyeball', 'hair', 'outfit', 'shoes'] : ['brow', 'lash', 'teeth', 'tongue', 'eyeball']) {
      const m = this.worn[k]?.m; if (!m) continue; const src = m.userData.src, still = k === 'eyeball' || k === 'hair' || k === 'outfit' || k === 'shoes', out = this.fit(src, still ? this.P : P);
      if (k === 'eyeball') { // 눈알은 저마다 가운데를 축으로 돈다
        if (this.cam) for (let i = 2; i < out.length; i += 3) out[i] += EYE_OUT;
        const g = m.geometry, ball = g.attributes.ball || g.setAttribute('ball', new THREE.BufferAttribute(new Float32Array(src.vert.length * 3), 3)).attributes.ball, lid = g.attributes.lid || g.setAttribute('lid', new THREE.BufferAttribute(new Float32Array(src.vert.length * 2), 2)).attributes.lid, R = src.R ||= this.eyeSize(out);
        src.vert.forEach((v, i) => { const c = this.eyes[out[v * 3] > 0 ? 0 : 1]; ball.setXYZ(i, (out[v * 3] - c[0]) / R, (out[v * 3 + 1] - c[1]) / R, (out[v * 3 + 2] - c[2]) / R); }); ball.needsUpdate = true;
        const q = new Q().setFromEuler(new THREE.Euler(-this.gaze[1], this.gaze[0], 0)), v = new V3();
        for (let i = 0; i < out.length; i += 3) { const c = this.eyes[out[i] > 0 ? 0 : 1]; v.set(out[i] - c[0], out[i + 1] - c[1], out[i + 2] - c[2]).applyQuaternion(q); out[i] = v.x + c[0]; out[i + 1] = v.y + c[1]; out[i + 2] = v.z + c[2]; }
        src.vert.forEach((v, i) => { const c = this.eyes[out[v * 3] > 0 ? 0 : 1]; lid.setXY(i, (out[v * 3] - c[0]) / R, (out[v * 3 + 1] - c[1]) / R); }); lid.needsUpdate = true;
      }
      if (k === 'tongue' && this.cam) { // 혀는 턱을 따라 내려가지 않아 벌린 입을 판처럼 막는다. 벌린 만큼 낮추고 목구멍 쪽을 어둡게 한다
        const g = m.geometry, w = clamp((lit - 0.1) / 0.5), c = g.attributes.color || g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(src.vert.length * 3), 3)).attributes.color; let low = 1e9, top = -1e9, front = -1e9; for (let i = 0; i < out.length; i += 3) { low = Math.min(low, out[i + 1]); top = Math.max(top, out[i + 1]); front = Math.max(front, out[i + 2]); }
        src.vert.forEach((v, i) => c.setXYZ(i, ...[1, 1, 1].fill((0.06 + 0.94 * smooth(front - 0.5, front - 0.02, out[v * 3 + 2])) * (0.35 + 0.65 * smooth(low + 0.1, top, out[v * 3 + 1]))))); c.needsUpdate = true; for (let i = 1; i < out.length; i += 3) out[i] = low + (out[i] - low) * (1 - 0.62 * w); if (!m.material.vertexColors) Object.assign(m.material, { vertexColors: true, needsUpdate: true });
      }
      if (k === 'teeth' && this.cam) { // 입 안쪽으로 갈수록, 그리고 아랫니일수록 빛이 덜 든다
        const c = m.geometry.attributes.color || m.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(src.vert.length * 3), 3)).attributes.color; let front = -1e9; for (let i = 2; i < out.length; i += 3) front = Math.max(front, out[i]);
        src.vert.forEach((v, i) => { const x = (src.ref[v * 3] < 15060 ? 0.42 : 1) * (0.05 + 0.95 * smooth(front - 0.3, front - 0.06, out[v * 3 + 2])); c.setXYZ(i, x, x, x); }); c.needsUpdate = true; if (!m.material.vertexColors) { Object.assign(m.material, { vertexColors: true, roughness: 0.6, needsUpdate: true }); m.material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', STRAY + 'float deep = vColor.g, gum = smoothstep( 1.3, 1.9, outgoingLight.r / max( outgoingLight.g, 0.001 ) ); outgoingLight = mix( outgoingLight, vec3( 0.12, 0.05, 0.054 ) * deep, gum ); outgoingLight = mix( vec3( 0.0085, 0.005, 0.005 ), outgoingLight * vec3( 1.02, 0.96, 0.92 ), smoothstep( 0.1, 0.95, deep ) );\n#include <opaque_fragment>'); }; }
      }
      if (k === 'outfit') this.iron(src, out); this.fill(m, out);
    }
  }
  /** 목둘레 깃을 다린다. 몸의 점 몇 개에 매달려 있어서 그대로 두면 끝이 톱니처럼 보인다 */
  iron(src, out) {
    if (this.actor.collar) { // 셔츠 깃을 세워 목에 붙인다
      const [cx, , cz] = [0, 1, 2].map((k) => middle(this.P, BODY.meta.bones[21].head)[k]), [rise, close, wide] = this.actor.collar; let top = -1e9; const far = (i) => 1 - smooth(wide, wide + 0.35, Math.abs(out[i * 3] - cx)); for (let i = 0; i < src.count; i++) if (far(i) > 0.9) top = Math.max(top, out[i * 3 + 1]);
      for (let i = 0; i < src.count; i++) { const w = far(i) * smooth(top - 0.65, top - 0.05, out[i * 3 + 1]); if (!w) continue; out[i * 3 + 1] += rise * w; out[i * 3] += (cx - out[i * 3]) * close * w; out[i * 3 + 2] += (cz - out[i * 3 + 2]) * close * w; }
    }
    const T = src.coarse || src.tri, neck = this.P[12053 * 3 + 1] - 2.2, sum = new Float32Array(out.length), n = new Float32Array(src.count);
    for (let k = 0; k < 10; k++) {
      sum.fill(0); n.fill(0); for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const a = src.vert[T[t + e]], b = src.vert[T[t + (e + 1) % 3]]; for (const [p, q] of [[a, b], [b, a]]) { n[p]++; for (let c = 0; c < 3; c++) sum[p * 3 + c] += out[q * 3 + c]; } }
      const s = k % 2 ? -0.34 : 0.33; for (let i = 0; i < src.count; i++) { const w = n[i] ? smooth(neck, neck + 0.5, out[i * 3 + 1]) * s : 0; if (w) for (let c = 0; c < 3; c++) out[i * 3 + c] += (sum[i * 3 + c] / n[i] - out[i * 3 + c]) * w; }
    }
    // 앞섶과 깃의 가장자리는 물결치지 않게 선을 따라 한 번 더 편다. 깃 끝처럼 뾰족한 곳은 둔다
    const edge = src.edge ||= (() => { const seen = new Map(), near = new Map(); for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const a = src.vert[T[t + e]], b = src.vert[T[t + (e + 1) % 3]], k = a < b ? a * 1e6 + b : b * 1e6 + a; seen.set(k, (seen.get(k) || 0) + 1); } for (const [k, c] of seen) if (c === 1) { const a = Math.floor(k / 1e6), b = k % 1e6; near.set(a, [...(near.get(a) || []), b]); near.set(b, [...(near.get(b) || []), a]); } return [...near].filter(([, v]) => v.length === 2); })();
    const pt = (i) => [out[i * 3], out[i * 3 + 1], out[i * 3 + 2]], sharp = edge.map(([i, [a, b]]) => { const p = pt(i), u = pt(a).map((v, k) => v - p[k]), v = pt(b).map((x, k) => x - p[k]), c = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v) || 1); return smooth(0.1, -0.3, c) * smooth(neck - 1.6, neck - 1.2, p[1]); });
    for (let k = 0; k < 40; k++) { const s = k % 2 ? -0.52 : 0.5, to = edge.map(([i, [a, b]], j) => [0, 1, 2].map((c) => out[i * 3 + c] + ((out[a * 3 + c] + out[b * 3 + c]) / 2 - out[i * 3 + c]) * s * sharp[j])); edge.forEach(([i], j) => { for (let c = 0; c < 3; c++) out[i * 3 + c] = to[j][c]; }); }
    if (this.cam && this.actor.drape) drape(this.cam, out, this.actor.drape);
    if (this.cam && this.actor.drape) { // 화면 왼쪽 깃은 기준 그림에 거의 없어 옷본의 성긴 면이 그대로 드러난다. 윤곽이 물결치지 않게 면과 가장자리를 따로 편다
      for (let i = 0; i < src.count; i++) out[i * 3 + 1] += 0.15 * Math.exp(-(((out[i * 3] - 0.15) / 0.27) ** 2)) * smooth(7.1, 7.6, out[i * 3 + 1]) * smooth(0.15, -0.1, out[i * 3 + 2]); // 뒷목 가운데에서 깃이 꺾여 내려앉아 목살이 드러난다
      const rim = src.rim ||= new Map(edge.map(([i, l]) => [i, l])), at = (i) => smooth(-0.12, -0.35, out[i * 3]) * smooth(6.25, 6.6, out[i * 3 + 1]) * (1 - smooth(0.85, 1.15, -out[i * 3])), w = Float32Array.from({ length: src.count }, (_, i) => at(i)), keep = new Map(edge.map(([i], j) => [i, sharp[j]]));
      for (let k = 0; k < 60; k++) {
        sum.fill(0); n.fill(0); for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const a = src.vert[T[t + e]], b = src.vert[T[t + (e + 1) % 3]]; for (const [p, q] of [[a, b], [b, a]]) { if (rim.has(p) && !rim.get(p).includes(q)) continue; n[p]++; for (let c = 0; c < 3; c++) sum[p * 3 + c] += out[q * 3 + c]; } }
        const s = k % 2 ? -0.525 : 0.5; for (let i = 0; i < src.count; i++) { const f = n[i] ? w[i] * s * (keep.get(i) ?? 1) : 0; if (f) for (let c = 0; c < 3; c++) out[i * 3 + c] += (sum[i * 3 + c] / n[i] - out[i * 3 + c]) * f; }
      }
    }
  }
  eyeSize(out) { let m = 0; for (let i = 0; i < out.length; i += 3) { const c = this.eyes[out[i] > 0 ? 0 : 1]; m = Math.max(m, Math.hypot(out[i] - c[0], out[i + 1] - c[1])); } return m; }
  stand(t = 0) {
    if (!this.rest) return; const p = POSES[this.pose], at = (n) => this.rest[this.bones.indexOf(this.bone[n])], breath = Math.sin(t * 1.5);
    for (const b of this.bones) b.quaternion.identity();
    for (const [s, d] of [['l', 1], ['r', -1]]) {
      const way = { ...p, ...(s === 'r' ? p.right : null) };
      for (const [a, b] of [['upperarm', 'lowerarm'], ['thigh', 'calf']]) {
        const c = b === 'lowerarm' ? 'hand' : 'foot', from = at(`${b}_${s}`).clone().sub(at(`${a}_${s}`)).normalize(), next = at(`${c}_${s}`).clone().sub(at(`${b}_${s}`)).normalize();
        const w = way[a], x = way[b], q1 = new Q().setFromUnitVectors(from, new V3(w[0] * d, w[1], w[2]).normalize()), q2 = new Q().setFromUnitVectors(next.applyQuaternion(q1), new V3(x[0] * d, x[1], x[2]).normalize()).multiply(q1);
        const over = c === 'hand' && way.palm ? (f) => new Q().setFromAxisAngle(new V3(x[0] * d, x[1], x[2]).normalize(), way.palm * d * f) : null; // 무릎에 얹은 손은 손바닥이 아래를 봐야 손가락이 허벅지에 파묻히지 않는다. 팔뚝과 손목이 나눠 돈다
        if (over) { const w2 = over(0.45).multiply(q2); this.bone[`hand_${s}`].quaternion.copy(w2.clone().invert().multiply(over(1)).multiply(q2)); q2.copy(w2); }
        this.bone[`${a}_${s}`].quaternion.copy(q1); this.bone[`${b}_${s}`].quaternion.copy(q1.clone().invert().multiply(q2));
        if (c === 'foot') this.bone[`foot_${s}`].quaternion.copy(q2.clone().invert());
      }
      for (const [k, f] of [['index', 0.18], ['middle', 0.24], ['ring', 0.3], ['pinky', 0.34]]) for (const j of ['01', '02', '03']) { const o = this.bone[`${k}_${j}_${s}`]; if (o) o.quaternion.setFromAxisAngle(new V3(0.35, 0, -d).normalize(), f); }
    }
    this.bone.spine_03.rotation.x = breath * 0.008; this.bone.spine_01.rotation.z = p.hips || 0; this.bone.neck_01.rotation.set(-breath * 0.004 - (this.headY || 0) * 0.45, (this.headX || 0) * 0.45, -(p.hips || 0) * 0.6); this.bone.head.rotation.set(-(this.headY || 0) * 0.55, (this.headX || 0) * 0.55, Math.sin(t * 0.41) * 0.012);
    // 자세가 바뀌면 발바닥이 바닥에 닿게 몸 전체를 옮긴다
    this.root.position.y = 0; this.root.updateMatrixWorld(true); const low = Math.min(...['l', 'r'].map((s) => { const f = this.bone[`foot_${s}`], w = f.getWorldPosition(new V3()); return w.y - (at(`foot_${s}`).y - this.floor); })); this.root.position.y = -low; this.root.updateMatrixWorld(true);
  }
  /** 그림을 짚은 자리에 가장 가까운 몸의 점 */
  vertexAt(hit) { return BODY.vert[hit.face.a]; }
  dispose() { for (const w of Object.values(this.worn)) w.m?.geometry.dispose(); this.body.geometry.dispose(); this.skin.dispose(); }
}
