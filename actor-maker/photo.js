// 기준 그림을 찍은 자리에서 얼굴과 머리카락에 그림을 비춘다. 손으로 칠해서는 그림의 음영과 머릿결을 따라가지 못해서 둔다
import * as THREE from 'three';
export const SIZE = [1040, 1250], PAD = [160, 260]; // 그림 좌표의 크기와, 잘린 머리카락을 이어 붙인 여백
const col = (m, k) => [m[0][k], m[1][k], m[2][k]];
/** 그림을 찍은 카메라. q는 얼굴이 돌아간 각도 셋, 그림 속 가운데 자리 둘, 배율 */
export function camera({ q, O, D }) {
  const l = Math.hypot(q[0], q[1], q[2]) || 1e-9, k = [q[0] / l, q[1] / l, q[2] / l], s = Math.sin(l), c = Math.cos(l), t = 1 - c;
  const R = [[c + k[0] * k[0] * t, k[0] * k[1] * t - k[2] * s, k[0] * k[2] * t + k[1] * s], [k[1] * k[0] * t + k[2] * s, c + k[1] * k[1] * t, k[1] * k[2] * t - k[0] * s], [k[2] * k[0] * t - k[1] * s, k[2] * k[1] * t + k[0] * s, c + k[2] * k[2] * t]];
  const F = q[5] * D, eye = [0, 1, 2].map((i) => O[i] + col(R, i)[2] * D);
  return { R, O, D, F, u0: q[3], v0: q[4], eye,
    see: (p) => { const d = [0, 1, 2].map((i) => p[i] - O[i]), v = R.map((r) => r[0] * d[0] + r[1] * d[1] + r[2] * d[2]), w = D - v[2]; return [q[3] + F * v[0] / w, q[4] - F * v[1] / w, w]; },
    ray: (u, v) => { const a = [(u - q[3]) / F, -(v - q[4]) / F, -1], d = [0, 1, 2].map((i) => R[0][i] * a[0] + R[1][i] * a[1] + R[2][i] * a[2]), n = Math.hypot(...d); return d.map((x) => x / n); } };
}
export const uniforms = () => ({ photo: { value: null }, neckPhoto: { value: null }, hairPhoto: { value: null }, photoOn: { value: 0 }, refR: { value: new THREE.Matrix3() }, refO: { value: new THREE.Vector3() }, refK: { value: new THREE.Vector4() }, relight: { value: 0.1 }, plain: { value: new THREE.Color('#a99a99') } });
export function aim(u, cam, map, neck, hair) { u.hairPhoto.value = hair || map; u.photo.value = map; u.neckPhoto.value = neck || map; u.photoOn.value = map ? 1 : 0; if (!cam) return; u.refR.value.set(...cam.R[0], ...cam.R[1], ...cam.R[2]); u.refO.value.set(...cam.O); u.refK.value.set(cam.u0, cam.v0, cam.F, cam.D); }
export const GLSL = `uniform sampler2D photo, neckPhoto, hairPhoto; uniform float photoOn, relight; uniform mat3 refR; uniform vec3 refO, plain; uniform vec4 refK; centroid varying vec3 vRest, vRestN;
  vec4 lookUp( vec3 p, vec3 n, float neck ) { vec3 q = refR * ( p - refO ); float w = refK.w - q.z; vec2 at = vec2( refK.x + refK.z * q.x / w, refK.y - refK.z * q.y / w ) / vec2( ${SIZE[0]}.0, ${SIZE[1]}.0 );
    at.y = 1.0 - at.y; return vec4( mix( texture2D( photo, at ).rgb, texture2D( neckPhoto, at ).rgb, neck ), dot( refR * n, normalize( vec3( 0.0, 0.0, refK.w ) - q ) ) ); }
  vec4 hairOver( vec3 p, float face ) { vec3 q = refR * ( p - refO ); float w = refK.w - q.z; vec2 at = vec2( ( refK.x + refK.z * q.x / w + ${PAD[0]}.0 ) / ${SIZE[0] + 2 * PAD[0]}.0, 1.0 - ( refK.y - refK.z * q.y / w + ${PAD[1]}.0 ) / ${SIZE[1] + PAD[1]}.0 ); vec4 c = texture2D( hairPhoto, at ); vec2 e = vec2( at.x * ${SIZE[0] + 2 * PAD[0]}.0 - ${PAD[0]}.0, ( 1.0 - at.y ) * ${SIZE[1] + PAD[1]}.0 - ${PAD[1]}.0 ); if ( e.y < 582.0 ) c.a *= 1.0 - smoothstep( 160.0, 176.0, e.x ) * ( 1.0 - smoothstep( 204.0, 214.0, e.x ) ) * smoothstep( 484.0, 520.0, e.y + sin( e.x * 0.5 ) * 4.0 ) * ( 1.0 - smoothstep( 0.8, 0.93, face ) ); c.a *= 1.0 - ( 1.0 - smoothstep( 0.93, 1.03, length( ( e - vec2( 452.0, 440.0 ) ) / vec2( 245.0, 262.0 ) ) ) ) * step( 178.0, e.y ); return c; } // 이마에는 머리카락을 그리지 않는다. 그리면 고개를 돌렸을 때 앞머리와 두 겹으로 보인다. 관자놀이 옆머리는 찍은 자리에서만 쓰는 조각이라 살에는 그리지 않는다`;
