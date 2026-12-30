// 배우 갈아입히기. 샘플 배우 둘(여자, 남자)의 뼈대와 표정을 그대로 쓰고, 얼굴형, 머리, 옷, 체형만 바꿔 다른 사람을 만든다.
// 조각은 wardrobe.py가 만들어 wardrobe/ 에 넣은 것이다. 연기는 actor.js가 그대로 맡으므로 엑스트라도 주연과 똑같이 표정을 짓는다
import * as T from 'three';
import { unzip } from './actor.js';

const HOME = new URL('wardrobe/', import.meta.url), S = T.MathUtils.smoothstep; let store = null; const pictures = {};
const get = async (f) => { const r = await fetch(new URL(f, HOME)); if (!r.ok) throw new Error(`옷장을 열지 못했습니다 (${r.status})`); return r; };
export const open = () => (store ||= Promise.all([get('parts.json').then((r) => r.json()), get('parts.bin').then((r) => r.arrayBuffer()).then(unzip)]).then(([list, bytes]) => ({ ...list, bytes })).catch((e) => { store = null; throw e; }));
export const PICTURES = ['skin', 'bob', 'crop', 'straight', 'strand', 'tee', 'cargo', 'shorts', 'sneakers', 'loafers', 'boots'];
export const picture = (name) => (pictures[name] ||= get(`${name}.webp`).then((r) => r.blob()).then((b) => createImageBitmap(b)).catch((e) => { delete pictures[name]; throw e; }));
const read = (box, Kind, at, n) => new Kind(box.bytes, at, n), metres = (box, at, n) => Float32Array.from(read(box, Int16Array, at, n * 3), (v) => v / 15000);
const sheet = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: true })); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; return t; };
const shade = (color, k) => { const c = new T.Color(color); return `#${(k < 1 ? c.multiplyScalar(k) : c.lerp(new T.Color('#fff'), (k - 1) * Math.min(1, 0.12 + c.r * 0.3 + c.g * 0.6 + c.b * 0.1))).getHexString()}`; };
/** 명암만 있는 그림에 색을 입힌다 */
const dye = (im, color) => sheet(im.width, im.height, (g) => { g.drawImage(im, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = color; g.fillRect(0, 0, im.width, im.height); });

// ── 천에 그리는 그림. 앞판은 왼쪽, 뒤판은 가운데, 소매는 오른쪽이다. 자리는 여자 몸 치수(미터)로 적는다 ──
const N = 1024, X = (x, back) => (0.18 + (back ? 0.36 + x * 0.55 : -x * 0.55)) * N, Y = (y) => ((1.36 - y) / 0.6) * N;
function pen(g) {
  const path = (pts, back) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(X(x, back), Y(y)) : g.moveTo(X(x, back), Y(y)))); };
  return { g, fill: (c, pts, back) => { path(pts, back); g.closePath(); g.fillStyle = c; g.fill(); }, line: (c, w, pts, back) => { path(pts, back); g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(); }, dot: (c, x, y, r = 0.0055) => { g.beginPath(); g.ellipse(X(x), Y(y), r * 563, r * 1700, 0, 0, 7); g.fillStyle = c; g.fill(); }, both: (f) => { f(1); f(-1); } };
}
/** 팔꿈치, 겨드랑이, 허리에 지는 주름. 이게 없으면 천이 플라스틱처럼 보인다 */
function folds(g, k = 1) {
  const soft = (blur, a, w, pts) => { a *= 0.75; g.save(); g.filter = `blur(${blur * 1.4}px)`; g.strokeStyle = `rgba(20,16,30,${a * k})`; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(...pts[0]); g.quadraticCurveTo(...pts[1], ...pts[2]); g.stroke(); g.restore(); };
  for (const back of [0, 1]) for (const s of [1, -1]) { const p = (x, y) => [X(x * s, back), Y(y)]; soft(7, 0.3, 12, [p(0.115, 1.2), p(0.09, 1.15), p(0.05, 1.13)]); soft(6, 0.22, 9, [p(0.12, 1.12), p(0.09, 1.09), p(0.06, 1.08)]); soft(8, 0.26, 13, [p(0.125, 1.0), p(0.08, 0.985), p(0.03, 0.995)]); soft(7, 0.18, 10, [p(0.13, 0.95), p(0.1, 0.92), p(0.06, 0.9)]); }
  for (const [y, a] of [[250, 0.2], [430, 0.3], [470, 0.34], [520, 0.24], [760, 0.16], [860, 0.2]]) soft(7, a, 13, [[770, y], [870, y + 34], [985, y - 6]]);
}
const WEAVE = {
  stripe: (g, c) => { g.fillStyle = c; for (let x = 0; x < N; x += 26) g.fillRect(x, 0, 5, N); },
  border: (g, c) => { g.fillStyle = c; for (let y = 20; y < N; y += 74) { g.fillRect(0, y, 740, 30); } for (let y = 20; y < N; y += 62) g.fillRect(740, y, 284, 25); },
  check: (g, c) => { g.save(); g.globalAlpha = 0.45; g.fillStyle = c; for (let x = 0; x < N; x += 58) g.fillRect(x, 0, 25, N); for (let y = 0; y < N; y += 150) g.fillRect(0, y, N, 66); g.restore(); },
  flower: (g, c) => { for (let i = 0; i < 260; i++) { const x = (i * 97.3) % N, y = (i * 61.7 + Math.floor(i / 11) * 29) % N; for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(x + Math.cos(k * 1.257) * 6, y + Math.sin(k * 1.257) * 15, 5, 12, 0, 0, 7); g.fillStyle = i % 3 ? c : '#f4e3b0'; g.fill(); } } },
  knit: (g) => { g.fillStyle = 'rgba(0,0,0,.05)'; for (let x = 0; x < N; x += 12) g.fillRect(x, 0, 4, N); },
};
const TRIM = {
  shirt({ line, dot }, { color, button = '#f3efe6' }) { const d = shade(color, 0.62); line(d, 2, [[0.012, 1.3], [0.012, 0.76]]); line(d, 1.5, [[-0.012, 1.3], [-0.012, 0.76]]); for (let y = 1.2; y > 0.8; y -= 0.065) { dot(d, 0, y - 0.0012, 0.0068); dot(button, 0, y); } },
  pocket({ line }, { color }) { line(shade(color, 0.6), 2.5, [[-0.03, 1.145], [-0.085, 1.145], [-0.085, 1.08], [-0.058, 1.07], [-0.03, 1.08], [-0.03, 1.145]]); },
  /** 앞섶이 브이로 벌어진 겉옷. 안에 받쳐 입은 셔츠와 넥타이는 그려 넣는다 */
  suit({ fill, line, dot, both }, { color, inner = '#f2f0ea', tie, low = 1.02, buttons = 2, lapel = 0.052 }) {
    const d = shade(color, 0.5), l = shade(color, 1.07); fill(inner, [[0.07, 1.34], [0.052, 1.24], [0, low], [-0.052, 1.24], [-0.07, 1.34]]);
    if (tie) { fill(tie, [[0.014, 1.27], [-0.014, 1.27], [-0.009, 1.243], [0.009, 1.243]]); fill(tie, [[0.009, 1.243], [-0.009, 1.243], [-0.019, low + 0.05], [0, low - 0.01], [0.019, low + 0.05]]); fill(shade(tie, 1.12), [[0.0165, 1.288], [-0.0165, 1.288], [-0.0105, 1.24], [0.0105, 1.24]]); line(shade(tie, 0.5), 3, [[0.0165, 1.288], [0.0105, 1.24], [-0.0105, 1.24], [-0.0165, 1.288]]); line(shade(tie, 0.72), 2, [[0.002, 1.236], [0.004, 1.2]]); } else line(shade(inner, 0.72), 2, [[0, 1.26], [0, low]]);
    both((s) => { fill(l, [[0.058 * s, 1.33], [0.05 * s, 1.24], [0, low], [(0.05 + lapel * 0.45) * s, 1.13], [(0.052 + lapel) * s, 1.185], [(0.03 + lapel) * s, 1.2], [(0.045 + lapel) * s, 1.222], [0.082 * s, 1.31]]); line(d, 3, [[0, low], [(0.05 + lapel * 0.45) * s, 1.13], [(0.052 + lapel) * s, 1.185], [(0.03 + lapel) * s, 1.2], [(0.045 + lapel) * s, 1.222]]); line(d, 2.5, [[0.052 * s, 1.25], [0, low]]); line(d, 4, [[0.05 * s, 0.915], [0.11 * s, 0.922]]); });
    line(d, 3, [[0, low], [0.006, 0.76]]); for (let i = 0; i < buttons; i++) dot(d, -0.008, low - 0.012 - i * 0.075, 0.0075); line(d, 3, [[0, 0.9], [0, 0.76]], 1);
  },
  cardigan({ fill, line, dot, both }, { color, inner = '#efe9dd', button = '#8a6a45' }) { const d = shade(color, 0.66); fill(inner, [[0.075, 1.34], [0.05, 1.22], [0, 1.06], [-0.05, 1.22], [-0.075, 1.34]]); both((s) => line(shade(color, 0.84), 15, [[0.07 * s, 1.31], [0.052 * s, 1.22], [0.002 * s, 1.055], [0, 0.76]])); line(d, 2, [[0, 1.05], [0, 0.76]]); for (let y = 1.03; y > 0.84; y -= 0.055) dot(button, 0, y, 0.0072); },
  scrub({ fill, line, both }, { color, inner }) { const d = shade(color, 0.7); if (inner) fill(inner, [[0.06, 1.34], [0, 1.17], [-0.06, 1.34]]); both((s) => line(d, 9, [[0.062 * s, 1.31], [0, 1.17]])); line(d, 2.5, [[-0.035, 1.12], [-0.095, 1.12], [-0.095, 1.05], [-0.035, 1.05], [-0.035, 1.12]]); },
  /** 제복. 주머니 둘, 어깨 견장, 가슴 배지 */
  uniform({ fill, line, dot, both, g }, o) { TRIM.shirt({ line, dot }, { ...o, button: '#c9ccd2' }); const d = shade(o.color, 0.6); both((s) => { line(d, 2.5, [[0.032 * s, 1.15], [0.09 * s, 1.15], [0.09 * s, 1.08], [0.032 * s, 1.08], [0.032 * s, 1.15]]); line(d, 2.5, [[0.032 * s, 1.128], [0.061 * s, 1.118], [0.09 * s, 1.128]]); }); fill('#d6b254', [[0.05, 1.19], [0.061, 1.197], [0.072, 1.19], [0.07, 1.172], [0.061, 1.163], [0.052, 1.172]]); g.fillStyle = o.badge || '#22304e'; g.beginPath(); g.ellipse(876, 215, 26, 62, 0, 0, 7); g.fill(); if (o.tie) fill(o.tie, [[0.013, 1.29], [-0.013, 1.29], [-0.018, 1.07], [0, 1.05], [0.018, 1.07]]); },
  zip({ line, both }, { color }) { const d = shade(color, 0.55); line(d, 5, [[0, 1.33], [0, 0.76]]); line('#b9bcc2', 1.6, [[0, 1.33], [0, 0.76]]); both((s) => line(d, 3, [[0.055 * s, 0.95], [0.09 * s, 0.89]])); },
  hood({ line, both }, { color }) { const d = shade(color, 0.6); both((s) => { line(d, 10, [[0.075 * s, 1.31], [0.04 * s, 1.235], [0, 1.215]]); line('#eee9df', 4, [[0.026 * s, 1.222], [0.03 * s, 1.14]]); }); line(d, 3, [[0.085, 0.86], [0.065, 0.95], [-0.065, 0.95], [-0.085, 0.86]]); },
  /** 직업이 보이는 옷. 소매 칸을 다른 색으로 칠하면 조끼가 된다 */
  vest({ g, fill, line, both }, { color, inner = '#f0efe9', tag = 1, bright }) { const d = shade(color, 0.6); g.fillStyle = inner; g.fillRect(738, 205, 286, N); g.fillStyle = d; g.fillRect(738, 199, 286, 7); /* 소매 칸 위쪽은 몸판과 면 단위로 갈려 있어서, 소매가 한 바퀴 온전히 도는 자리부터 칠해야 끝이 반듯하다 */ fill(inner, [[0.066, 1.34], [0.045, 1.25], [0, 1.15], [-0.045, 1.25], [-0.066, 1.34]]); both((s) => line(d, 6, [[0.066 * s, 1.33], [0.045 * s, 1.25], [0, 1.15]])); line(d, 4, [[0, 1.15], [0, 0.76]]); both((s) => line(d, 3, [[0.03 * s, 0.93], [0.1 * s, 0.93], [0.1 * s, 0.84]])); if (bright) { for (const back of [0, 1]) { both((s) => line(bright, 20, [[0.075 * s, 1.32], [0.075 * s, 0.78]], back)); line(bright, 30, [[-0.17, 1.0], [0.17, 1.0]], back); } } if (tag) { fill('#fbfbf6', [[0.045, 1.13], [0.1, 1.13], [0.1, 1.1], [0.045, 1.1]]); line(d, 1.5, [[0.053, 1.115], [0.092, 1.115]]); } },
  space({ g, fill, line, both }, { color, accent = '#d9702f' }) { const d = shade(color, 0.62); g.fillStyle = accent; g.fillRect(738, 205, 286, 30); both((s) => line(d, 2.5, [[0.075 * s, 1.3], [0.085 * s, 1.18], [0.085 * s, 0.98]])); fill('#4a525e', [[-0.06, 1.17], [0.06, 1.17], [0.06, 1.075], [-0.06, 1.075]]); line('#22272f', 3, [[-0.06, 1.17], [0.06, 1.17], [0.06, 1.075], [-0.06, 1.075], [-0.06, 1.17]]); fill('#7fd0c4', [[-0.048, 1.155], [0.008, 1.155], [0.008, 1.118], [-0.048, 1.118]]); for (const [x, c] of [[0.022, '#e2574a'], [0.034, '#f0c04a'], [0.046, '#6fc27a']]) line(c, 7, [[x, 1.135], [x, 1.136]]); line(d, 5, [[0, 1.33], [0, 1.18]]); line(d, 5, [[-0.17, 0.98], [0.17, 0.98]]); line(d, 5, [[-0.17, 0.98], [0.17, 0.98]], 1); g.fillStyle = accent; g.fillRect(738, 340, 286, 30); g.fillStyle = '#2f4f8f'; g.beginPath(); g.ellipse(876, 285, 24, 40, 0, 0, 7); g.fill(); },
  card({ fill, line, both }) { both((s) => line('#2b4f9a', 5, [[0.07 * s, 1.31], [0.045 * s, 1.2], [0.004 * s, 1.09]])); fill('#f7f7f2', [[-0.026, 1.09], [0.026, 1.09], [0.026, 1.0], [-0.026, 1.0]]); fill('#2b4f9a', [[-0.026, 1.09], [0.026, 1.09], [0.026, 1.073], [-0.026, 1.073]]); fill('#c9a58e', [[-0.012, 1.066], [0.012, 1.066], [0.012, 1.03], [-0.012, 1.03]]); line('#8a8f98', 1.5, [[-0.016, 1.015], [0.016, 1.015]]); },
  crew({ line, both }, { color }) { const d = shade(color, 0.72); both((s) => line(d, 9, [[0.07 * s, 1.31], [0.05 * s, 1.262], [0, 1.246]])); },
};
const fabric = (o) => sheet(N, N, (g) => { g.fillStyle = o.color; g.fillRect(0, 0, N, N); if (o.weave) WEAVE[o.weave](g, o.accent || shade(o.color, 0.7)); folds(g, o.fold ?? 1); g.fillStyle = shade(o.cuff || o.color, o.cuff ? 1 : 0.86); g.fillRect(740, o.short ? 1010 : 905, 284, 119); for (const t of [o.trim || []].flat()) TRIM[t](pen(g), o); });
const trousers = (o) => sheet(N, N, (g) => {
  g.fillStyle = o.color; g.fillRect(0, 0, N, N); if (o.weave) WEAVE[o.weave](g, o.accent || shade(o.color, 0.8)); g.filter = 'blur(5px)'; const at = (x, back) => (0.18 + (back ? 0.36 + x * 0.55 : -x * 0.55)) * N, y = (v) => (1.02 - v) * N;
  for (const b of [0, 1]) for (const s of [1, -1]) { for (const [v, a] of [[0.83, 0.3], [0.79, 0.2], [0.53, 0.24], [0.49, 0.28], [0.45, 0.2], [0.12, 0.26], [0.085, 0.3]]) { g.strokeStyle = `rgba(16,14,26,${a})`; g.lineWidth = 9; g.beginPath(); g.moveTo(at(0.02 * s, b), y(v)); g.quadraticCurveTo(at(0.06 * s, b), y(v - 0.018), at(0.115 * s, b), y(v + 0.008)); g.stroke(); } if (o.crease) { g.strokeStyle = shade(o.color, 1.12); g.lineWidth = 5; g.beginPath(); g.moveTo(at(0.069 * s, b), y(0.88)); g.lineTo(at(0.069 * s, b), 0.965 * N); g.stroke(); } }
  g.filter = 'none'; g.fillStyle = o.belt || shade(o.color, 0.7); g.fillRect(0, 0, N, 62); if (o.belt) { g.fillStyle = '#c8b070'; g.fillRect(at(0) - 13, 30, 26, 32); }
});
const drape = (o, name) => sheet(N, 512, (g) => { g.fillStyle = o.color; g.fillRect(0, 0, N, 512); if (o.weave) { g.save(); g.scale(1, 0.5); WEAVE[o.weave](g, o.accent || shade(o.color, 0.7)); g.restore(); } const n = o.pleat ? 28 : /apron|waist/.test(name) ? 5 : 11; for (let i = 0; i < n; i++) { const x = (i / n) * N, r = g.createLinearGradient(x, 0, x + N / n, 0); r.addColorStop(0, `rgba(14,12,26,${o.pleat ? 0.42 : 0.2})`); r.addColorStop(0.35, 'rgba(14,12,26,0)'); r.addColorStop(1, 'rgba(255,255,255,.05)'); g.fillStyle = r; if (o.pleat) g.fillRect(x, 0, N / n, 512); else for (let y = 0; y < 512; y += 16) { g.globalAlpha = Math.min(1, y / 330); g.fillRect(x, y, N / n, 16); } g.globalAlpha = 1; } g.fillStyle = shade(o.color, 0.78); if (name !== 'tail') g.fillRect(0, 0, N, 22); if (name === 'apron') { g.strokeStyle = shade(o.color, 0.6); g.lineWidth = 4; g.strokeRect(330, 230, 364, 130); g.beginPath(); g.moveTo(512, 230); g.lineTo(512, 360); g.stroke(); } });

