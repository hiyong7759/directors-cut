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
export const uniforms = () => ({ photo: { value: null }, photoOn: { value: 0 }, refR: { value: new THREE.Matrix3() }, refO: { value: new THREE.Vector3() }, refK: { value: new THREE.Vector4() }, relight: { value: 0.25 }, plain: { value: new THREE.Color('#a99a99') } });
export function aim(u, cam, map) { u.photo.value = map; u.photoOn.value = map ? 1 : 0; if (!cam) return; u.refR.value.set(...cam.R[0], ...cam.R[1], ...cam.R[2]); u.refO.value.set(...cam.O); u.refK.value.set(cam.u0, cam.v0, cam.F, cam.D); }
export const GLSL = `uniform sampler2D photo; uniform float photoOn, relight; uniform mat3 refR; uniform vec3 refO, plain; uniform vec4 refK; varying vec3 vRest, vRestN;
  vec4 lookUp( vec3 p, vec3 n ) { vec3 q = refR * ( p - refO ); float w = refK.w - q.z; vec2 at = vec2( refK.x + refK.z * q.x / w, refK.y - refK.z * q.y / w ) / vec2( ${SIZE[0]}.0, ${SIZE[1]}.0 );
    return vec4( texture2D( photo, vec2( at.x, 1.0 - at.y ) ).rgb, dot( refR * n, normalize( vec3( 0.0, 0.0, refK.w ) - q ) ) ); }`;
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
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const e = (j + 0.5) / H * Math.PI, z = ((i + 0.5) / W - 0.5) * 2 * Math.PI, dot = (Math.sin(e) * Math.sin(z) * p[0] + Math.cos(e) * p[1] + Math.sin(e) * Math.cos(z) * p[2]) / l, g = Math.acos(Math.min(1, Math.max(-1, dot))); more[j * W + i] += miss * 0.9 * Math.exp(-((g / 0.3) ** 2)); }
  }
  return { lift, hit, extra, a };
}
/** 그림 속 머리카락을 머리통 위에 얹은 겉면. 찍은 자리에서 보면 그림과 같고, 돌려 보면 머리통을 따라 둥글다 */
export function growShell(cam, V, image, bone, body) {
  // 귀 뒤로 내려온 머리카락은 목 뒤에 있다
  const nape = (u, v) => v > 775 || (u > 895 && v > 690);
  const step = 9, w = Math.floor(image.width / step) + 1, h = Math.floor(image.height / step) + 1, T = new Float32Array(w * h), on = new Uint8Array(w * h), rays = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const n = j * w + i, u = i * step - PAD[0], v = j * step - PAD[1], d = rays[n] = cam.ray(u, v); let a = 0; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) a = Math.max(a, V.a(u + x * step, v + y * step)); on[n] = a > 0.02 ? 1 : 0;
    T[n] = nape(u, v) ? (-0.12 - cam.eye[2]) / d[2] : V.hit(d)[0];
  }
  for (let k = 0; k < 14; k++) { const s = T.slice(); for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const n = j * w + i; let a = 0, c = 0; for (const q of [n, n - 1, n + 1, n - w, n + w]) if (Math.abs(s[q] - s[n]) < 0.35) { a += s[q]; c++; } T[n] = a / c; } }
  // 그림에 머리카락이 보이는 자리에서는 머리카락이 늘 살보다 앞에 있다
  const near = new Float32Array(w * h).fill(99), spot = new Map(), seen = (v) => { let s = spot.get(v); if (!s) { const p = [body.P[v * 3], body.P[v * 3 + 1], body.P[v * 3 + 2]], [a, b] = cam.see(p); s = [(a + PAD[0]) / step, (b + PAD[1]) / step, Math.hypot(p[0] - cam.eye[0], p[1] - cam.eye[1], p[2] - cam.eye[2])]; spot.set(v, s); } return s; };
  for (let t = 0; t < body.tri.length; t += 3) {
    const v = [0, 1, 2].map((k) => body.vert[body.tri[t + k]]); if (body.P[v[0] * 3 + 1] < 5.4 || v[0] >= 13380) continue; const [a, b, c] = v.map(seen), det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(det) < 1e-6) continue;
    for (let j = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); j <= Math.min(h - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); j++) for (let i = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); i <= Math.min(w - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); i++) {
      const s = ((i - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (j - a[1])) / det, q = ((b[0] - a[0]) * (j - a[1]) - (i - a[0]) * (b[1] - a[1])) / det; if (s < -0.15 || q < -0.15 || s + q > 1.15) continue; const z = a[2] + (b[2] - a[2]) * s + (c[2] - a[2]) * q; if (z < near[j * w + i]) near[j * w + i] = z;
    }
  }
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const n = j * w + i; if (!on[n] || nape(i * step - PAD[0], j * step - PAD[1])) continue; let z = 99; for (const q of [n, n - 1, n + 1, n - w, n + w]) z = Math.min(z, near[q]); if (z < 90) T[n] = Math.min(T[n], z - 0.03); }
  for (let k = 0; k < 3; k++) { const s = T.slice(); for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const n = j * w + i; if (!on[n]) continue; let a = 0, c = 0; for (const q of [n, n - 1, n + 1, n - w, n + w]) if (on[q] && Math.abs(s[q] - s[n]) < 0.35) { a += s[q]; c++; } T[n] = Math.min(s[n], a / c); } }
  const pos = new Float32Array(w * h * 3), uv = new Float32Array(w * h * 2), si = new Uint8Array(w * h * 4), sw = new Uint8Array(w * h * 4), idx = [];
  for (let n = 0; n < w * h; n++) { const i = n % w, j = (n - i) / w; for (let k = 0; k < 3; k++) pos[n * 3 + k] = (cam.eye[k] + rays[n][k] * T[n]) * 0.1; uv[n * 2] = i * step / image.width; uv[n * 2 + 1] = 1 - j * step / image.height; si[n * 4] = bone; sw[n * 4] = 255; }
  for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i, q = [a, a + 1, a + w, a + w + 1]; if (!q.some((x) => on[x])) continue; const t = q.map((x) => T[x]); if (Math.max(...t) - Math.min(...t) > 1.1) continue; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); g.setIndex(idx); g.computeVertexNormals();
  g.userData.depth = (u, v) => { const i = Math.round((u + PAD[0]) / step), j = Math.round((v + PAD[1]) / step); return i < 0 || j < 0 || i >= w || j >= h ? 0 : T[j * w + i]; }; return g;
}
/** 뒤에서 자란 가닥이 그림 속 앞머리를 뚫거나 윤곽 밖으로 삐져나오지 않게 다듬는다 */
export function trim(cam, V, depth, allow) {
  const ok = (u, v) => V.a(u, v) > 0.35 || (u >= 0 && v >= 0 && u < SIZE[0] && (v >= SIZE[1] || allow.at(u / SIZE[0] * allow.w, v / SIZE[1] * allow.h) > 0.5));
  return (path) => {
    const out = []; for (const p of path) { const [u, v] = cam.see(p); if (!ok(u, v) || (u > 815 && u < 965 && v > 730)) break; const d = p.map((x, k) => x - cam.eye[k]), l = Math.hypot(...d), t = V.a(u, v) > 0.35 ? depth(u, v) + 0.03 : 0; out.push(t > l ? p.map((x, k) => cam.eye[k] + d[k] / l * t) : p); }
    if (out.length < 4) return null; const n = path.length - 1, m = out.length - 1; return path.map((_, i) => { const f = i / n * m, a = Math.min(m - 1, Math.floor(f)); return [0, 1, 2].map((k) => mix(out[a][k], out[a + 1][k], f - a)); });
  };
}
export function shellMaterial(map, soft) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.9, side: THREE.DoubleSide, toneMapped: false, ...(soft ? { transparent: true, depthWrite: false, alphaTest: 0.004 } : { alphaTest: 0.97 }) });
  m.onBeforeCompile = (s) => { s.uniforms.relight = { value: 0.3 }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float relight; const float photoOn = 1.0;').replace('#include <opaque_fragment>', LIT + '\n#include <opaque_fragment>'); };
  return m;
}