// 그림에는 이미 빛이 들어 있다. 장면의 빛은 밝기 차이만큼만 더한다
export const LIT = `if ( photoOn > 0.5 ) { vec3 lit = ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) / max( diffuseColor.rgb, vec3( 0.003 ) ); outgoingLight = diffuseColor.rgb * mix( vec3( 1.0 ), clamp( lit / 1.1, 0.0, 1.8 ), relight * photoOn ); }`;
const mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 그림에서 읽은 칸별 값. 0에서 1 사이다 */
export function pixels(image, k) { const c = document.createElement('canvas'); c.width = image.width; c.height = image.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(image, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; return { w: c.width, h: c.height, at: (u, v) => { const i = Math.round(u), j = Math.round(v); return i < 0 || j < 0 || i >= c.width || j >= c.height ? 0 : d[(j * c.width + i) * 4 + k] / 255; } }; }
/** 그림 속 윤곽만큼 머리카락이 부풀도록, 머리통에서 얼마나 떠야 하는지를 방향마다 구한다 */
export function volume(cam, F, image) {
  const A = pixels(image, 3), C = F.C, W = 48, H = 24, more = new Float32Array(W * H), a = (u, v) => A.at(u + PAD[0], v + PAD[1]), solid = (u, v) => a(u, v) > 0.9 && a(u - 16, v) > 0.9 && a(u + 16, v) > 0.9 && a(u, v - 16) > 0.9 && a(u, v + 16) > 0.9;
  const extra = (p) => { const x = p[0] - C[0], y = p[1] - C[1], z = p[2] - C[2], r = Math.hypot(x, y, z) || 1, f = (Math.atan2(x, z) / Math.PI / 2 + 0.5) * W + W - 0.5, g = Math.min(H - 1.001, Math.max(0, Math.acos(y / r) / Math.PI * H - 0.5)), i = Math.floor(f), j = Math.floor(g), s = f - i, q = g - j, m = (k, l) => more[l * W + k % W]; return mix(mix(m(i, j), m(i + 1, j), s), mix(m(i, j + 1), m(i + 1, j + 1), s), q); };
  const base = (p) => { const v = cam.see(p)[1]; return mix(0.05, 0.2, smooth(500, 120, v)); }, far = Math.hypot(...[0, 1, 2].map((k) => cam.eye[k] - C[k]));
  const lift = (p) => base(p) + extra(p), over = (p) => Math.hypot(p[0] - C[0], p[1] - C[1], p[2] - C[2]) - F.head(...p) - lift(p);
  const hit = (d) => { const at = (t) => [0, 1, 2].map((k) => cam.eye[k] + d[k] * t); let best = 9, bt = far; for (let t = far - 1.9; t < far + 0.5; t += 0.04) { const g = over(at(t)); if (g < 0) { let lo = t - 0.04, hi = t; for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (over(at(m)) < 0) hi = m; else lo = m; } return [hi, 0]; } if (g < best) { best = g; bt = t; } } return [bt, best]; };
  const rim = []; for (let v = -PAD[1]; v < 770; v += 14) for (let u = -PAD[0]; u < SIZE[0] + PAD[0]; u += 14) if (solid(u, v) && !(solid(u - 14, v) && solid(u + 14, v) && solid(u, v - 14) && solid(u, v + 14)) && (u < 160 || u > 860 || v < 60)) rim.push(cam.ray(u, v));
  for (let k = 0; k < 4; k++) for (const d of rim) {
    const [t, miss] = hit(d); if (miss <= 0.004) continue; const p = [0, 1, 2].map((q) => cam.eye[q] + d[q] * t - C[q]), l = Math.hypot(...p);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const e = (j + 0.5) / H * Math.PI, z = ((i + 0.5) / W - 0.5) * 2 * Math.PI, dot = (Math.sin(e) * Math.sin(z) * p[0] + Math.cos(e) * p[1] + Math.sin(e) * Math.cos(z) * p[2]) / l, g = Math.acos(Math.min(1, Math.max(-1, dot))); more[j * W + i] += miss * 0.7 * Math.exp(-((g / 0.5) ** 2)); }
  }
  return { lift, hit, extra, a };
}
/** 정수리에서 앞머리 그림이 뒷머리로 옅어지는 자리. 그림이 잘린 데를 접어 붙인 무늬가 드러나지 않게 한다 */
const crown = (v) => smooth(-95, -8, v);
const STEP = 9;
/** 찍은 자리에서 살까지의 거리. 머리카락이 살 앞인지 뒤인지 가리는 데 쓴다 */
export function fleshDepth(cam, image, body) {
  const step = STEP, w = Math.floor(image.width / step) + 1, h = Math.floor(image.height / step) + 1;
  const near = new Float32Array(w * h).fill(99), spot = new Map(), seen = (v) => { let s = spot.get(v); if (!s) { const p = [body.P[v * 3], body.P[v * 3 + 1], body.P[v * 3 + 2]], [a, b] = cam.see(p); s = [(a + PAD[0]) / step, (b + PAD[1]) / step, Math.hypot(p[0] - cam.eye[0], p[1] - cam.eye[1], p[2] - cam.eye[2])]; spot.set(v, s); } return s; };
  for (let t = 0; t < body.tri.length; t += 3) {
    const v = [0, 1, 2].map((k) => body.vert[body.tri[t + k]]); if (body.P[v[0] * 3 + 1] < 5.4 || v[0] >= 13380) continue; const [a, b, c] = v.map(seen), det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(det) < 1e-6) continue;
    for (let j = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); j <= Math.min(h - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); j++) for (let i = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); i <= Math.min(w - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); i++) {
      const s = ((i - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (j - a[1])) / det, q = ((b[0] - a[0]) * (j - a[1]) - (i - a[0]) * (b[1] - a[1])) / det; if (s < -0.15 || q < -0.15 || s + q > 1.15) continue; const z = a[2] + (b[2] - a[2]) * s + (c[2] - a[2]) * q; if (z < near[j * w + i]) near[j * w + i] = z;
    }
  }
  return { near, at: (u, v) => { const i = Math.round((u + PAD[0]) / step), j = Math.round((v + PAD[1]) / step); return i < 0 || j < 0 || i >= w || j >= h ? 99 : near[j * w + i]; } };
}
/** 앞머리 면은 뒤 끝이 허공에 떠 있어서 뒤에서 보면 머리와의 사이가 벌어져 보인다. 끝에서 머리통까지 안쪽으로 막을 이어 붙인다 */
export function hem(g, V, F, image, back) {
  const w = Math.floor(image.width / STEP) + 1, h = Math.floor(image.height / STEP) + 1, C = F.C, A = (n) => { const i = n % w, j = (n - i) / w; return V.a(i * STEP - PAD[0], j * STEP - PAD[1]); }, src = g.attributes, P = src.position.array, idx = [...g.index.array], solid = new Set(), more = [], from = [], made = new Map();
  for (let k = 0; k < idx.length; k += 6) { const n = idx[k]; if ([n, n + 1, n + w, n + w + 1].every((q) => A(q) > 0.6)) solid.add(n); }
  for (let e = 0; e < 1; e++) { const was = new Set(solid); for (const n of was) if (![n - 1, n + 1, n - w, n + w].every((q) => was.has(q))) solid.delete(n); } // 앞머리 끝보다 한 칸 안쪽에서 시작해야 둘 사이로 배경이 비치지 않는다
  // 네모 칸을 따라가면 끝이 톱니가 되므로 이웃끼리 섞어 다린다. 앞머리 바로 밑에서 시작해야 겹친 자리가 티 나지 않는다
  const line = [], next = new Map(), at = new Map(), out = (q) => { const [x, y, z] = [0, 1, 2].map((k) => P[q * 3 + k] * 10); return z > (y > 8.75 ? 1.3 : 0.75) || z < (x < 0 ? 0.76 : -0.3) || Math.abs(x) < 0.4 || y < (x < 0 ? 9.1 : 8.6); };
  for (const n of solid) for (const [a, b, o] of [[n, n + 1, n - w], [n + w + 1, n + w, n + w], [n + w, n, n - 1], [n + 1, n + w + 1, n + 1]]) if (!solid.has(o) && !out(a) && !out(b)) { line.push([a, b]); for (const [p, q] of [[a, b], [b, a]]) { if (!next.has(p)) next.set(p, []); next.get(p).push(q); at.set(p, [0, 1, 2].map((k) => P[p * 3 + k] * 10)); } }
  for (let k = 0; k < 12; k++) { const was = new Map(at); for (const [p, l] of next) if (l.length > 1) at.set(p, was.get(p).map((x, q) => (x + l.reduce((s, o) => s + was.get(o)[q], 0) / l.length) / 2)); }
  // 앞머리 한가운데 뚫린 작은 구멍 둘레에는 막을 달지 않는다. 겉으로 비어져 나온다
  for (const p of next.keys()) if (!made.has(p)) { const all = [p], seen = new Set(all); for (const x of all) for (const o of next.get(x)) if (!seen.has(o)) { seen.add(o); all.push(o); } for (const x of all) made.set(x, all.length < 10 ? -1 : 0); }
  const big = line.filter(([a]) => made.get(a) === 0); made.clear();
  // 막에는 그림을 붙이지 않는다. 가장자리 그림에는 배경의 밝은 점이 섞여 있다. 가로 좌표 2 이상은 막이라는 표시고, 넘는 만큼이 안으로 들어간 깊이다. 깊이로 결을 나누면 머릿결이 가장자리를 따라 흐른다
  const paint = [], foot = (n) => { if (made.has(n)) return made.get(n); const p = at.get(n), d = p.map((x, q) => x - C[q]), r = Math.hypot(...d), under = 0.02, least = Math.min(r - under - 0.02, F.head(...p) + 0.02), id = w * h + from.length; for (const s of [r - under, least]) { more.push(...d.map((x, q) => (C[q] + x / r * s) * 0.1)); from.push(n); paint.push(2 + r - s, 1 - (PAD[1] + 350) / image.height); } made.set(n, id); return id; };
  for (const [a, b] of big) { const c = foot(a), d = foot(b); idx.push(c, d, c + 1, d, d + 1, c + 1); }
  const grow = (name, size, T) => { const s = src[name], out = new T(s.array.length + from.length * size); out.set(s.array); from.forEach((n, i) => { for (let q = 0; q < size; q++) out[s.array.length + i * size + q] = name === 'position' ? more[i * 3 + q] : name === 'uv' ? paint[i * 2 + q] : s.array[n * size + q]; }); g.setAttribute(name, new THREE.BufferAttribute(out, size, s.normalized)); };
  // 앞머리 옆 끝은 그림 속 윤곽을 맞추느라 뒷머리보다 밖으로 떠 있다. 찍은 자리를 벗어나면 뒷머리 두께로 붙인다. 가장자리에서 멀수록 덜 움직인다
  // 먼 쪽 앞머리 끝은 이마에서 떠 있어서 돌려 보면 네모나게 잘린 처마 같다. 끝으로 갈수록 이마에 붙인다
  const tip = (n) => { const [x, y, z] = [0, 1, 2].map((k) => P[n * 3 + k] * 10); return smooth(-0.15, -0.5, x) * smooth(9.55, 8.95, y) * smooth(0.5, 0.9, z) * (y > 8.7 ? 1 : 0); }, step = new Map([...next.keys()].map((n) => [n, 0])); for (const n of new Set(g.index.array)) if (tip(n) > 0) step.set(n, 0); const lie = new Float32Array((w * h + from.length) * 3), REACH = 20; for (const [n, s] of step) if (s < REACH) for (const o of [n - 1, n + 1, n - w, n + w]) if (o >= 0 && o < w * h && !step.has(o)) step.set(o, s + 1);
  const press = (n) => { const d = [0, 1, 2].map((q) => P[n * 3 + q] * 10 - C[q]), l = Math.hypot(...d), s = push.get(n); return d.map((x) => -x / l * s * 0.1); };
  // 칸마다 따로 재면 윤곽이 울퉁불퉁해져서 이웃끼리 여러 번 고르게 편다
  let push = new Map([...step.keys()].map((n) => { const d = [0, 1, 2].map((q) => P[n * 3 + q] * 10 - C[q]); return [n, Math.max(0, Math.hypot(...d) - mix(back.userData.thick(d) - 0.004, F.head(...d.map((x, q) => x + C[q])) + mix(-0.02, 0.12, smooth(9.05, 9.5, d[1] + C[1])), tip(n)))]; })); for (let k = 0; k < 14; k++) push = new Map([...push].map(([n, s]) => { let a = s * 2, c = 2; for (const o of [n - 1, n + 1, n - w, n + w]) if (push.has(o)) { a += push.get(o); c++; } return [n, a / c]; })); for (const [n, s] of push) push.set(n, s * (1 - smooth(REACH * 0.3, REACH, step.get(n))));
  for (const n of step.keys()) lie.set(press(n), n * 3); from.forEach((n, i) => { if (i % 2 === 0 && step.has(n)) lie.set(press(n), (w * h + i) * 3); }); g.setAttribute('lie', new THREE.BufferAttribute(lie, 3));
  grow('position', 3, Float32Array); grow('uv', 2, Float32Array); grow('skinIndex', 4, Uint8Array); grow('skinWeight', 4, Uint8Array); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** 그림 속 머리카락을 머리통 위에 얹은 겉면. 찍은 자리에서 보면 그림과 같고, 돌려 보면 머리통을 따라 둥글다 */
export function growShell(cam, V, image, bone, body) {
  // 귀 뒤로 내려온 머리카락은 목 뒤에 있다
  const nape = (u, v) => v > 775 || (u > 895 && v > 690) || (u > 835 && v > 755);
  const step = STEP, w = Math.floor(image.width / step) + 1, h = Math.floor(image.height / step) + 1, T = new Float32Array(w * h), on = new Uint8Array(w * h), rays = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const n = j * w + i, u = i * step - PAD[0], v = j * step - PAD[1], d = rays[n] = cam.ray(u, v); let a = 0; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) a = Math.max(a, V.a(u + x * step, v + y * step)); on[n] = a > 0.02 ? 1 : 0;
    T[n] = nape(u, v) ? (-0.12 - cam.eye[2]) / d[2] : V.hit(d)[0];
  }
  for (let k = 0; k < 14; k++) { const s = T.slice(); for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const n = j * w + i; let a = 0, c = 0; for (const q of [n, n - 1, n + 1, n - w, n + w]) if (Math.abs(s[q] - s[n]) < 0.35) { a += s[q]; c++; } T[n] = a / c; } }
  const near = body.near; // 그림에 머리카락이 보이는 자리에서는 머리카락이 늘 살보다 앞에 있다
  // 살과 맞닿은 데서는 붙어 있고 멀어질수록 떠오른다. 돌려 봤을 때 머리카락과 이마가 따로 놀지 않게 하려고 잰다
  const gap = new Float32Array(w * h).fill(99); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (near[j * w + i] < 90 && V.a(i * step - PAD[0], j * step - PAD[1]) < 0.5) gap[j * w + i] = 0;
  for (const dir of [1, -1]) for (let c = 0; c < w * h; c++) { const n = dir > 0 ? c : w * h - 1 - c, i = n % w; for (const [q, l, ok] of [[n - dir, 1, dir > 0 ? i > 0 : i < w - 1], [n - dir * w, 1, true], [n - dir * (w + 1), 1.4, dir > 0 ? i > 0 : i < w - 1], [n - dir * (w - 1), 1.4, dir > 0 ? i < w - 1 : i > 0]]) if (ok && q >= 0 && q < w * h) gap[n] = Math.min(gap[n], gap[q] + l); }
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const n = j * w + i; if (!on[n] || nape(i * step - PAD[0], j * step - PAD[1])) continue; let z = 99; for (const q of [n, n - 1, n + 1, n - w, n + w]) z = Math.min(z, near[q]); if (z < 90) T[n] = Math.min(mix(z - 0.03, T[n], smooth(1, 13, gap[n])), z - 0.03); }
  for (let k = 0; k < 3; k++) { const s = T.slice(); for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const n = j * w + i; if (!on[n]) continue; let a = 0, c = 0; for (const q of [n, n - 1, n + 1, n - w, n + w]) if (on[q] && Math.abs(s[q] - s[n]) < 0.35) { a += s[q]; c++; } T[n] = Math.min(s[n], a / c); } }
  const pos = new Float32Array(w * h * 3), uv = new Float32Array(w * h * 2), si = new Uint8Array(w * h * 4), sw = new Uint8Array(w * h * 4), idx = [];
  for (let n = 0; n < w * h; n++) { const i = n % w, j = (n - i) / w; for (let k = 0; k < 3; k++) pos[n * 3 + k] = (cam.eye[k] + rays[n][k] * T[n]) * 0.1; uv[n * 2] = i * step / image.width; uv[n * 2 + 1] = 1 - j * step / image.height; si[n * 4] = bone; sw[n * 4] = 255; }
  for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i, q = [a, a + 1, a + w, a + w + 1]; if (!q.some((x) => on[x])) continue; const t = q.map((x) => T[x]), low = q.map((x) => nape(x % w * step - PAD[0], Math.floor(x / w) * step - PAD[1])); if (low.some((x) => x !== low[0])) continue; if (Math.max(...t) - Math.min(...t) > 1.1) continue; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** 그림에 안 보이는 쪽 옆머리. 보이는 쪽 옆머리를 뒤집어 붙여 양쪽 구레나룻이 같아진다 */