const PLAIN = ['collar', 'stand', 'lapel', 'turtle', 'strap'], keep = (g, f) => { const a = g.index.array, out = []; for (let i = 0; i < a.length; i += 3) if (f(a[i]) || f(a[i + 1]) || f(a[i + 2])) out.push(a[i], a[i + 1], a[i + 2]); g.setIndex(out); };
/** 천을 몸 뼈대에 붙인다 */
function sew(vrm, name, geo, map, like) {
  const mesh = new T.SkinnedMesh(geo, like.materials.map((m) => m.clone())); geo.clearGroups(); mesh.material.forEach((m, i) => { geo.addGroup(0, geo.index.count, i); m.userData.sewn = true; m.name = m.isOutline ? `${name} (Outline)` : name; if (m.uniforms?.map) { m.uniforms.map.value = m.uniforms.shadeMultiplyTexture.value = map; for (const k of ['rimMultiplyTexture', 'normalMap', 'shadingShiftTexture', 'outlineWidthMultiplyTexture']) if (m.uniforms[k]) m.uniforms[k].value = null; m.normalMap = null; m.uniforms.emissive?.value.set(0, 0, 0); } if (!m.isOutline) m.side = T.DoubleSide; });
  mesh.morphTargetDictionary = undefined; mesh.name = name; like.mesh.parent.add(mesh); mesh.position.copy(like.mesh.position); mesh.quaternion.copy(like.mesh.quaternion); mesh.scale.copy(like.mesh.scale); mesh.updateMatrixWorld(true); mesh.bind(like.skeleton, new T.Matrix4()); mesh.frustumCulled = false; return mesh;
}
/** 그림 이음매에서 갈라진 점들의 면 방향을 하나로 맞춘다. 안 맞추면 옆선에 금이 간다 */
function even(geo) {
  geo.computeVertexNormals(); const p = geo.attributes.position, n = geo.attributes.normal, sum = new Map(), key = (i) => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i), s = sum.get(k) || sum.set(k, new T.Vector3()).get(k); s.x += n.getX(i); s.y += n.getY(i); s.z += n.getZ(i); } for (const s of sum.values()) s.normalize(); for (let i = 0; i < p.count; i++) { const s = sum.get(key(i)); n.setXYZ(i, s.x, s.y, s.z); } return geo;
}