export function flipSide(cam, V, F, front, depth) {
  const g = new THREE.BufferGeometry(), src = front.attributes.position, pos = src.array.slice(), C = F.C, keep = new Uint8Array(src.count), inside = new Uint8Array(src.count), idx = [];
  for (let k = 0; k < src.count; k++) {
    let p = [-pos[k * 3] * 10, pos[k * 3 + 1] * 10, pos[k * 3 + 2] * 10]; const tu = front.attributes.uv.array[k * 2] * (SIZE[0] + 2 * PAD[0]) - PAD[0], tv = (1 - front.attributes.uv.array[k * 2 + 1]) * (SIZE[1] + PAD[1]) - PAD[1]; if (p[0] > -0.45 || p[2] < -0.6 || (tu > 835 && tv > 735)) { pos[k * 3] *= -1; continue; }
    const d = p.map((x, q) => x - C[q]), r = Math.hypot(...d), least = F.head(...p) + 0.07; if (r < least) p = d.map((x, q) => C[q] + x / r * least);
    { const w = Math.hypot(...p.map((x, q) => x - C[q])), most = least + 0.02 + Math.max(0, p[2] - 0.35) * 0.9; if (w > most) p = p.map((x, q) => C[q] + (x - C[q]) / w * most); } // 뒤로 갈수록 뒷머리 밑으로 넣는다. 뒤에서 보면 혹처럼 튀어나왔다
    // 앞머리가 덮은 데는 그 밑으로, 그림 속 머리 윤곽 밖은 안쪽으로 넣는다
    { const [u, v] = cam.see(p), e = [0, 1, 2].map((q) => cam.eye[q] - p[q]), f = d.reduce((s, x, q) => s + x * e[q], 0) / Math.hypot(...d) / Math.hypot(...e); if (f > 0.05 && V.a(u, v) > 0.6) { const w = Math.max(least, Math.hypot(...p.map((x, q) => x - C[q])) - 0.12); p = d.map((x, q) => C[q] + x / r * w); } }
    for (let t = 0; t < 16; t++) { const [u, v] = cam.see(p); if (!(u > 0 && v > -70 && v < 545 && V.a(u, v) < 0.6 && depth.at(u, v) > 90)) break; for (const q of [0, 1, 2]) p[q] = C[q] + (p[q] - C[q]) * 0.985; }
    const [u, v] = cam.see(p), far = Math.hypot(...[0, 1, 2].map((q) => cam.eye[q] - p[q])), flesh = depth.at(u, v), face = [0, 1, 2].reduce((s, q) => s + d[q] / r * (cam.eye[q] - p[q]), 0) / far;
    // 찍은 자리에서 보이는 데는 그림에 머리카락이 있을 때만 남긴다
    const shown = far < flesh + 0.03, strip = v > 480 && v < 780 && u < 200 && u > 122 && p[0] > -1.06 && !(p[2] > 1.1 && v > 490);
    inside[k] = 1; keep[k] = tv < 130 ? 0 : strip ? 1 : shown ? (V.a(u, v) > 0.6 && face < 0.3 ? 1 : 0) : 1; pos.set(p.map((x) => x * 0.1), k * 3);
  }
  // 남길 곳과 버릴 곳의 경계가 톱니가 되지 않게 이웃끼리 섞어 서서히 옅어지게 한다
  const t = front.index.array; let fade = Float32Array.from(keep); for (let n = 0; n < 5; n++) { const sum = new Float32Array(fade.length), m = new Uint16Array(fade.length); for (let k = 0; k < t.length; k += 3) for (let e = 0; e < 3; e++) { const a = t[k + e], b = t[k + (e + 1) % 3]; sum[a] += fade[b]; sum[b] += fade[a]; m[a]++; m[b]++; } fade = fade.map((x, i) => (m[i] ? (x + sum[i] / m[i]) / 2 : x)); }
  // 점마다 따로 당겨 넣어 울퉁불퉁해진 면을 다린다
  for (let n = 0; n < 8; n++) { const sum = new Float32Array(pos.length), m = new Uint16Array(fade.length); for (let k = 0; k < t.length; k += 3) for (let e = 0; e < 3; e++) { const a = t[k + e], b = t[k + (e + 1) % 3]; if (!inside[a] || !inside[b]) continue; m[a]++; m[b]++; for (let q = 0; q < 3; q++) { sum[a * 3 + q] += pos[b * 3 + q]; sum[b * 3 + q] += pos[a * 3 + q]; } } for (let i = 0; i < m.length; i++) if (m[i]) for (let q = 0; q < 3; q++) pos[i * 3 + q] += (sum[i * 3 + q] / m[i] - pos[i * 3 + q]) * 0.6; }
  for (let k = 0; k < t.length; k += 3) if (inside[t[k]] && inside[t[k + 1]] && inside[t[k + 2]] && fade[t[k]] + fade[t[k + 1]] + fade[t[k + 2]] > 0.6) idx.push(t[k], t[k + 2], t[k + 1]); g.setAttribute('fade', new THREE.BufferAttribute(fade, 1));
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); for (const n of ['uv', 'skinIndex', 'skinWeight']) g.setAttribute(n, front.attributes[n]); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** 그림에 안 보이는 옆과 뒤의 머리카락. 앞머리와 같은 그림에서 머릿결을 가져와 앞과 색이 이어진다 */
export function growBack(cam, V, F, image, bone, depth, ear) {
  const W = 144, H = 72, C = F.C, n = (W + 1) * (H + 1), pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), edge = new Float32Array(n), thick = new Float32Array(n), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), idx = [], wave = (x) => Math.abs(((x % 2) + 2) % 2 - 1);
  // 옆에서 본 머리카락 아랫선. 구레나룻, 귀 위, 목덜미 순서로 앞에서 뒤로 간다
  const top = ear[0], lobe = ear[1], K = [[-0.1, lobe - 0.6], [0.08, lobe - 0.4], [0.26, lobe + 0.02], [0.36, top - 0.25], [0.46, top - 0.08], [0.6, top - 0.02], [0.86, top + 0.12], [1.0, top + 0.7]];
  const low = (z) => { if (z <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (z <= K[i][0]) return mix(K[i - 1][1], K[i][1], smooth(K[i - 1][0], K[i][0], z)); return top + 0.8; };
  const place = (i, j) => { const a = (i / W - 0.5) * 2 * Math.PI, e = j / H * Math.PI * 0.86, d = [Math.sin(e) * Math.sin(a), Math.cos(e), Math.sin(e) * Math.cos(a)], p0 = [0, 1, 2].map((q) => C[q] + d[q]), r = F.head(...p0), base = p0.map((_, q) => C[q] + d[q] * r), l = V.lift(base) - 0.03, p = base.map((x, q) => x + d[q] * l), tight = mix(0.97, 1, smooth(lobe - 0.5, lobe + 0.3, p[1])), foot = low(p[2]);
    // 목덜미 쪽은 머리통을 따라 말려 들지 않고 곧게 떨어진다
    p[0] *= tight; p[2] = -0.05 + (p[2] + 0.05) * tight; return { p, d, foot }; };
  // 찍은 자리에서 그림 속 머리 윤곽 밖으로 나가면 안쪽으로 당긴다. 점마다 따로 당기면 결이 계단처럼 꺾이므로, 이웃끼리 섞는다
  let pull = new Float32Array(n), ring = (f) => { const s = pull, o = new Float32Array(n); for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) { const l = []; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) l.push(s[Math.min(H, Math.max(0, j + y)) * (W + 1) + (((i + x) % W) + W) % W]); o[j * (W + 1) + i] = f(l); } pull = o; };
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) { const { p } = place(i, j); let t = 0; for (; t < 14; t++) { const [u, v] = cam.see(p); if (!(u > 0 && u < SIZE[0] && v > -70 && v < 545 && V.a(u, v) < 0.6 && depth.at(u, v) > 90)) break; for (const q of [0, 1, 2]) p[q] = C[q] + (p[q] - C[q]) * 0.985; } pull[j * (W + 1) + i] = t; }
  for (let t = 0; t < 2; t++) ring((l) => l.reduce((s, x) => s + x, 0) / l.length);
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
    const k = j * (W + 1) + i, { p, d, foot } = place(i, j), shrink = 0.985 ** pull[k]; for (const q of [0, 1, 2]) p[q] = C[q] + (p[q] - C[q]) * shrink;
    const [u, v] = cam.see(p), face = [0, 1, 2].reduce((s, q) => s + d[q] * (cam.eye[q] - p[q]), 0) / Math.hypot(...[0, 1, 2].map((q) => cam.eye[q] - p[q]));
    const hairy = V.a(u, v) > 0.5, deep = crown(v) > 0.99 && [[45, 0], [-45, 0], [0, 45], [0, -45]].every(([x, y]) => V.a(u + x, v + y) > 0.5 && crown(v + y) > 0.7), flesh = depth.at(u, v), far = Math.hypot(...[0, 1, 2].map((q) => cam.eye[q] - p[q])); let rim = p[1] - foot;
    if (hairy) { if (deep && face > 0.1) rim = -0.2; else if (face > 0.5) rim = -0.2; else if (face > -0.1 && far < flesh + 0.1 && v < 740 && p[1] > top + 0.05) rim = Math.max(rim, 0.2); } else if (u > 0 && u < SIZE[0] && v > 0 && far < flesh + 0.02 && !(face < 0.6 && v < 470 && flesh > 90) && !(v > 540 && v < 750 && u < 230 && u > 146 + (v - 556) * 0.18 && face < 0.12)) rim = Math.min(rim, -0.2);
    pos.set(p.map((x) => x * 0.1), k * 3); thick[k] = Math.hypot(...p.map((x, q) => x - C[q])); edge[k] = rim; si[k * 4] = bone; sw[k * 4] = 255;
    uv[k * 2] = (PAD[0] + mix(690, 850, wave(i / 9))) / image.width; uv[k * 2 + 1] = 1 - (PAD[1] + mix(60, 440, j / H)) / image.height;
  }
  for (let t = 0; t < 2; t++) { const s = edge.slice(); for (let j = 1; j < H; j++) for (let i = 0; i <= W; i++) { const k = j * (W + 1), l = k + (i ? i - 1 : W - 1), r = k + (i < W ? i + 1 : 1); edge[k + i] = (s[k + i] * 2 + s[l] + s[r] + s[k + i - W - 1] + s[k + i + W + 1]) / 6; } }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = j * (W + 1) + i, q = [a, a + 1, a + W + 1, a + W + 2]; if (q.every((x) => edge[x] < -0.12)) continue; idx.push(a, a + W + 1, a + 1, a + 1, a + W + 1, a + W + 2); }
  const g = new THREE.BufferGeometry(); g.userData.thick = (d) => { const l = Math.hypot(...d), x = (Math.atan2(d[0], d[2]) / Math.PI / 2 + 0.5) * W, y = Math.min(H - 1e-3, Math.acos(d[1] / l) / Math.PI / 0.86 * H), i = Math.floor(x) % W, j = Math.floor(y), a = x - Math.floor(x), b = y - j, k = j * (W + 1) + i; return mix(mix(thick[k], thick[k + 1], a), mix(thick[k + W + 1], thick[k + W + 2], a), b); };
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('edge', new THREE.BufferAttribute(edge, 1)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// 정수리에서 머릿결이 똑같은 간격으로 뻗으면 우산살처럼 보인다. whorl은 간격을 흩고 가마처럼 살짝 튼다. 앞머리, 뒷머리, 살에 그린 머리가 같은 식을 써야 이음매가 맞는다
export const GRAIN = 'float whorl( float a, float h ) { return 0.45 * sin( 2.0 * a + 0.6 ) + 0.25 * sin( 3.0 * a + 2.1 ) + 0.1 * sin( 5.0 * a + 4.0 ) + 0.9 * exp( - h * h / 0.04 ); } float hash( float x ) { return fract( sin( x * 127.1 ) * 43758.5 ); } float grain( float x ) { float i = floor( x ), f = fract( x ); return mix( hash( i ), hash( i + 1.0 ), f * f * ( 3.0 - 2.0 * f ) ); }'
  // 오른쪽 관자놀이에는 앞머리, 뒤집은 옆머리, 뒷머리, 막이 겹친다. 겹마다 결이 다르면 경계가 턱처럼 보이므로 여기서는 모두 같은 색과 결을 쓴다
  + ' vec3 temple( vec3 c, vec3 p, float seen ) { float k = ( 1.0 - smoothstep( 0.12, 0.34, abs( p.y - 9.0 ) ) ) * smoothstep( 0.4, 0.62, p.z ) * ( 1.0 - smoothstep( 1.12, 1.35, p.z ) ) * smoothstep( -0.4, -0.55, p.x ) * ( 1.0 - smoothstep( 0.5, 0.85, seen ) ); return mix( c, vec3( 0.0125, 0.0125, 0.0155 ) * ( 0.5 + 0.5 * grain( p.z * 19.0 + p.y * 1.5 ) + 0.35 * grain( p.z * 71.0 + p.y * 4.0 ) + 0.2 * grain( p.z * 160.0 ) ), k * 0.92 ); }'
  // 반대편으로 돌아간 관자놀이에서는 겹마다 끝나는 자리가 달라 윤곽에 거스러미가 생긴다. 모두 같은 선에서 끝낸다. 위에서 보면 뒷머리가 앞머리 밖으로 비어져 나오므로 앞머리만 남긴다
  + ' float spare( vec3 p, vec3 eye, float seen, float rear ) { float far = smoothstep( -0.4, -0.55, p.x ) * smoothstep( 0.45, 0.6, p.z ) * ( 1.0 - smoothstep( 0.8, 0.95, seen ) ), low = smoothstep( 9.13, 9.05, p.y - 0.2 * step( 0.25, rear ) + ( grain( p.z * 40.0 ) - 0.5 ) * 0.08 ) * smoothstep( 0.2, 0.4, eye.x ) * smoothstep( -0.25, -0.05, eye.y ) * ( 1.0 - step( 0.25, rear ) * smoothstep( 0.5, 0.7, eye.y ) ); return 1.0 - far * max( low, step( 0.25, rear ) * smoothstep( 0.92, 1.02, p.z ) * smoothstep( 0.35, 0.55, eye.y ) * smoothstep( 0.0, 0.15, eye.x ) * smoothstep( 9.42, 9.3, p.y ) ); }';
export function shellMaterial(map, soft, back, side, facing = { value: 1 }, mid = [0, 0, 0]) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.9, side: THREE.DoubleSide, toneMapped: false, ...(soft ? { transparent: true, depthWrite: false, alphaTest: 0.004 } : { alphaTest: 0.97 }) });
  m.onBeforeCompile = (s) => { s.uniforms.relight = { value: 0.3 }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float relight; const float photoOn = 1.0;').replace('#include <opaque_fragment>', LIT + '\n#include <opaque_fragment>'); };
  if (!back) { const old = m.onBeforeCompile; m.onBeforeCompile = (s) => { old(s); s.uniforms.facing = facing; s.fragmentShader = `#define SIDE ${side ? 1 : 0}\nuniform float facing; varying vec3 vAt; ${GRAIN}\n` + s.fragmentShader; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; attribute vec3 lie; uniform float facing;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position * 10.0; transformed += lie * ( 1.0 - smoothstep( 0.8, 0.96, facing ) );'); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    if ( vMapUv.x > 1.5 && ( ! gl_FrontFacing || abs( dot( normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) ), normalize( vViewPosition ) ) ) < 0.36 || vAt.x > -0.75 && ( normalize( vViewPosition ) * mat3( viewMatrix ) ).y > 0.92 ) ) discard; // 막은 뒤에서 들여다볼 때만 필요하다. 옆이나 위에서는 가는 선으로 비어져 나온다
    if ( vMapUv.x > 1.5 ) diffuseColor = vec4( texture2D( map, vec2( ( ${PAD[0]}.0 + mix( 690.0, 850.0, abs( mod( ( vMapUv.x - 2.0 ) * 4.0 + 0.3, 2.0 ) - 1.0 ) ) ) / ${SIZE[0]+2*PAD[0]}.0, 1.0 - ( ${PAD[1]}.0 + mix( 440.0, 60.0, clamp( ( vAt.y - 8.2 ) / 2.4, 0.0, 1.0 ) ) ) / ${SIZE[1]+PAD[1]}.0 ) ).rgb * ( 0.8 + 0.4 * grain( vMapUv.x * 70.0 ) ), 1.0 );
    { float v = ( 1.0 - vMapUv.y ) * ${SIZE[1] + PAD[1]}.0 - ${PAD[1]}.0, u = vMapUv.x * ${SIZE[0] + 2 * PAD[0]}.0, g = sin( u * 0.31 ) * 9.0 + sin( u * 0.93 + 1.7 ) * 7.0 + sin( u * 0.077 ) * 12.0; diffuseColor.a *= smoothstep( -95.0, -8.0, v + g * step( v, -2.0 ) ); diffuseColor.a *= mix( 1.0, smoothstep( 0.9, 0.99, facing ), smoothstep( 425.0, 482.0, v + g * 0.35 + ( grain( atan( vAt.x, vAt.z - 0.3 ) * 38.0 ) - 0.35 ) * 80.0 * ( 1.0 - smoothstep( 0.3, 0.55, facing ) ) ) * ( 1.0 - float( SIDE ) ) * ( 1.0 - smoothstep( ${205 + PAD[0]}.0, ${250 + PAD[0]}.0, u ) ) ); if ( u < ${200 + PAD[0]}.0 ) diffuseColor.a *= 1.0 - max( smoothstep( 500.0, 512.0, v + g * 0.3 ) * smoothstep( ${138 + PAD[0]}.0, ${146 + PAD[0]}.0, u ), smoothstep( 487.0, 493.0, v + g * float( SIDE ) ) * smoothstep( ${170 + PAD[0]}.0, ${176 + PAD[0]}.0, u ) ) * ( 1.0 - smoothstep( 0.96, 1.0, facing ) * ( 1.0 - float( SIDE ) ) ); { float left = 1.0 - smoothstep( ${120+PAD[0]}.0, ${175+PAD[0]}.0, u + g ), right = smoothstep( ${880+PAD[0]}.0, ${935+PAD[0]}.0, u + g ), k = max( left, right ) * ( 1.0 - smoothstep( 250.0, 300.0, v + g ) ) * ( 1.0 - smoothstep( 0.9, 0.98, facing ) * ( 1.0 - float( SIDE ) ) ); // 가닥 사이로 비치는 빛은 찍은 자리에서만 맞다. 돌려 보면 옆 머릿결로 채운다
        if ( k > 0.0 ) { vec4 near = texture2D( map, vMapUv + vec2( ( left > right ? 105.0 : -150.0 ) / ${SIZE[0]+2*PAD[0]}.0, 0.0 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, near.rgb, k * near.a ); } }
      if ( facing < 0.98 ) { // 앞머리 면이 끝나는 자리가 가위로 오린 듯 보인다. 뒤로 갈수록 뒷머리와 같은 결로 바꾼다
        vec3 out3 = normalize( vAt - vec3( ${mid.map((x) => x.toFixed(4)).join(', ')} ) ); float turn = ( atan( out3.x, out3.z ) / 6.2831853 + 0.5 ) * 16.0 + whorl( atan( out3.x, out3.z ), acos( out3.y ) / 2.7018 ), a = atan( vAt.x, vAt.z - 0.3 ), end = vAt.x > 0.0 ? 0.24 + ( vAt.y - 8.7 ) * 0.35 : mix( 1.2, 0.84, max( smoothstep( 9.0, 9.5, vAt.y ), smoothstep( 0.25, 0.5, facing ) ) ), k = 1.0 - smoothstep( 0.02, 0.42, vAt.z - end + ( grain( a * 30.0 ) - 0.5 ) * 0.22 ); k *= smoothstep( 0.35, 0.5, abs( vAt.x ) ) * smoothstep( 8.5, vAt.x > 0.0 ? 8.85 : mix( 8.7, 8.85, smoothstep( 0.25, 0.5, facing ) ), vAt.y ) * ( 1.0 - smoothstep( 0.9, 0.98, facing ) ); k = max( k, smoothstep( 120.0, 20.0, v + ( grain( a * 34.0 ) - 0.5 ) * 90.0 ) * smoothstep( 0.45, 0.75, ( normalize( vViewPosition ) * mat3( viewMatrix ) ).y ) ); /* 위에서 보면 그림 윗부분의 결이 빗살처럼 어긋나므로 정수리 결을 이어 준다 */ k *= step( vMapUv.x, 1.5 );
        vec3 rear = texture2D( map, vec2( ( ${PAD[0]}.0 + mix( 690.0, 850.0, abs( mod( turn, 2.0 ) - 1.0 ) ) ) / ${SIZE[0]+2*PAD[0]}.0, 1.0 - ( ${PAD[1]}.0 + mix( 60.0, 440.0, clamp( acos( out3.y ) / 2.7018, 0.0, 1.0 ) ) ) / ${SIZE[1]+PAD[1]}.0 ) ).rgb * ( 0.8 + 0.4 * grain( a * 120.0 + vAt.y * 0.7 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, rear, k ); { float lum = dot( diffuseColor.rgb, vec3( 0.33 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.95, 0.95, 1.1 ) * min( lum, 0.03 ), smoothstep( 0.82, 0.93, ( normalize( vViewPosition ) * mat3( viewMatrix ) ).y ) * smoothstep( 0.02, 0.035, lum ) ); } diffuseColor.rgb = temple( diffuseColor.rgb, vAt, facing ); diffuseColor.a *= spare( vAt, normalize( vViewPosition ) * mat3( viewMatrix ), facing, 0.5 * float( SIDE ) ); // 가르마 뿌리에 섞인 살색이 바로 위에서 분홍 점으로 보인다
        } if ( SIDE == 0 && u > ${780+PAD[0]}.0 ) diffuseColor.a *= 1.0 - smoothstep( 700.0, 760.0, v + g ) * ( 1.0 - smoothstep( 0.75, 0.97, facing ) ); if ( SIDE == 1 && u > ${780+PAD[0]}.0 ) diffuseColor.a *= 1.0 - smoothstep( 640.0, 725.0, v + g * 1.6 ); if ( v > 775.0 && u > ${835 + PAD[0]}.0 || v > 690.0 && u > ${868 + PAD[0]}.0 ) diffuseColor.a *= max( float( SIDE ), smoothstep( 0.75, 0.97, facing ) );
      if ( SIDE == 0 && facing < 0.97 && u < 400.0 ) { float f = abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ); diffuseColor.a *= mix( 1.0, smoothstep( 0.12, 0.4, f ), smoothstep( 415.0, 475.0, v + g * 0.35 ) * ( 1.0 - smoothstep( 370.0, 400.0, u ) ) * ( 1.0 - smoothstep( 0.8, 0.97, facing ) ) ); } // 멀리 돌아간 관자놀이의 앞머리 끝이 너덜너덜해 보이지 않게 한다
      if ( SIDE == 1 ) diffuseColor.a *= 1.0 - smoothstep( 640.0, 700.0, v ) * smoothstep( -0.2, -0.45, ( normalize( vViewPosition ) * mat3( viewMatrix ) ).y ); // 올려다보면 구레나룻 끝이 귓속에 그려진 줄처럼 보인다
      if ( SIDE == 0 && facing < 0.97 ) { float f = abs( dot( normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) ), normalize( vViewPosition ) ) ), above = ( normalize( vViewPosition ) * mat3( viewMatrix ) ).y; /* 위에서 내려다볼 때 지우면 앞머리에 이마 살이 줄처럼 비친다 */ diffuseColor.a *= mix( 1.0, smoothstep( mix( 0.06, 0.3, smoothstep( 395.0, 430.0, v ) ), mix( 0.26, 0.55, smoothstep( 395.0, 430.0, v ) ), f ), smoothstep( 120.0, 200.0, v ) * smoothstep( ${190+PAD[0]}.0, ${260+PAD[0]}.0, u ) * ( 1.0 - smoothstep( ${700+PAD[0]}.0, ${780+PAD[0]}.0, u ) ) * ( 1.0 - smoothstep( 0.7, 0.97, facing ) ) * ( 1.0 - smoothstep( 0.2, 0.42, above ) ) ); diffuseColor.a *= mix( 1.0, smoothstep( 0.08, 0.35, diffuseColor.a ), smoothstep( 385.0, 410.0, v ) * ( 1.0 - smoothstep( 0.4, 0.7, facing ) ) ); /* 거의 투명한 끝 조각이 옆에서 허공에 점처럼 남는다 */ } } // 이마로 내려온 가닥은 두께가 없어서 옆에서 보면 실처럼 떠 보인다`); }; m.customProgramCacheKey = () => 'front' + soft + !!side + mid; }
  // 뒤집어 붙인 구레나룻은 비스듬히 스치는 각도에서 살에 그려 둔 그림과 겹치므로 옅어진다
  if (side) { const old = m.onBeforeCompile; m.onBeforeCompile = (s) => { old(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float fade; varying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <alphatest_fragment>', `{ float v = ( 1.0 - vMapUv.y ) * ${SIZE[1] + PAD[1]}.0 - ${PAD[1]}.0, f = abs( dot( normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) ), normalize( vViewPosition ) ) ); diffuseColor.a *= mix( 1.0, smoothstep( mix( 0.34, 0.36, smoothstep( 590.0, 640.0, v ) ), mix( 0.58, 0.55, smoothstep( 590.0, 640.0, v ) ), f ), smoothstep( 505.0, 530.0, v ) ); float u = vMapUv.x * 1360.0; diffuseColor.a *= smoothstep( 0.42, 0.62, vFade + 0.07 * sin( u * 0.21 + v * 0.05 ) + 0.05 * sin( u * 0.57 - v * 0.09 ) ); }\n#include <alphatest_fragment>`); }; }
  if (back) { const old = m.onBeforeCompile; m.onBeforeCompile = (s) => { old(s); s.uniforms.facing = facing; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float edge; varying float vEdge; varying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = edge; vAt = position * 10.0;');
    s.fragmentShader = s.fragmentShader.replace('uniform float relight;', `uniform float relight, facing; varying float vEdge; varying vec3 vAt; ${GRAIN}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n{ float a = atan( vAt.x, vAt.z - 0.3 ), wide = fwidth( a ), tip = mix( grain( a * 14.0 ), 0.5, smoothstep( 0.01, 0.05, wide ) ) * 0.16 + mix( grain( a * 55.0 ), 0.5, smoothstep( 0.003, 0.012, wide ) ) * 0.09 + mix( grain( a * 190.0 ), 0.5, smoothstep( 0.001, 0.004, wide ) ) * 0.05; // 스치듯 보이는 면에서는 가닥을 뭉갠다. 그대로 두면 끝이 너덜너덜하다
 diffuseColor.a = smoothstep( 0.0, 0.05, vEdge - tip + 0.06 ) * ( facing > 0.97 && vAt.x > 0.0 && vAt.y < 8.8 ? 0.0 : 1.0 ); // 찍은 자리에서는 그림 속 목덜미 가닥만 보인다
 { vec3 out3 = normalize( vAt - vec3( ${mid.map((x) => x.toFixed(4)).join(', ')} ) ); float h = acos( clamp( out3.y, -1.0, 1.0 ) ) / 2.7018, turn = ( atan( out3.x, out3.z ) / 6.2831853 + 0.5 ) * 16.0 + whorl( atan( out3.x, out3.z ), h );
   vec3 hair3 = texture2D( map, vec2( ( ${PAD[0]}.0 + mix( 690.0, 850.0, abs( mod( turn, 2.0 ) - 1.0 ) ) ) / ${SIZE[0]+2*PAD[0]}.0, 1.0 - ( ${PAD[1]}.0 + mix( 60.0, 440.0, clamp( h, 0.0, 1.0 ) ) ) / ${SIZE[1]+PAD[1]}.0 ) ).rgb; diffuseColor.rgb = mix( hair3, vec3( 0.011, 0.011, 0.014 ), 0.75 * smoothstep( 0.22, 0.02, h ) ); } // 정수리 한가운데는 결이 한 점에 몰려 줄무늬가 되므로 흐린다
 diffuseColor.rgb *= 0.8 + 0.4 * grain( a * 120.0 + vAt.y * 0.7 ); diffuseColor.rgb = temple( diffuseColor.rgb, vAt, facing ); diffuseColor.a *= spare( vAt, normalize( vViewPosition ) * mat3( viewMatrix ), facing, 1.0 ); }`); }; m.customProgramCacheKey = () => 'back' + soft + mid; }
  return m;
}

/** 옷깃을 그림 속 깃 모양에 맞춘다. 옷본의 깃은 접힌 자리와 벌어진 정도가 그림과 달라서 둔다. pairs는 [지금 u, v, 갈 u, v, 카메라 쪽으로 당길 길이] */
export function drape(cam, out, pairs, part = () => 1, S = 55) {
  const n = pairs.length, ker = (a, b, c, d) => Math.exp(-((a - c) ** 2 + (b - d) ** 2) / (2 * S * S)), A = pairs.map((p, i) => [...pairs.map((q, j) => ker(p[0], p[1], q[0], q[1]) + (i === j ? 0.02 : 0)), p[2] - p[0], p[3] - p[1], p[4] || 0]);
  for (let i = 0; i < n; i++) { let b = i; for (let j = i; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[b][i])) b = j; [A[i], A[b]] = [A[b], A[i]]; for (let j = 0; j < n; j++) if (j !== i) { const f = A[j][i] / A[i][i]; if (f) for (let k = i; k < n + 3; k++) A[j][k] -= f * A[i][k]; } }
  const wt = A.map((r, i) => [r[n] / r[i], r[n + 1] / r[i], r[n + 2] / r[i]]);
  for (let i = 0; i < out.length; i += 3) {
    const [u, v, w] = cam.see([out[i], out[i + 1], out[i + 2]]); if (v < 450 || v > 1500 || u < 100 || u > 1300) continue; const own = part(i / 3); if (!own) continue; let du = 0, dv = 0, dz = 0; pairs.forEach((p, j) => { const k = ker(u, v, p[0], p[1]); du += k * wt[j][0]; dv += k * wt[j][1]; dz += k * wt[j][2]; }); du *= own; dv *= own; dz *= own;
    const to = cam.eye.map((e, k) => e - out[i + k]), x = du * w / cam.F, y = -dv * w / cam.F; for (let k = 0; k < 3; k++) out[i + k] += cam.R[0][k] * x + cam.R[1][k] * y + to[k] / w * dz;
  }
}
/** 그림 속 깃의 색을 옷에 비춘다. 그림이 닿지 않는 곳은 옷 색 그대로 둔다 */
export function tailor(m, u, map) {
  const old = m.onBeforeCompile; m.onBeforeCompile = (s) => { old?.(s);
    Object.assign(s.uniforms, { refR: u.refR, refO: u.refO, refK: u.refK, shirt: { value: map }, facing: u.facing, headBack: u.headBack });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vAtN, vSeen; uniform mat4 headBack;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position * 10.0; vAtN = normal;').replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvSeen = ( headBack * modelMatrix * vec4( transformed, 1.0 ) ).xyz * 10.0;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vAtN, vSeen; uniform sampler2D shirt; uniform mat3 refR; uniform vec3 refO; uniform vec4 refK; uniform float facing;')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        { vec3 q = refR * ( mix( vAt, vSeen, smoothstep( 0.9, 1.0, facing ) ) - refO ); // 얼굴을 찍은 자리에서 볼 때는 고개를 돌린 만큼까지 셈해야 그림과 겹친다
        float w = refK.w - q.z; vec2 at = vec2( refK.x + refK.z * q.x / w, refK.y - refK.z * q.y / w ) / vec2( ${SIZE[0]}.0, ${SIZE[1]}.0 ); vec2 off = max( max( - at, at - 1.0 ), 0.0 ); at = clamp( at, 0.0, 1.0 ); at.y = 1.0 - at.y; vec4 c = texture2D( shirt, at ); float near = 1.0 - smoothstep( 0.0, 0.05, length( off ) ); // 그림 밖으로 색이 끌려 나가지 않게 한다
         // 왼쪽 깃은 옷본의 면이 성겨서 선이 꺾인다. 찍은 자리에서 볼 때만 그림의 선대로 잘라 낸다
         { vec2 p = vec2( at.x, 1.0 - at.y ) * vec2( ${SIZE[0]}.0, ${SIZE[1]}.0 ); float inner = p.y < 1145.0 ? mix( 366.0, 377.0, ( p.y - 1111.0 ) / 34.0 ) : mix( 377.0, 412.0, ( p.y - 1145.0 ) / 91.0 ); if ( facing > 0.97 && p.x > 200.0 && p.x < 460.0 && ( p.y < 1111.0 || p.x > inner ) ) discard;
           }
          float f = abs( dot( refR * normalize( vAtN ), normalize( vec3( 0.0, 0.0, refK.w ) - q ) ) ); gl_FragColor.rgb = mix( gl_FragColor.rgb, c.rgb, near * clamp( c.a * 2.0 - 1.0, 0.0, 1.0 ) * max( smoothstep( 0.05, 0.3, f ), smoothstep( 0.95, 1.0, facing ) ) ); }`);
  };
}
/** 찍은 자리에서 볼 때 사람의 윤곽을 원본대로 잘라 내고 테두리 색을 원본에서 가져온다. 모델은 면으로 이어져 있어서 그냥 두면 윤곽이 각져 보인다. 다른 자리에서는 아무 일도 하지 않는다 */
export function trace(m, u, map, soft, push = 0, rest = false, still = u.still) {
  if (m.userData.traced) { m.userData.traced.value = map; return; }
  const old = m.onBeforeCompile, key = m.customProgramCacheKey() + 'trace' + !!soft + push + rest + ( soft === null ), line = m.userData.traced = { value: map };
  m.onBeforeCompile = (s, r) => { old?.call(m, s, r);
    Object.assign(s.uniforms, { lineR: u.refR, lineO: u.refO, lineK: u.refK, line, lineOn: u.exact, lineBack: u.headBack, lineSeat: u.seat, still, calm: u.still });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLine, vHere; uniform mat4 lineBack; uniform sampler2D line; uniform float lineOn; uniform mat3 lineR; uniform vec3 lineO; uniform vec4 lineK;').replace('#include <project_vertex>', `
        vLine = ${rest ? 'vRest; // 표정을 지으면 윤곽도 얼굴을 따라 움직인다' : '( lineBack * modelMatrix * vec4( transformed, 1.0 ) ).xyz * 10.0;'}
        if ( lineOn > 0.985 ) { // 윤곽 가까이 있는 점은 바깥으로 조금 밀어 둔다. 면이 모자라면 잘라 낼 것이 없다
          mat3 turn = lineR * mat3( lineBack * modelMatrix ); vec3 q = lineR * ( vLine - lineO ); float w = lineK.w - q.z; vec2 at = vec2( lineK.x + lineK.z * q.x / w, lineK.y - lineK.z * q.y / w ) / vec2( ${SIZE[0]}.0, ${SIZE[1]}.0 );
          float a = at.y > 0.0 && at.y < 1.05 ? textureLod( line, vec2( at.x, 1.0 - at.y ), 0.0 ).a : 1.0; vec2 one = 5.0 / vec2( ${SIZE[0]}.0, ${SIZE[1]}.0 ), up = vec2( at.x, 1.0 - at.y ), n = vec2( textureLod( line, up - vec2( one.x, 0.0 ), 0.0 ).a - textureLod( line, up + vec2( one.x, 0.0 ), 0.0 ).a, textureLod( line, up - vec2( 0.0, one.y ), 0.0 ).a - textureLod( line, up + vec2( 0.0, one.y ), 0.0 ).a ); n /= max( length( n ), 0.05 );
          vec3 more = transpose( turn ) * vec3( n, 0.0 ) * ${push.toFixed(1)} * smoothstep( 0.88, 0.65, a ) * w / lineK.z * 0.1; transformed += more; vLine += mat3( lineBack * modelMatrix ) * more * 10.0; }
        vHere = ( lineBack * modelMatrix * vec4( transformed, 1.0 ) ).xyz * 10.0;
        #include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLine, vHere; uniform sampler2D line; uniform float lineOn, still, calm; uniform mat3 lineR, lineSeat; uniform vec3 lineO; uniform vec4 lineK;')
      .replace('#include <clipping_planes_fragment>', `float wide = 1.0; { vec3 q = lineR * ( vLine - lineO ), x = lineR * dFdx( vLine ), y = lineR * dFdy( vLine ); float w = lineK.w - q.z; wide = length( vec2( length( x.xy + q.xy * x.z / w ), length( y.xy + q.xy * y.z / w ) ) ) * lineK.z / w; } // 버린 점 옆에서는 이 계산이 틀어져 실금이 생긴다. 아무것도 버리기 전에 잰다
        #include <clipping_planes_fragment>`)
      .replace('#include <alphatest_fragment>', soft !== null ? `{ float u = vMapUv.x * ${1360}.0 - ${PAD[0]}.0, v = ( 1.0 - vMapUv.y ) * ${1510}.0 - ${PAD[1]}.0, brow = max( smoothstep( 215.0, 250.0, u ) * ( 1.0 - smoothstep( 318.0, 338.0, u ) ), smoothstep( 535.0, 550.0, u ) * ( 1.0 - smoothstep( 690.0, 740.0, u ) ) );
        diffuseColor.a *= mix( 1.0 - brow * smoothstep( 385.0, 424.0, v + 9.0 * sin( u * 0.41 ) + 7.0 * sin( u * 0.17 + 1.0 ) ), 1.0, max( calm, 1.0 - smoothstep( 0.0, 0.4, lineOn ) ) ); } // 눈썹이 움직이면 그 위로 내려온 앞머리 끝이 칼로 자른 듯 보인다. 찍은 자리 둘레에서만 끝을 서서히 비치게 해 살에 그린 가닥과 잇는다. 돌려 볼 때 쓰면 끝이 일자로 잘린다
#include <alphatest_fragment>` : '#include <alphatest_fragment>')
      .replace('#include <tonemapping_fragment>', `if ( lineOn > 0.985 ) { vec3 q = lineR * ( vLine - lineO ); float w = lineK.w - q.z; vec2 at = vec2( lineK.x + lineK.z * q.x / w, lineK.y - lineK.z * q.y / w ) / vec2( ${SIZE[0]}.0, ${SIZE[1]}.0 );
        if ( calm > 0.999 && lineSeat[ 2 ][ 2 ] != 0.0 ) { vec3 seat = lineSeat * vec3( gl_FragCoord.xy, 1.0 ); at = seat.xy / seat.z / vec2( ${SIZE[0]}.0, ${SIZE[1]}.0 ); wide = length( lineSeat[ 0 ].xy - at.x * ${SIZE[0]}.0 * vec2( lineSeat[ 0 ].z, 0.0 ) ) / abs( seat.z ) * 1.4143; } // 눈이 꼭 찍은 자리에 있으면 화면 자리만으로 그림 자리가 정해진다. 스치듯 보이는 면에서 생기는 오차가 없다
        if ( at.x > ${17 / SIZE[0]} && at.x < ${1025 / SIZE[0]} && at.y > ${16 / SIZE[1]} && at.y < ${1234 / SIZE[1]} ) { vec2 dot1 = at * vec2( ${SIZE[0]}.0, ${SIZE[1]}.0 ), mid1 = floor( dot1 ) + 0.5; if ( all( lessThan( abs( dot1 - mid1 ), vec2( 0.45 ) ) ) ) dot1 = mid1; /* 계산 오차로 100분의 몇 점 밀리면 선이 흐려진다 */ vec4 c = textureLod( line, vec2( dot1.x, ${SIZE[1]}.0 - dot1.y ) / vec2( ${SIZE[0]}.0, ${SIZE[1]}.0 ), max( 0.0, log2( max( wide, 0.001 ) / 1.4143 ) - 0.02 ) ); if ( c.a < 0.25 ) { ${rest ? 'vec3 h = lineR * ( vHere - lineO ); float t = lineK.w - h.z; vec2 to = vec2( lineK.x + lineK.z * h.x / t, lineK.y - lineK.z * h.y / t ) / vec2( ' + SIZE[0] + '.0, ' + SIZE[1] + '.0 ); if ( texture2D( line, vec2( to.x, 1.0 - to.y ) ).a < 0.97 ) discard; c.a = 1.0; // 벌린 입 안쪽처럼 얼굴 한가운데 보이는 살은 자르지 않는다' : 'discard;'}
          } float on = c.a > 0.88 && c.a < 0.96 ? 1.0 : 1.0 - smoothstep( 0.72, 0.88, c.a ); ${rest ? 'on = max( on, max( 1.0 - smoothstep( 468.0, 492.0, at.y * ' + SIZE[1] + '.0 ), 1.0 - smoothstep( 0.8, 1.1, length( ( at * vec2( 1040.0, 1250.0 ) - vec2( 374.0, 567.0 ) ) / vec2( 20.0, 26.0 ) ) ) ) ); on = max( on, ( 1.0 - smoothstep( 188.0, 204.0, at.x * 1040.0 ) ) * ( 1.0 - smoothstep( 610.0, 640.0, at.y * 1250.0 ) ) ); /* 눈 안쪽 구석의 그늘과 이마와 구레나룻은 표정을 지어도 가려졌던 살이 드러나지 않는다. 그림을 그대로 써야 살에 그린 가닥 둘레에 실금이 없다 */ ' : ''}float solid = max( on * smoothstep( 0.3, 0.8, diffuseColor.a ), calm ) * smoothstep( 0.985, 0.996, lineOn ); on = max( on, max( calm, still * smoothstep( 0.8, 1.0, diffuseColor.a ) ) ) * smoothstep( 0.985, 0.996, lineOn ); // 0.9 언저리는 안쪽 선을 뜻한다. 가만히 있는 얼굴은 어디나 그림 색 그대로다
        gl_FragColor.rgb = mix( gl_FragColor.rgb, c.rgb, on );${soft ? ' gl_FragColor.a = mix( gl_FragColor.a, 1.0, solid ); // 표정을 지으면 가닥 끝은 다시 비치게 둔다. 막으면 눈썹 위가 톱니처럼 잘린다\n' : ''} } }
        #include <tonemapping_fragment>`); };
  m.customProgramCacheKey = () => key; m.needsUpdate = true;
}