/** 목둘레 끝을 목 살 속으로 조금 넣는다. 떠 있으면 끝을 따라 검은 잔선이 보인다 */
function rim(geo, neck) {
  const p = geo.attributes.position, a = geo.index.array, key = (i) => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`, used = new Map();
  for (let i = 0; i < a.length; i += 3) for (let e = 0; e < 3; e++) { const k = [key(a[i + e]), key(a[i + (e + 1) % 3])].sort().join('|'); used.set(k, (used.get(k) || 0) + 1); }
  const edge = new Set(); for (const [k, n] of used) if (n === 1) k.split('|').forEach((x) => edge.add(x));
  const top = []; for (let i = 0; i < p.count; i++) if (p.getY(i) > neck - 0.07 && Math.abs(p.getX(i)) < 0.1 && edge.has(key(i))) top.push(i); if (!top.length) return;
  const mid = top.reduce((s, i) => s + p.getZ(i), 0) / top.length; for (const i of top) { const x = p.getX(i), z = p.getZ(i) - mid, r = Math.hypot(x, z) || 1, k = 1 - 0.009 / r; p.setXYZ(i, x * k, p.getY(i) - 0.002, mid + z * k); }
}
/** 소매통을 팔에 맞게 줄인다. 넓은 채로 두면 팔을 굽힐 때 소매가 몸통 옷을 뚫고, 소맷부리가 나팔처럼 벌어진다. arm은 어깨, 팔꿈치, 손목 자리 */
function sleeves(geo, arm, k) {
  const p = geo.attributes.position, ax = arm.map((v) => Math.abs(v.x)); for (let i = 0; i < p.count; i++) { const x = Math.abs(p.getX(i)), f = 1 - (1 - k) * S(x, ax[0] + 0.05, ax[0] + 0.15); if (f > 0.999) continue; const a = x < ax[1] ? 0 : 1, t = T.MathUtils.clamp((x - ax[a]) / (ax[a + 1] - ax[a]), 0, 1.2), y = arm[a].y + (arm[a + 1].y - arm[a].y) * t, z = arm[a].z + (arm[a + 1].z - arm[a].z) * t; p.setXYZ(i, p.getX(i), y + (p.getY(i) - y) * f, z + (p.getZ(i) - z) * f); }
}
/** 앉으면 치마가 다리에 붙는 모양. 안 붙이면 치마가 통처럼 떠서 속이 보인다. actor.js가 앉은 만큼 섞는다 */
function slim(geo, hip, mid) {
  const p = geo.attributes.position, to = p.array.slice(); for (let i = 0; i < p.count; i++) { const k = S(hip - p.getY(i), 0.06, 0.24); to[i * 3] = p.getX(i) * (1 - 0.14 * k); to[i * 3 + 2] = mid + (p.getZ(i) - mid) * (1 - (p.getZ(i) < mid ? 0.2 + 0.5 * Math.exp(-((p.getX(i) / 0.035) ** 2)) : 0.6) * k); }
  geo.morphAttributes.position = [new T.BufferAttribute(to, 3)]; geo.morphTargetsRelative = false;
}

// ── 깃. 입힌 옷과 목의 겉면을 재고 그 위에 얹는다. 치수로만 만들면 옷 속을 들락날락해서 끝이 찢어진 종이처럼 보인다 ──
/** 목 가운데 축을 지나는 세로면으로 몸과 옷을 잘라 옆선을 얻는다. 목을 타고 내려오다 옷의 목둘레선에서 옷으로 갈아탄다. a는 0이 앞.
 *  돌려주는 s번째 점은 목둘레선에서 STEP만큼씩 떨어진 자리이고(위가 -), n은 겉면이 보는 쪽이다 */
const STEP = 0.002, UP = 24, DOWN = 34;
function profile(axis, cloth, body, a) {
  const dx = Math.sin(a), dz = -Math.cos(a), v = [0, 1, 2].map(() => new T.Vector3());
  const cut = (g) => { const p = g.attributes.position, ix = g.index.array, out = []; for (let i = 0; i < ix.length; i += 3) { if (Math.abs(p.getY(ix[i]) - axis.y) > 0.16 || Math.hypot(p.getX(ix[i]) - axis.x, p.getZ(ix[i]) - axis.z) > 0.2) continue; v.forEach((q, k) => q.fromBufferAttribute(p, ix[i + k]).sub(axis)); const side = v.map((q) => q.x * dz - q.z * dx), ends = []; for (let k = 0; k < 3; k++) { const m = (k + 1) % 3; if (side[k] > 0 === side[m] > 0) continue; const t = side[k] / (side[k] - side[m]); ends.push({ r: (v[k].x + (v[m].x - v[k].x) * t) * dx + (v[k].z + (v[m].z - v[k].z) * t) * dz, y: v[k].y + (v[m].y - v[k].y) * t, on: [g, ix[i + k], ix[i + m], t] }); } if (ends.length === 2 && ends[0].r > 0 && ends[1].r > 0) out.push(ends); } return out; };
  /** 조각들을 끝에서 끝으로 잇는다 */
  const walk = (list, start) => { const way = [start]; let at = start; for (;;) { let best = null, tight = 3e-5, end = 0; list.forEach((q) => q.used || q.forEach((e, k) => { const d = Math.hypot(e.r - at.r, e.y - at.y); if (d < tight) { tight = d; best = q; end = k; } })); if (!best) return way; best.used = true; at = best[1 - end]; way.push(at); if (way.length > 200) return way; } };
  const C = cut(cloth), B = cut(body), all = C.flat(), free = all.filter((e) => all.filter((o) => Math.hypot(o.r - e.r, o.y - e.y) < 3e-5).length === 1); const near = free.filter((e) => e.y > -0.1 && e.r < 0.12); if (!near.length) return null; const edge = near.reduce((m, e) => (e.r - e.y * 0.3 < m.r - m.y * 0.3 ? e : m)); let down = walk(C, edge); for (let k = 0; k < 5 && Math.hypot(down.at(-1).r - edge.r, down.at(-1).y - edge.y) < 0.06; k++) { const from = down.at(-1), next = free.filter((e) => C.some((q) => !q.used && q.includes(e)) && e.r > from.r - 0.003).sort((x, y) => Math.hypot(x.r - from.r, x.y - from.y) - Math.hypot(y.r - from.r, y.y - from.y))[0]; if (!next || Math.hypot(next.r - from.r, next.y - from.y) > 0.05) break; down = [...down, ...walk(C, next)]; }
  const high = B.flat().filter((e) => e.y > edge.y - 0.004 && e.r < 0.09).sort((m, e) => e.y - m.y), neck = high.filter((e) => e.y > edge.y + 0.004 && e.y < edge.y + 0.075), lay = [];
  for (let y = edge.y + 0.07; y > edge.y + 0.003; y -= 0.003) { const near = neck.reduce((m, e) => (Math.abs(e.y - y) < Math.abs(m.y - y) ? e : m), neck[0]); if (near && lay.at(-1) !== near) lay.push(near); }
  const line = [...lay, ...down], at = [0]; for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i].r - line[i - 1].r, line[i].y - line[i - 1].y)); const zero = at[lay.length], pts = [];
  for (let k = -UP; k <= DOWN; k++) { const s = zero + k * STEP; let i = at.findIndex((q) => q >= s); if (i < 1) i = i < 0 ? line.length - 1 : 1; const t = T.MathUtils.clamp((s - at[i - 1]) / (at[i] - at[i - 1] || 1), 0, 1), p = line[i - 1], q = line[i]; pts.push({ r: p.r + (q.r - p.r) * t, y: p.y + (q.y - p.y) * t, on: (t < 0.5 ? p : q).on }); } return pts;
}
const deg = Math.PI / 180, ease = (v, list) => { for (let i = 1; i < list.length; i++) if (v <= list[i][0]) { const [x0, y0] = list[i - 1], [x1, y1] = list[i]; return y0 + (y1 - y0) * T.MathUtils.clamp((v - x0) / (x1 - x0 || 1), 0, 1); } return list.at(-1)[1]; };
/** 깃 모양. fold는 접힌 자리, end는 깃 끝이 옷 목둘레선에서 겉면을 따라 얼마나 떨어지는지(m, 위가 -). 가운데 앞에서 옆으로 잰 각마다 적는다.
 *  rows는 줄마다 [fold에서 end까지 얼마나 왔나, 겉면에서 뜬 거리(m)] */
const RUFF = {
  rib: { from: 0, fold: [[0, -0.004], [180, -0.007]], end: [[0, 0.011], [180, 0.009]], rows: [[-0.15, 0.0004], [0, 0.0024], [0.2, 0.004], [0.8, 0.004], [1, 0.0026], [1.04, 0.0002]] }, // 니트와 티셔츠의 목둘레 단
  collar: { from: 0.5, fold: [[0, -0.006], [25, -0.009], [70, -0.016], [120, -0.02], [180, -0.021]], end: [[0, 0.001], [4, 0.006], [17, 0.04], [21, 0.042], [30, 0.038], [60, 0.026], [90, 0.02], [180, 0.018]], rows: [[-0.2, 0.0008], [0, 0.0032], [0.08, 0.0066], [0.3, 0.0082], [0.55, 0.008], [0.8, 0.0068], [1, 0.0058], [1.01, 0.001]] },
  under: { from: 0.5, fold: [[0, -0.006], [25, -0.009], [70, -0.016], [120, -0.02], [180, -0.021]], end: [[0, 0.001], [4, 0.006], [17, 0.038], [21, 0.04], [30, 0.034], [42, 0.018], [60, 0.006], [180, 0.002]], rows: [[-0.2, 0.0008], [0, 0.0032], [0.08, 0.0062], [0.3, 0.0074], [0.55, 0.0072], [0.8, 0.006], [1, 0.005], [1.01, 0.001]] }, // 겉깃 밑에 들어가는 셔츠 깃. 겉깃에 덮이는 옆과 뒤는 짧게 끝낸다
  stand: { from: 0, fold: [[0, -0.012], [60, -0.02], [180, -0.022]], end: [[0, 0.04], [45, 0.038], [80, 0.014], [180, 0.007]], rows: [[-0.1, 0.0005], [0, 0.0032], [0.06, 0.0052], [0.3, 0.0052], [0.6, 0.0052], [0.85, 0.005], [1, 0.0042], [1.02, 0.0005]] },
  turtle: { from: 0, fold: [[0, -0.016], [60, -0.026], [180, -0.03]], end: [[0, 0.026], [35, 0.024], [70, 0.01], [180, 0.007]], rows: [[-0.1, 0.0005], [0, 0.0035], [0.07, 0.0072], [0.3, 0.0086], [0.5, 0.0088], [0.75, 0.008], [0.93, 0.0062], [1, 0.004], [1.02, 0.0005]] },
  lapel: { from: 27, fold: [[0, 0.06], [27, 0.057], [34, 0.03], [46, 0.01], [64, -0.002], [100, -0.01], [180, -0.012]], end: [[0, 0.063], [27, 0.0635], [34, 0.061], [46, 0.053], [64, 0.042], [100, 0.036], [180, 0.034]], rows: [[-0.02, 0.0092], [0, 0.0112], [0.1, 0.0132], [0.4, 0.0126], [0.75, 0.0108], [1, 0.0092], [1.02, 0.001]] },
};
/** 깃이 얹힐 겉면을 목둘레 72칸으로 잰다. 한 번 재서 깃과 겉깃이 함께 쓴다 */
function around(axis, cloth, body) {
  const W = 72, rows = Array.from({ length: W }, (_, i) => profile(axis, cloth, body, (i / W) * Math.PI * 2 + 0.0007)); if (rows.filter(Boolean).length < W / 2) return null;
  // 목둘레선이 톱니처럼 튀는 칸은 버리고 양옆에서 잇는다
  const mid = (i, k) => { const list = []; for (let d = -5; d <= 5; d++) { const q = rows[(i + d + W) % W]; if (q) list.push(q[UP][k]); } return list.sort((a, b) => a - b)[list.length >> 1]; }, odd = rows.map((q, i) => !q || Math.hypot(q[UP].r - mid(i, 'r'), q[UP].y - mid(i, 'y')) > 0.005); if (odd.every(Boolean)) return null;
  odd.forEach((bad, i) => { if (!bad) return; let a = 1, b = 1; while (odd[(i - a + W) % W]) a++; while (odd[(i + b) % W]) b++; const L = rows[(i - a + W) % W], R = rows[(i + b) % W], t = a / (a + b); rows[i] = L.map((q, j) => ({ r: q.r + (R[j].r - q.r) * t, y: q.y + (R[j].y - q.y) * t, on: t < 0.5 ? q.on : R[j].on })); });
  for (let k = 0; k < 16; k++) { const was = rows.map((l) => l.map((q) => [q.r, q.y])); rows.forEach((l, i) => l.forEach((q, j) => { const [a, b, u, d] = [was[(i + 1) % W][j], was[(i + W - 1) % W][j], was[i][Math.max(0, j - 1)], was[i][Math.min(l.length - 1, j + 1)]]; q.r = (was[i][j][0] * 2 + a[0] + b[0] + u[0] + d[0]) / 6; q.y = (was[i][j][1] * 2 + a[1] + b[1] + u[1] + d[1]) / 6; })); }
  for (let k = 0; k < 30; k++) { const was = rows.map((l) => l.map((q) => [q.r, q.y])); rows.forEach((l, i) => l.forEach((q, j) => { const a = was[(i + 1) % W][j], b = was[(i + W - 1) % W][j]; q.r = was[i][j][0] / 2 + (a[0] + b[0]) / 4; q.y = was[i][j][1] / 2 + (a[1] + b[1]) / 4; })); } // 목둘레 방향으로 더 고르게. 비스듬히 내려오는 깃 앞선이 물결치지 않게 한다
  for (const l of rows) l.forEach((q, j) => { const p = l[Math.max(0, j - 2)], n = l[Math.min(l.length - 1, j + 2)], x = n.r - p.r, y = n.y - p.y, d = Math.hypot(x, y) || 1; q.nr = -y / d; q.ny = x / d; });
  /** d도 방향으로 목둘레선에서 s만큼 내려가 lift만큼 띄운 자리 */
  return (d, s, lift) => { const x = (d / 360) * W, i = Math.floor(x), fx = x - i, y = T.MathUtils.clamp(s / STEP + UP, 0, UP + DOWN - 0.001), j = Math.floor(y), fy = y - j, L = rows[i % W], R = rows[(i + 1) % W], mix = (k) => (L[j][k] * (1 - fy) + L[j + 1][k] * fy) * (1 - fx) + (R[j][k] * (1 - fy) + R[j + 1][k] * fy) * fx, r = mix('r') + mix('nr') * lift, a = d * deg; return { at: [axis.x + Math.sin(a) * r, axis.y + mix('y') + mix('ny') * lift, axis.z - Math.cos(a) * r], on: [[L[j].on, (1 - fx) * (1 - fy)], [L[j + 1].on, (1 - fx) * fy], [R[j].on, fx * (1 - fy)], [R[j + 1].on, fx * fy]] }; };
}
/** 깃에 입히는 그림. 끝을 따라 바느질 선과 옅은 그늘을 넣어야 같은 색 옷 위에서도 깃 모양이 보인다 */
const hem = (color, kind) => sheet(64, 256, (g) => { g.fillStyle = color; g.fillRect(0, 0, 64, 256); if (kind === 'rib' || kind === 'turtle') { g.fillStyle = 'rgba(20,16,30,.06)'; for (let x = 0; x < 64; x += 2) g.fillRect(x, 0, 1, 256); } const r = g.createLinearGradient(0, 190, 0, 256); r.addColorStop(0, 'rgba(30,22,44,0)'); r.addColorStop(1, 'rgba(30,22,44,.2)'); g.fillStyle = r; g.fillRect(0, 190, 64, 66); if (kind === 'collar' || kind === 'lapel') { g.fillStyle = shade(color, 0.74); g.fillRect(0, 246, 64, 10); } });
function ruff(kind, touch) {
  const { from: gap, fold, end, rows } = RUFF[kind], n = 121, pos = [], uv = [], j = [], w = [], ix = []; let bones = [];
  for (const [k, lift] of rows) for (let c = 0; c < n; c++) {
    const u = c / (n - 1), d = gap + (360 - gap * 2) * (gap ? (u < 0.5 ? 2 * u * u * 0.6 + u * 0.4 : 1 - (2 * (1 - u) * (1 - u) * 0.6 + (1 - u) * 0.4)) : u), a = d > 180 ? 360 - d : d, top = ease(a, fold), { at, on } = touch(d % 360, top + (ease(a, end) - top) * k, lift); pos.push(...at); uv.push(u, T.MathUtils.clamp(k, 0, 1));
    const sum = {}; for (const [[g, p, q, t], share] of on) { const SI = g.attributes.skinIndex.array, SW = g.attributes.skinWeight.array, one = SW instanceof Uint8Array ? 255 : 1; for (let m = 0; m < 4; m++) { sum[SI[p * 4 + m]] = (sum[SI[p * 4 + m]] || 0) + (SW[p * 4 + m] / one) * (1 - t) * share; sum[SI[q * 4 + m]] = (sum[SI[q * 4 + m]] || 0) + (SW[q * 4 + m] / one) * t * share; } } bones.push(sum);
  }
  // 뼈를 따라가는 비율이 칸마다 튀면 고개를 돌리거나 어깨를 움직일 때 깃 끝이 톱니처럼 갈라진다. 이웃끼리 고르게 한다
  for (let k = 0; k < 10; k++) bones = bones.map((own, i) => { const c = i % n, near = [own, own]; if (c) near.push(bones[i - 1]); if (c < n - 1) near.push(bones[i + 1]); if (i >= n) near.push(bones[i - n]); if (i + n < bones.length) near.push(bones[i + n]); const sum = {}; for (const q of near) for (const b in q) sum[b] = (sum[b] || 0) + q[b] / near.length; return sum; });
  for (const sum of bones) { const best = Object.entries(sum).sort((x, y) => y[1] - x[1]).slice(0, 4), all = best.reduce((x, y) => x + y[1], 0) || 1; for (let m = 0; m < 4; m++) { j.push(+(best[m]?.[0] ?? 0)); w.push((best[m]?.[1] ?? 0) / all); } }
  for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < n - 1; c++) { const a = r * n + c; ix.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('skinIndex', new T.BufferAttribute(new Uint8Array(j), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(new Float32Array(w), 4)); g.setIndex(ix); return g;
}

/** 얼굴형을 섞은 만큼 얼굴 점이 움직인 거리. 살이 아닌 눈동자, 눈썹, 머리카락은 가까운 살을 따라 움직인다 */
function mover(box, from, mix) {
  const n = box.faces.n, face = (k) => read(box, Int16Array, box.faces[k], n * 3), base = Float32Array.from(face(from), (v) => v / 1e5), total = Object.values(mix).reduce((a, b) => a + b, 0), to = new Float32Array(n * 3); for (const k in mix) face(k).forEach((v, i) => { to[i] += (v / 1e5) * (mix[k] / total); }); for (let i = 0; i < to.length; i++) to[i] -= base[i];
  const cell = 0.02, grid = new Map(), id = (x, y, z) => ((x + 64) << 14) | ((y + 64) << 7) | (z + 64), c = (v) => Math.floor(v / cell); for (let i = 0; i < n; i++) { const k = id(c(base[i * 3]), c(base[i * 3 + 1]), c(base[i * 3 + 2])); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
  return (x, y, z, wide = 0.006) => {
    let sx = 0, sy = 0, sz = 0, s = 0; if (wide > 0.02) for (let i = 0; i < n; i += 7) { const q = (x - base[i * 3]) ** 2 + (y - base[i * 3 + 1]) ** 2 + (z - base[i * 3 + 2]) ** 2, w = 1 / (q + wide * wide) ** 2; s += w; sx += to[i * 3] * w; sy += to[i * 3 + 1] * w; sz += to[i * 3 + 2] * w; } // 머리카락은 얼굴 전체를 고르게 따라간다. 가까운 칸만 보면 칸이 바뀌는 자리에서 가닥이 꺾인다
    for (let r = 1; r < 7 && !s; r += 2) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let d = -r; d <= r; d++) for (const i of grid.get(id(c(x) + a, c(y) + b, c(z) + d)) || []) { const q = (x - base[i * 3]) ** 2 + (y - base[i * 3 + 1]) ** 2 + (z - base[i * 3 + 2]) ** 2, w = 1 / (q + wide * wide) ** 2; s += w; sx += to[i * 3] * w; sy += to[i * 3 + 1] * w; sz += to[i * 3 + 2] * w; }
    return s ? [sx / s, sy / s, sz / s] : [0, 0, 0];
  };
}

/** 머리를 짧게 친다. cut은 [앞, 옆, 뒤]에서 머리끝이 오는 높이(머리뼈 기준 m). 그 아래 가닥은 끝을 살려 줄인다 */
function clip(pos, head, [front, side, back]) {
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i] - head.x, z = pos[i + 2] - head.z, r = Math.hypot(x, z) || 1, f = -z / r, end = f > 0 ? side + (front - side) * S(f, 0.35, 0.75) : side + (back - side) * S(-f, 0.1, 0.6), y = pos[i + 1] - head.y; if (y >= end + 0.03) continue;
    const under = end + 0.03 - y, k = S(under, 0, 0.12); pos[i + 1] = head.y + end + 0.03 - 0.045 * (1 - Math.exp(-under / 0.045)); const near = 1 - 0.14 * k; pos[i] = head.x + x * near; pos[i + 2] = head.z + z * near;
  }
}

/** 배우를 다른 사람으로 바꾼다. actor.js가 얼굴을 손질하기 전에 부른다. base는 f(여자 샘플)나 m(남자 샘플) */
export async function dress(vrm, look, base) {
  const box = await open(), meshes = [], one = (re) => meshes.find((m) => re.test([].concat(m.material)[0].name)); vrm.scene.traverse((o) => o.isSkinnedMesh && meshes.push(o));
  const skin = one(/_Body_00_SKIN/), gown = one(/CLOTH/), locks = meshes.filter((m) => /HAIR/.test([].concat(m.material)[0].name)), face = one(/_Face_00_SKIN/), rest = (b) => { const v = new T.Vector3(); for (let o = b; o && o !== vrm.scene; o = o.parent) v.add(o.position); return v; };
  const bones = box.bones.map((n) => vrm.scene.getObjectByName(n)), skeleton = new T.Skeleton(bones, bones.map((b) => new T.Matrix4().setPosition(rest(b).negate()))), head = rest(vrm.scene.getObjectByName('J_Bip_C_Head')), like = (mesh) => ({ mesh, skeleton, materials: [].concat(mesh.material) });
  let sag = null; const plain = look.face ? mover(box, base, look.face) : null, move = plain && ((x, y, z, w) => { const d = plain(x, y, z, w); if (sag) sag(x, y, z, d); return d; }), build = shape(look.build, (n) => rest(vrm.scene.getObjectByName(n)).y), pile = [];
  if (move && look.years >= 0.5) { // 나이 든 얼굴. 주름만 그리면 젊은 얼굴에 낙서한 것 같아서, 볼을 꺼뜨리고 턱선 살을 늘어뜨리고 턱을 뭉툭하게 한다
    const p = face.geometry.attributes.position, g = face.geometry, all = g.index, k = look.years, near = (v, c, r) => Math.exp(-(((v - c) / r) ** 2)); let chin = 9; for (let i = g.drawRange.start, e = g.drawRange.count === Infinity ? all.count : g.drawRange.start + g.drawRange.count; i < e; i++) { const n = all.getX(i); chin = Math.min(chin, p.getY(n) - head.y + plain(p.getX(n) - head.x, p.getY(n) - head.y, p.getZ(n) - head.z, 0.0015)[1]); }
    sag = (x, y, z, d) => { const X = x + d[0], Y = y + d[1] - chin, Z = z + d[2], front = S(-Z, 0.02, 0.05); if (Y > 0.1 || !front) return; const side = Math.sign(X) || 1, a = Math.abs(X), jowl = near(a, 0.046, 0.02) * near(Y, 0.03, 0.017) * front * k, hollow = near(a, 0.056, 0.014) * near(Y, 0.062, 0.016) * front * k, tip = near(a, 0, 0.018) * near(Y, 0, 0.016) * front * k, wide = near(a, 0.022, 0.014) * near(Y, 0.008, 0.013) * front * k; d[0] += side * (jowl * 0.0062 - hollow * 0.0042 + wide * 0.005); d[1] += -jowl * 0.0052 + tip * 0.005; d[2] += hollow * 0.0022; };
  }
  if (move) { const p = face.geometry.attributes.position, was = p.array.slice(); for (let i = 0; i < p.count; i++) { const d = move(was[i * 3] - head.x, was[i * 3 + 1] - head.y, was[i * 3 + 2] - head.z, 0.0015); p.setXYZ(i, was[i * 3] + d[0], was[i * 3 + 1] + d[1], was[i * 3 + 2] + d[2]); } p.needsUpdate = true; }
  const high = (n) => rest(vrm.scene.getObjectByName(n)).y;
  const make = (part, own) => {
    const g = new T.BufferGeometry(), n = part.n, pos = own || metres(box, part[base], n); for (let i = 0; i < n; i++) { const p = build(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); pos.set(p, i * 3); }
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('uv', new T.BufferAttribute(read(box, Float32Array, (base === 'm' && part.uvm) || part.uv, n * 2).slice(), 2)); g.setIndex(new T.BufferAttribute(read(box, Uint16Array, part.i, part.tris * 3).slice(), 1));
    if (part.j !== undefined) { g.setAttribute('skinIndex', new T.BufferAttribute(read(box, Uint8Array, part.j, n * 4).slice(), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(read(box, Uint8Array, part.w, n * 4).slice(), 4, true)); } return g;
  };
  if (look.wear) {
    const hide = new Uint8Array(box.parts.body.n), worn = []; pile.push(...meshes.filter((m) => m === skin || /CLOTH/.test([].concat(m.material)[0].name)));
    for (const [name, o] of Object.entries(look.wear)) {
      if (RUFF[name]) continue; const part = box.parts[name], map = part.tex ? dye(await picture(name), o.color) : { slacks: trousers }[name]?.(o) || (part.uvm === undefined && !PLAIN.includes(name) ? drape(o, name) : fabric(PLAIN.includes(name) ? { ...o, fold: 0, trim: null, cuff: o.color } : o));
      const g = make(part), over = ['jacket', 'knit', 'tee', 'shirt'].find((k) => look.wear[k] && !look.wear[k].tuck), y = read(box, Int16Array, part.f, part.n * 3);
      // 겹쳐 입은 옷의 안쪽은 지운다. 남겨 두면 배가 나오거나 몸을 굽힐 때 속옷이 겉옷을 뚫고 나온다
      if (over && ['slacks', 'shorts', 'cargo', 'skirt', 'mini', 'long'].includes(name)) keep(g, (i) => y[i * 3 + 1] / 15000 < 0.862); if (look.wear[name].tuck) keep(g, (i) => y[i * 3 + 1] / 15000 > 0.955 || Math.abs(y[i * 3]) / 15000 > 0.2);
      if (over && ['slacks', 'shorts', 'cargo'].includes(name)) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = S(y[i * 3 + 1] / 15000, 0.74, 0.8) * 0.1; p.setXYZ(i, p.getX(i) * (1 - k), p.getY(i), p.getZ(i) * (1 - k * 1.6)); } }
      if (['jacket', 'knit', 'shirt'].includes(name)) sleeves(g, ['UpperArm', 'LowerArm', 'Hand'].map((n) => rest(vrm.scene.getObjectByName(`J_Bip_L_${n}`))), [o.trim].flat().includes('vest') ? 0.7 : name === 'shirt' ? 0.9 : 0.8);
      if (name === 'knit') rim(g, high('J_Bip_C_Neck'));
      if (name === 'skirt' || name === 'mini') slim(g, high('J_Bip_C_Hips'), rest(vrm.scene.getObjectByName('J_Bip_L_UpperLeg')).z);
      if (['jacket', 'knit', 'tee', 'shirt'].includes(name)) worn.push(g); sew(vrm, `N00_${name}_CLOTH`, even(g), map, like(gown)).userData.flat = PLAIN.includes(name); if (part.cover !== undefined) read(box, Uint8Array, part.cover, Math.ceil(hide.length / 8)).forEach((b, i) => { for (let k = 0; k < 8; k++) if (b & (1 << k)) hide[i * 8 + k] = 1; });
    }
    const body = make(box.parts.body), p = body.attributes.position, uv = body.attributes.uv, ix = [...body.index.array].reduce((out, v, i, all) => { if (i % 3 === 2 && !(hide[all[i - 2]] && hide[all[i - 1]] && hide[v])) out.push(all[i - 2], all[i - 1], v); return out; }, []), full = body.clone(); body.setIndex(ix);
    if (move) for (let i = 0; i < p.count; i++) { const y = p.getY(i) - head.y; if (y < -0.05) continue; const d = move(p.getX(i) - head.x, y, p.getZ(i) - head.z, 0.0015), k = S(y, -0.05, -0.02); p.setXYZ(i, p.getX(i) + d[0] * k, p.getY(i) + d[1] * k, p.getZ(i) + d[2] * k); }
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 2 - 1);
    const nape = high('J_Bip_C_Neck') + 0.042; let z0 = 9, z1 = -9; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - nape) < 0.012 && Math.abs(p.getX(i)) < 0.05) { z0 = Math.min(z0, p.getZ(i)); z1 = Math.max(z1, p.getZ(i)); } const throat = new T.Vector3(0, nape, (z0 + z1) / 2); const ruffs = Object.keys(look.wear).filter((k) => RUFF[k]); if (look.wear.knit && !ruffs.length) ruffs.push('rib'); const touch = worn.length && ruffs.length && around(throat, worn[0], full); if (touch) for (const name of ruffs) { const o = look.wear[name] || { color: [look.wear.knit.trim].flat().includes('cardigan') ? look.wear.knit.inner || '#efe9dd' : shade(look.wear.knit.color, 0.86) }; sew(vrm, `N00_${name}_CLOTH`, even(ruff(name === 'collar' && look.wear.lapel ? 'under' : name, touch)), hem(o.color, name), like(gown)); }
    const im = await picture('skin'), map = sheet(1024, 1024, (g) => { g.drawImage(im, 0, 0, 1024, 1024); g.fillStyle = shade(look.hair?.color || '#2a1a14', 0.7); g.beginPath(); g.ellipse(512, 906, 128, 118, 0, 0, 7); g.fill(); });
    sew(vrm, 'N00_000_00_Body_00_SKIN', even(body), map, like(skin));
  }
  for (const kind of [look.hair?.kind, look.hair?.bangs].filter(Boolean)) {
    const part = box.parts[kind], n = part.n, pos = metres(box, part.h, n), fit = mover(box, part.face, look.face || { [base]: 1 }), at = box.bones.indexOf('J_Bip_C_Head'), chest = box.bones.indexOf('J_Bip_C_UpperChest'), j = new Uint8Array(n * 4), w = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const y = pos[i * 3 + 1], d = fit(pos[i * 3], Math.max(y, 0), pos[i * 3 + 2], 0.03), k = 0.75 * S(-y, 0.04, 0.26); pos[i * 3] += d[0] + head.x; pos[i * 3 + 1] += d[1] + head.y; pos[i * 3 + 2] += d[2] + head.z; j.set([at, chest, 0, 0], i * 4); w.set([1 - k, k, 0, 0], i * 4); }
    if (look.hair.cut) clip(pos, head, look.hair.cut);
    if (look.cap) { const y = pos.slice(); const cut = head.y + (look.cap.kind ? 0.118 : 0.122); for (let i = 0; i < n; i++) if (y[i * 3 + 1] > cut) { pos[i * 3] = head.x + (pos[i * 3] - head.x) * 0.6; pos[i * 3 + 1] = cut; pos[i * 3 + 2] = head.z + (pos[i * 3 + 2] - head.z) * 0.6; } } // 모자에 눌린 머리
    const g = make(part, pos); g.setAttribute('skinIndex', new T.BufferAttribute(j, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(w, 4)); sew(vrm, 'N00_000_Hair_00_HAIR', even(g), dye(await picture(part.tex), look.hair.color), like(locks[0])); if (kind === look.hair.kind) pile.push(...locks);
  }
  for (const m of pile) { m.removeFromParent(); m.geometry.dispose(); }
  if (look.hair?.color || look.eye || look.years || look.beard) paintFace([one(/_Face_00_SKIN/), one(/EyeIris/), one(/FaceMouth/), one(/EyeHighlight/)], { ...look, manly: look.manly ?? (base === 'm' ? ((look.years || 0) >= 0.1 ? 1 : 0.4) : 0) });
  return vrm;
}
/** 체형. belly는 배, wide는 살집(1이 보통) */
function shape({ belly = 0, wide = 1 } = {}, high) {
  const waist = high('J_Bip_C_Spine'), neck = high('J_Bip_C_Neck'), hip = high('J_Bip_C_Hips');
  return (x, y, z) => { if (Math.abs(x) > 0.24 || y > neck) return [x, y, z]; const k = S(neck - y, 0, 0.16) * (0.35 + 0.65 * S(y, hip - 0.35, hip - 0.05)) * (1 - S(Math.abs(x), 0.15, 0.24)), b = belly * Math.exp(-(((y - waist - 0.03) / (y < waist + 0.03 ? 0.27 : 0.13)) ** 2)); return [x * (1 + (wide - 1) * k + b * 0.9), y, z * (1 + (wide - 1) * k) - Math.max(0, -z + 0.03) * b * 2.6 ]; };
}

/** 바탕 그림을 바로 읽을 수 있는 캔버스에 한 번만 옮겨 둔다 */
const plains = new WeakMap(), plain = (im) => { if (!plains.has(im)) plains.set(im, sheet(im.width, im.height, (g) => { g.drawImage(im, 0, 0); g.getImageData(0, 0, 1, 1); }).image); return plains.get(im); };
function paintFace(list, { hair, eye, years = 0, beard = 0, manly = 0 }) {
  const map = list[0].material[0]?.uniforms.map.value || [].concat(list[0].material)[0].uniforms.map.value, im = map.image, tint = (h) => new T.Color(h).getRGB({}, T.SRGBColorSpace);
  const next = sheet(im.width, im.height, (g) => {
    g.drawImage(plain(im), 0, 0); const W = im.width, zone = (x, y, w, h, f) => { const d = g.getImageData(x * W, y * W, w * W, h * W), a = d.data; for (let i = 0; i < a.length; i += 4) f(a, i, (i / 4) % d.width / W, Math.floor(i / 4 / d.width) / W); g.putImageData(d, x * W, y * W); };
    if (hair?.color) { const c = tint(hair.color); zone(0, 0, 0.5, 0.31, (a, i) => { const l = (a[i] + a[i + 1] + a[i + 2]) / 3, k = 1 - S(l, 95, 150); if (k) ['r', 'g', 'b'].forEach((n, j) => { a[i + j] = a[i + j] * (1 - k) + c[n] * 255 * 0.72 * k; }); }); const b = tint(hair.brow || (new T.Color(hair.color).r > 0.25 && years > 0.5 ? '#857b74' : shade(hair.color, 0.75))); zone(0.5, 0.15, 0.5, 0.09, (a, i) => ['r', 'g', 'b'].forEach((n, j) => { a[i + j] = a[i + j] * 0.25 + b[n] * 255 * 0.75; })); }
    if (manly) { // 남자 눈매. 눈꼬리로 뻗은 속눈썹과 분홍 눈두덩을 지우고 눈썹을 굵게 한다
      zone(0.54, 0.625, 0.42, 0.075, (a, i, u, v) => { const x = Math.abs(u + 0.54 - 0.75), y = v + 0.625, wing = S(x, 0.186 - 0.02 * manly, 0.192 - 0.012 * manly), low = S(y, 0.6795, 0.683) * manly, fold = (1 - S(y, 0.652, 0.655)) * manly * 0.7; a[i + 3] *= 1 - Math.max(wing * Math.min(1, manly * 1.5), low, fold); });
      const [r0, g0, b0] = g.getImageData(0.25 * W, 0.2 * W, 1, 1).data; zone(0.09, 0.2, 0.32, 0.105, (a, i, u, v) => { const x = Math.abs(u + 0.09 - 0.25), y = v + 0.2, d = Math.hypot((x - 0.085) / 0.075, (y - 0.262) / 0.045), red = S(a[i] - a[i + 2], -20, 6), k = a[i + 3] > 250 ? (1 - S(d, 0.75, 1)) * manly * 0.8 * (a[i] > 90 ? 1 : 0) * red : 0; [r0, g0, b0].forEach((c, j) => { a[i + j] += (c - a[i + j]) * k; }); });
    }
    const bold = Math.max(manly, years > 0.5 ? 0.55 : 0); if (bold) { const t = Math.round(0.0045 * bold * W), brow = document.createElement('canvas'); brow.width = 0.5 * W; brow.height = 0.09 * W; brow.getContext('2d').drawImage(g.canvas, 0.5 * W, 0.15 * W, 0.5 * W, 0.09 * W, 0, 0, 0.5 * W, 0.09 * W); for (let k = -t; k <= t; k += 2) g.drawImage(brow, 0.5 * W, 0.15 * W + k); }
    // 나이. 0이면 없고 1이면 노인이다. 이마, 눈가, 팔자 주름과 눈 밑 그늘을 옅게 그린다
    const near = (xs, ys, m) => { const x = Math.min(...xs) - m, y = Math.min(...ys) - m; g.beginPath(); g.rect(Math.floor(x * W), Math.floor(y * W), Math.ceil((Math.max(...xs) + m - x) * W) + 1, Math.ceil((Math.max(...ys) + m - y) * W) + 1); g.clip(); }; // 번지는 붓은 그림 전체를 다시 칠하므로 닿는 자리만 잘라 놓고 쓴다
    const both = (blur, color, w, pts) => { for (const s of [1, -1]) { g.save(); near(pts.map(([x]) => 0.25 + x * s), pts.map(([, y]) => y), (blur * 3 + w) / 2048); g.filter = `blur(${blur * W / 2048}px)`; g.strokeStyle = color; g.lineWidth = w * W / 2048; g.lineCap = 'round'; g.beginPath(); pts.forEach(([x, y], i) => (i ? 0 : g.moveTo((0.25 + x * s) * W, y * W))); g.quadraticCurveTo((0.25 + pts[1][0] * s) * W, pts[1][1] * W, (0.25 + pts[2][0] * s) * W, pts[2][1] * W); g.stroke(); g.restore(); } };
    if (years) { const c = (a) => `rgba(146,84,66,${a * years})`; both(3, c(0.42), 5, [[0.024, 0.341], [0.043, 0.352], [0.055, 0.380]]); both(3, c(0.5), 5, [[0.046, 0.301], [0.075, 0.314], [0.1, 0.302]]); both(8, c(0.2), 15, [[0.05, 0.31], [0.075, 0.325], [0.1, 0.312]]); for (const y of [0.262, 0.277, 0.291]) both(1.8, c(0.5), 3.5, [[0.123, y + (y - 0.277) * 0.2], [0.133, y], [0.145, y + (y - 0.277) * 0.9]]); if (years > 0.5) for (const y of [0.168, 0.188]) both(2.2, c(0.42), 4, [[0, y], [0.045, y - 0.006], [0.085, y + 0.004]]); both(4, c(0.36), 7, [[0.036, 0.402], [0.043, 0.415], [0.04, 0.425]]); }
    if (beard) { g.save(); near([0.175, 0.325], [0.4, 0.448], 0.055); g.filter = `blur(${34 * W / 2048}px)`; g.fillStyle = `rgba(70,64,72,${beard * 0.3})`; g.beginPath(); g.ellipse(0.25 * W, 0.424 * W, 0.075 * W, 0.024 * W, 0, 0, 7); g.fill(); g.restore(); }
    if (eye) { const c = tint(eye); zone(0, 0.78, 0.5, 0.18, (a, i) => { const l = (a[i] * 0.3 + a[i + 1] * 0.55 + a[i + 2] * 0.15) / 120; ['r', 'g', 'b'].forEach((n, j) => { a[i + j] = Math.min(255, c[n] * 255 * l * 0.85 + a[i + j] * 0.15); }); }); }
  });
  for (const k of ['wrapS', 'wrapT', 'channel']) next[k] = map[k]; for (const m of list) for (const q of [].concat(m.material)) if (q.uniforms?.map) for (const k of ['map', 'shadeMultiplyTexture']) if (q.uniforms[k]?.value) q.uniforms[k].value = next;
}

/** 안경과 모자. 얼굴을 다 손질한 뒤에 머리뼈에 붙인다 */
export function trinkets(actor, look) {
  const head = actor.vrm.humanoid.getRawBoneNode('head'), eyes = actor.irises, at = new T.Vector3(), front = Math.sign(eyes[0].z) || 1, skin = actor.skins.find((m) => /_Face_00_SKIN/.test([].concat(m.material)[0].name)); for (let o = head; o && o !== actor.root; o = o.parent) at.add(o.position);
  const put = (geo, color, more = {}) => { const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color, roughness: 0.6, ...more })); m.castShadow = true; m.frustumCulled = false; head.add(m); return m; }, spot = (x, y, z) => new T.Vector3(x, y, z).sub(at);
  if (look.glasses) {
    const p = skin.geometry.attributes.position; let z = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.075 && Math.abs(p.getX(i)) > 0.02 && Math.abs(p.getY(i) - eyes[0].y) < 0.022) z = Math.max(z, p.getZ(i) * front); z = (z + 0.006) * front;
    const y = eyes[0].y - 0.003, w = 0.027, h = 0.0225, rod = (a, b) => put(new T.TubeGeometry(new T.LineCurve3(a, b), 1, 0.0011, 6), look.glasses, { metalness: 0.3 });
    for (const e of eyes) { const s = Math.sign(e.x), c = new T.EllipseCurve(0, 0, w, h, 0, Math.PI * 2), pts = c.getPoints(36).slice(0, -1).map((q) => { const k = 0.004; return spot(e.x + s * 0.002 + T.MathUtils.clamp(q.x * 1.12, -w + k * 0.4, w - k * 0.4), y + T.MathUtils.clamp(q.y * 1.12, -h, h), z - front * Math.max(0, (e.x * s + q.x * s - 0.03)) * 0.28); }); put(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 60, 0.0012, 6, true), look.glasses, { metalness: 0.3 }); rod(spot(e.x + s * 0.027, y + 0.006, z - front * 0.006), spot(s * 0.088, y + 0.004, 0)); }
    rod(spot(-0.013, y + 0.004, z), spot(0.013, y + 0.004, z));
  }
  if (look.cap) {
    const c = spot(0, at.y + (look.cap.kind ? 0.098 : 0.112), at.z + 0.002 * -front), group = new T.Group(); group.position.copy(c); group.rotation.x = -front * 0.10; head.add(group); const add = (geo, color) => { const m = put(geo, color, { side: T.DoubleSide, roughness: 0.85 }); group.add(m); return m; }, police = look.cap.kind === 'police';
    const dome = add(new T.SphereGeometry(look.cap.kind ? 0.118 : 0.112, 36, 16, 0, Math.PI * 2, 0, Math.PI / 2), look.cap.color); dome.scale.set(1, police ? 0.62 : 0.84, 1.14); if (police) { const top = add(new T.CylinderGeometry(0.142, 0.119, 0.035, 40), look.cap.color); top.position.y = 0.055; top.scale.z = 1.08; const lid = add(new T.SphereGeometry(0.142, 40, 8, 0, Math.PI * 2, 0, Math.PI / 2), look.cap.color); lid.scale.set(1, 0.16, 1.08); lid.position.y = 0.072; const badge = add(new T.CircleGeometry(0.014, 6), '#d6b254'); badge.position.set(0, 0.045, front * 0.140); badge.rotation.y = front < 0 ? Math.PI : 0; }
    if (police) { const band = add(new T.CylinderGeometry(0.1185, 0.1185, 0.022, 40, 1, true), '#14182a'); band.scale.z = 1.12; band.position.y = 0.008; }
    const g = new T.BufferGeometry(), v = [], ix = []; for (let i = 0; i <= 24; i++) { const a = (i / 24 - 0.5) * (police ? 2.1 : 1.75), r = 0.115 + (police ? 0.045 : 0.085) * Math.max(0, Math.cos((a / (police ? 2.1 : 1.75)) * Math.PI)) ** 0.6; v.push(Math.sin(a) * (police ? 0.116 : 0.111), 0, front * Math.cos(a) * (police ? 0.129 : 0.126), Math.sin(a) * 0.116 * (r / 0.115) ** 0.35, -0.018 - (police ? 0 : 0.03) * Math.max(0, Math.cos(a)) - 0.012 * (Math.sin(a) ** 2), front * Math.cos(a) * r * 1.12); if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); } g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); add(g, police ? '#14182a' : look.cap.brim || look.cap.color);
  }
}
