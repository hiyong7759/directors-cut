// 머리카락을 가닥 다발로 키운다. 공개 자료의 머리 모양은 덩어리로 보여서 앞머리와 웨이브를 만들 수 없다
import * as THREE from 'three';

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const clampTo = (v, m) => Math.min(m - 0.001, Math.max(0, v));
const mix = (a, b, t) => a + (b - a) * t;

// 머리가 나는 자리. 좌표는 기본 얼굴 기준이고 1이 10cm다
const line = [[6.9, 0.56], [7.2, 0.62], [7.45, 0.74], [7.74, 0.9], [7.93, 1.02], [8.07, 1.3]];
const edge = (y) => { if (y >= 8.07) return 9; for (let i = 1; i < line.length; i++) if (y <= line[i][0]) return mix(line[i - 1][1], line[i][1], Math.max(0, (y - line[i - 1][0]) / (line[i][0] - line[i - 1][0]))); return 9; };
export function scalp(x, y, z) {
  const a = Math.abs(x); if (y < 6.45) return 0;
  if (a > 0.76 && y < 7.52 && z > -0.2) return 0; // 귀
  const low = z > 0.45 ? 6.95 : z > -0.05 ? 7.5 - (0.45 - z) * 1.2 : mix(6.9, 6.45, smooth(-0.05, -0.35, z));
  return smooth(low, low + 0.12, y) * smooth(edge(y) + 0.02, edge(y) - 0.1, z);
}

/** 모양마다 다른 값. 길이와 굵기는 10cm 단위. gap은 이마가 드러나는 폭의 절반 */
export const STYLES = {
  'm-lock': { name: '가닥 가르마', part: -0.02, front: 0, side: 0.12, back: -0.32, slope: 0, lift: 0.3, mess: 0.3, wave: 0.09, gap: 0.27, locks: 150, per: 16, traced: 'hair-lock' },
  'm-comma': { name: '쉼표 앞머리', part: -0.06, front: 0.0, side: 0.2, back: -0.3, slope: -0.12, lift: 0.36, mess: 0.34, wave: 0.1, gap: 0.27, locks: 190, per: 17 },
  'm-down': { name: '내린 앞머리', part: 0.06, front: -0.02, side: 0.05, back: 0.1, slope: 0, lift: 0.27, mess: 0.24, wave: 0.04, gap: 0.03, locks: 300, per: 8 },
  'm-part': { name: '가르마 머리', part: 0.0, front: -0.16, side: 0, back: -0.2, slope: -0.25, lift: 0.36, mess: 0.24, wave: 0.08, gap: 0.34, locks: 300, per: 8 },
  'm-messy': { name: '흐트러진 머리', part: -0.12, front: -0.12, side: -0.15, back: -0.8, slope: -0.1, lift: 0.4, mess: 0.5, wave: 0.13, gap: 0.12, locks: 280, per: 8 },
  'm-up': { name: '넘긴 머리', part: -0.32, front: 0.1, side: 0.15, back: 0.2, slope: 0, lift: 0.3, mess: 0.16, wave: 0.04, gap: 0, up: 1, locks: 300, per: 8 },
  'w-wave': { name: '긴 웨이브', long: 1, part: 0.1, len: 5.0, lift: 0.24, mess: 0.1, wave: 0.17, coil: 1.5, locks: 220, per: 10 },
  'w-bangs': { name: '시스루 앞머리 긴 머리', long: 1, part: 0.02, len: 4.8, lift: 0.22, mess: 0.08, wave: 0.1, coil: 1.7, bangs: 1, locks: 220, per: 10 },
  'w-straight': { name: '긴 생머리', long: 1, part: 0.0, len: 5.4, lift: 0.18, mess: 0.05, wave: 0.03, coil: 2, locks: 220, per: 10 },
  'w-side': { name: '옆 가르마 웨이브', long: 1, part: 0.3, len: 4.4, lift: 0.3, mess: 0.13, wave: 0.2, coil: 1.35, locks: 220, per: 10 },
  'w-mid': { name: '어깨 길이', long: 1, part: 0.08, len: 2.7, lift: 0.24, mess: 0.1, wave: 0.08, coil: 1.3, bangs: 0.7, locks: 220, per: 10 },
};

export function field(P, base) {
  const C = [0, 0, 0]; let n = 0; // 머리뼈 가운데
  for (let i = 0; i < 13380; i++) if (scalp(base[i * 3], base[i * 3 + 1], base[i * 3 + 2]) > 0.5) { C[1] += P[i * 3 + 1]; C[2] += P[i * 3 + 2]; n++; } C[1] = C[1] / n - 0.42; C[2] = C[2] / n + 0.12;
  const A = 72, E = 36, ball = new Float32Array(A * E), Y = 70, tube = new Float32Array(A * Y), y0 = C[1] - 7, zc = C[2] - 0.35;
  for (let i = 0; i < 13380; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    const ear = Math.abs(base[i * 3]) > 0.77 && base[i * 3 + 1] < 7.55 && base[i * 3 + 1] > 6.6; if (ear) continue;
    if (base[i * 3 + 1] > 5.9) { const dx = x, dy = y - C[1], dz = z - C[2], r = Math.hypot(dx, dy, dz), a = Math.floor((Math.atan2(dx, dz) / Math.PI / 2 + 0.5) * A) % A, e = Math.min(E - 1, Math.floor(Math.acos(dy / r) / Math.PI * E)); ball[e * A + a] = Math.max(ball[e * A + a], r); }
    else if (Math.abs(base[i * 3]) < 2.1) { const k = Math.floor((y - y0) / 0.1); if (k < 0 || k >= Y) continue; const r = Math.hypot(x, z - zc), a = Math.floor((Math.atan2(x, z - zc) / Math.PI / 2 + 0.5) * A) % A; tube[k * A + a] = Math.max(tube[k * A + a], r); }
  }
  const soften = (m, H, k) => { for (let t = 0; t < k; t++) { const s = m.slice(); for (let j = 0; j < H; j++) for (let i = 0; i < A; i++) { let v = 0, w = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = s[Math.min(H - 1, Math.max(0, j + b)) * A + (i + a + A) % A]; if (q) { v += q; w++; } } const at = j * A + i; m[at] = Math.max(s[at], w ? v / w : 0); } } };
  soften(ball, E, 3); soften(tube, Y, 3);
  const at = (m, H, a, h) => { const fa = a * A - 0.5 + A, fh = Math.min(H - 1.001, Math.max(0, h * H - 0.5)), i = Math.floor(fa), j = Math.floor(fh), u = fa - i, v = fh - j, g = (q, w) => m[w * A + q % A]; return mix(mix(g(i, j), g(i + 1, j), u), mix(g(i, j + 1), g(i + 1, j + 1), u), v); };
  let wide = 0, top = 0, chin = 99; for (let i = 0; i < 13380; i++) { const y = base[i * 3 + 1], z = base[i * 3 + 2], x = base[i * 3]; if (z > 0.68 && y > 6.9 && y < 7.3) wide = Math.max(wide, P[i * 3]); if (Math.abs(x) < 0.06 && z > 0.9) { if (y > 7.85 && y < 7.98) top = Math.max(top, P[i * 3 + 1]); if (y > 6.1 && y < 6.3) chin = Math.min(chin, P[i * 3 + 1]); } }
  // 눈썹, 귀, 목덜미 높이. 짧은 머리는 길이가 아니라 이 높이에 맞춰 끝난다. 길이로 끊으면 지붕처럼 층이 진다
  const level = (f) => { let v = 0, n = 0; for (let i = 0; i < 13380; i++) if (f(Math.abs(base[i * 3]), base[i * 3 + 1], base[i * 3 + 2])) { v += P[i * 3 + 1]; n++; } return n ? v / n : C[1] - 1; };
  const hem = { front: level((x, y, z) => z > 1.1 && x < 0.5 && y > 7.4 && y < 7.52), side: level((x, y, z) => x > 0.8 && y > 7.0 && y < 7.4 && z > -0.2 && z < 0.4), back: level((x, y, z) => z < 0.1 && x < 0.4 && y > 6.35 && y < 6.65) };
  const mid = mix(chin, top, 0.4);
  return { C, zc, hem, wide, mid, high: top - mid, head: (x, y, z) => { const r = Math.hypot(x, y - C[1], z - C[2]) || 1; return at(ball, E, Math.atan2(x, z - C[2]) / Math.PI / 2 + 0.5, Math.acos((y - C[1]) / r) / Math.PI); }, body: (x, y, z) => (y < y0 + 6.9 ? at(tube, Y, Math.atan2(x, z - zc) / Math.PI / 2 + 0.5, (y - y0) / 7) : 0) };
}

/** 실제로 가닥을 키워 그릴 수 있는 모양으로 만든다 */
export function growHair(P, body, style, seedFn, bones, traced, bare) {
  const S = { face: 0.66, ...STYLES[style] }, r = seedFn, F0 = bare?.F || field(P, body.pos), F = bare ? { ...F0, head: (x, y, z) => F0.head(x, y, z) + bare.V.extra([x, y, z]) * 0.92 } : F0, C = F.C, B = body.pos, tris = [], area = []; let sum = 0;
  for (let t = 0; t < body.tri.length; t += 3) {
    const v = [0, 1, 2].map((k) => body.vert[body.tri[t + k]] * 3), c = [0, 1, 2].map((k) => (B[v[0] + k] + B[v[1] + k] + B[v[2] + k]) / 3), w = scalp(...c); if (w < 0.3) continue;
    const u = [0, 1, 2].map((k) => P[v[1] + k] - P[v[0] + k]), q = [0, 1, 2].map((k) => P[v[2] + k] - P[v[0] + k]), a = Math.hypot(u[1] * q[2] - u[2] * q[1], u[2] * q[0] - u[0] * q[2], u[0] * q[1] - u[1] * q[0]);
    sum += a * w * (c[2] > 0.8 || c[1] > 8.1 ? 1.7 : 1); tris.push(v); area.push(sum);
  }
  const root = () => { const g = r() * sum; let lo = 0, hi = area.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (area[m] < g) lo = m + 1; else hi = m; } let a = r(), b = r(); if (a + b > 1) { a = 1 - a; b = 1 - b; } const v = tris[lo], pick = (M) => [0, 1, 2].map((k) => M[v[0] + k] * (1 - a - b) + M[v[1] + k] * a + M[v[2] + k] * b); return { p: pick(P), b: pick(B) }; };

  const SEG = S.long ? 26 : 16;
  // 머리와 어깨 속으로 들어가지 않게 밖으로 민다
  const push = (p, m) => {
    const dy = p[1] - C[1];
    if (dy > -1.15) { const d = Math.hypot(p[0], dy, p[2] - C[2]) || 1, R = F.head(...p) + m; if (d < R) { const k = R / d; p[0] *= k; p[1] = C[1] + dy * k; p[2] = C[2] + (p[2] - C[2]) * k; } }
    const R = F.body(...p); if (R && dy < -1.0) { const d = Math.hypot(p[0], p[2] - F.zc) || 1, need = R + 0.16 + m * 0.5; if (d < need) { const k = need / d; p[0] *= k; p[2] = F.zc + (p[2] - F.zc) * k; } }
  };
  const march = (o, kind) => {
    const [bx, by, bz] = o.b, top = smooth(7.75, 8.25, by), front = smooth(0.55, 1.05, bz) * smooth(7.6, 7.9, by), side = bx - S.part + (r() - 0.5) * 0.12 > 0 ? 1 : -1, sx = Math.sign(bx) || 1, mess = () => (r() - 0.5) * 2 * S.mess;
    const path = [o.p.slice()], n = [o.p[0], o.p[1] - C[1], o.p[2] - C[2]], nl = Math.hypot(...n); for (let k = 0; k < 3; k++) n[k] /= nl;
    const back = smooth(0.3, -0.25, bz); let hem = -99; const bang = kind === 'bang', layer = r() * 0.9; let len, d, fall, lift, curl = S.wave;
    if (S.long) {
      len = bang ? 0.86 + r() * 0.2 : S.len * (0.84 + r() * 0.2) - (8.4 - by) * 0.75;
      d = bang ? [(bx - S.part) * 1.1 + mess(), 0.1, 1] : [side * (0.9 + 0.2 * top) * (top + 0.25) + sx * 0.3, 0.1 * top, front * 0.35 - 0.12 - (bz < 0.2 ? 0.5 : 0)];
      fall = bang ? 2.4 : 4.2; lift = bang ? 0.1 : S.lift * (0.5 + 0.7 * top);
    } else {
      len = 2.3; hem = r() ** 2 * 0.3 + (r() < 0.12 ? 0.25 : 0);
      const go = S.up ? [side * 0.35, 0.1, -1] : [side * 0.55 + (bx - S.part) * 0.6, 0, 1], away = [bx * 1.2, -0.2, -1], down = [0, -1, S.up ? -0.5 : 0.12 - back * 0.5], f = Math.max(top, front);
      d = [0, 1, 2].map((k) => mix(down[k], mix(go[k], away[k], back), f) + mess() * (k === 1 ? 0.3 : 1)); fall = S.up ? 2.2 : 3.6; lift = S.lift * mix(0.32, 1, f) * mix(0.55, 1, smooth(0, 0.4, Math.abs(bx - S.part))) * (S.up ? 0.6 + 0.6 * front : 1);
    }
    // 뿌리에서 서지 않고 두피를 따라 눕는다
    const dn = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; for (let k = 0; k < 3; k++) d[k] += n[k] * (-dn + (S.up && front > 0.3 ? 0.7 : 0.1)); let l = Math.hypot(...d); d = d.map((v) => v / l);
    const ds = len / SEG, ph = r() * 6.28, amp = curl * (0.6 + r() * 0.7), bend = mess() * 0.9, p = o.p.slice(), toFront = S.long && (bz > 0.12 + (r() - 0.5) * 0.25), rest = S.long ? 0.97 + r() ** 2 * 0.3 : 0.9 + r() * 0.3;
    for (let i = 1; i <= SEG; i++) {
      const s = i / SEG, dy = p[1] - C[1]; d[1] -= fall * ds * (0.55 + s * 1.6); d[0] += bend * ds;
      if (S.long && dy < -0.8 && !bang) { const want = toFront ? [Math.sign(p[0] || sx) * 0.74, 1.15] : [Math.sign(p[0] || sx) * 0.5, -1.1], k = 0.75 * ds; d[0] += (want[0] - p[0]) * k; d[2] += (want[1] + F.zc - p[2]) * k; }
      l = Math.hypot(...d); d = d.map((v) => v / l); const was = p.slice(); for (let k = 0; k < 3; k++) p[k] += d[k] * ds;
      const gapTo = (0.03 + layer * lift * (S.long ? 1 : mix(0.35, traced ? 1.4 : 1, smooth(C[1] + (traced ? 0.25 : -0.1), C[1] + 0.8, p[1])))) * smooth(0, 0.35, s) + 0.012; push(p, gapTo);
      // 머리통에서 너무 뜬 올은 다시 당겨 붙인다
      if (!bang && p[1] > C[1] - 1.05 && (S.long || p[2] < C[2] + 0.75 || p[1] > C[1] + 0.45)) { const D = Math.hypot(p[0], p[1] - C[1], p[2] - C[2]), R = F.head(...p) + gapTo + 0.02; if (D > R) { const k = 1 - (1 - R / D) * 0.4; p[0] *= k; p[1] = C[1] + (p[1] - C[1]) * k; p[2] = C[2] + (p[2] - C[2]) * k; } }
      // 긴 머리는 볼 옆으로 흐르고, 짧은 앞머리는 가르마 양쪽으로 갈라진다
      const fy = (p[1] - F.mid) / F.high;
      if (!bang && p[2] > C[2] + 0.15 && fy > -1.7 && fy < 1) { const h = (p[1] - F.hem.front) / (F.mid + F.high - F.hem.front), w = S.long ? F.wide * rest * (fy > 0 ? Math.sqrt(1 - fy ** 4) : 1) : S.gap * rest * (0.5 + 0.6 * Math.sin(Math.PI * Math.min(1, Math.max(0, h * 0.9 + 0.1)))) * smooth(1.12, 0.9, h), m = S.long ? 0 : S.part * 0.8, q = p[0] - m; if (Math.abs(q) < w) p[0] += (side * w - q) * 0.45; }
      const e = p.map((v, k) => v - was[k]); l = Math.hypot(...e) || 1; d = d.map((v, k) => v * 0.55 + e[k] / l * 0.45);
      const q = p.slice(); if (S.long && !bang) { const w = amp * smooth(0.28, 0.7, s), a = ph + s * len * 6.28 / S.coil; q[0] += Math.cos(a) * w * 0.8; q[2] += Math.sin(a) * w; } else { q[0] += Math.sin(ph + s * 3.4) * amp * s; q[1] += Math.cos(ph) * amp * s * 0.3; }
      path.push(q);
      if (hem > -9 && i > 3) { const fz = smooth(C[2] + 0.35, C[2] + 0.85, p[2]), bk = smooth(C[2] - 0.1, C[2] - 0.6, p[2]), y = mix(mix(F.hem.side + S.side, F.hem.front + S.front + Math.abs(p[0]) * S.slope, fz), F.hem.back + S.back, bk); if (p[1] < y + hem) break; }
    }
    if (path.length <= SEG) { const m = path.length - 1; return Array.from({ length: SEG + 1 }, (_, i) => { const f = i / SEG * m, a = Math.min(m - 1, Math.floor(f)); return [0, 1, 2].map((k) => mix(path[a][k], path[a + 1][k], f - a)); }); }
    return path;
  };

  const cards = [], guides = []; const add = (path, w, shade, col, puff, root) => cards.push({ path, w, shade, col, puff, root });
  // 앞머리는 따라 그린 가닥 사이를 메워 만들고, 안 보이는 뒷머리만 규칙으로 키운다
  if (traced && !bare) for (const set of [traced.right, traced.left]) {
    const last = set.length - 1, tips = [0.4, 1, 1.75, 2.5, 3.1]; for (let a = 3.6; a < last; a += 0.3 + r() * 0.14) tips.push(a); // 끝은 몇 갈래로 모이고 뿌리 쪽은 고르게 퍼진다
    const at = (l, b, g, c) => mix(set[l][b][c], set[l][b + 1][c], g), spot = (a, w) => { const k = Math.min(last - 1, Math.floor(a)), b = Math.min(set[0].length - 2, Math.floor(w)); return [0, 1, 2, 3].map((c) => mix(at(k, b, w - b, c), at(k + 1, b, w - b, c), a - k)); };
    tips.forEach((tip, n) => {
      const next = tips[n + 1] ?? last, prev = tips[n - 1] ?? 0, many = tip < 3.4 ? 5 : 11, tone = 0.6 + r() * 1.0, reach = tip < 3.4 ? 0.9 + r() * 0.1 : 0.92 + r() * 0.12, bow = (r() - 0.5) * 0.1;
      for (let i = 0; i < many; i++) {
        const from = mix((prev + tip) / 2, (next + tip) / 2, r()), deep = r(), ph = r() * 6.28, cut = reach * (tip < 3.4 ? 0.97 + r() * 0.03 : 0.9 + r() * 0.1), way = tip + (r() - 0.5) * (tip < 3.4 ? 0.1 : 0.2), path = [];
        for (let j = 0; j <= SEG; j++) {
          const s = j / SEG, w = Math.min(1, s * cut) * (set[0].length - 1), v = spot(clampTo(mix(from, way, smooth(0.25, 1, s)), last), w), l = Math.hypot(v[0], v[1], v[2]), d = [v[0] / l, v[1] / l, v[2] / l];
          const R = F.head(C[0] + d[0], C[1] + d[1], C[2] + d[2]) + Math.max(mix(0.02, 0.08, smooth(0.8, 0.97, d[1])), Math.min(v[3], mix(0.55, 0.22, smooth(0.62, 1, d[1]))) * mix(1, 0.4 + 0.7 * deep, smooth(0, 0.3, s) * (1 - 0.6 * smooth(0.7, 1, s)))), p = [C[0] + d[0] * R, C[1] + d[1] * R, C[2] + d[2] * R]; p[0] += bow * Math.sin(Math.PI * s) + Math.sin(ph + s * 5) * 0.018 * s; path.push(p);
        }
        guides.push({ traced: 1, thin: tip < 3.4, tone: tone * (0.85 + r() * 0.3), path });
      }
    });
    // 이마 경계에서 올라가다 넘어가는 머리. 없으면 이마 위에 맨살이 띠처럼 보인다
    const sgn = set === traced.right ? -1 : 1; for (let i = 0, n = 0; n < 60 && i < 9000; i++) {
      const o = root(); if (o.b[2] < 0.7 || (o.b[0] - S.part) * sgn < 0 || o.b[1] > 8.2 || scalp(...o.b) > 0.97) continue; n++; const a = clampTo(0.4 + Math.abs(o.b[0] - S.part) * 6 + r() * 1.2, last), nx = [o.p[0], o.p[1] - C[1], o.p[2] - C[2]], nl = Math.hypot(...nx), path = [], rise = 0.2 + r() * 0.12, end = 0.6 + r() * 0.35;
      for (let j = 0; j <= SEG; j++) { const s = j / SEG, w = mix(0.16, end, s) * (set[0].length - 1), v = spot(a, w), l = Math.hypot(v[0], v[1], v[2]), d = [v[0] / l, v[1] / l, v[2] / l], R = F.head(C[0] + d[0], C[1] + d[1], C[2] + d[2]) + v[3] * 0.7, h = smooth(0.02, 0.5, s), up = Math.min(1, s * 3.5); path.push([0, 1, 2].map((c) => mix(o.p[c] + nx[c] / nl * (0.015 + 0.06 * up) + (c === 1 ? rise * up : 0), C[c] + d[c] * R, h))); }
      guides.push({ traced: 1, thin: 1, few: 1, tone: 0.6 + r() * 0.5, path });
    }
  }
  for (let i = 0; i < S.locks; i++) { let o = root(); if (traced) while (o.b[2] > 0.42) o = root(); guides.push({ o, path: march(o) }); }
  if (traced) for (const g of guides) if (g.traced) for (let i = 0; i < (g.few ? 5 : g.thin ? 10 : 16); i++) {
    const wide = g.few ? 0.05 : g.thin ? 0.05 : 0.1, fly = r() < 0.05, o = [r() - 0.5, r() - 0.5, r() - 0.5].map((v) => v * 2 * wide), end = [r() - 0.5, r() - 0.5, r() - 0.5].map((v) => v * (fly ? 0.25 : g.thin ? 0.02 : 0.045)), cut = 0.86 + 0.14 * r() ** 0.6, n = SEG;
    add(g.path.map((_, k) => { const x = k * cut, a = Math.floor(x), f = x - a, s = k / n, b = Math.min(n, a + 1), q = [0, 1, 2].map((c) => mix(g.path[a][c], g.path[b][c], f) + o[c] * Math.sin(Math.PI * Math.min(1, 0.12 + s * 0.88)) + end[c] * s * s); push(q, 0.015); return q; }), fly ? 0.025 : (g.thin ? 0.05 : 0.075) * (0.6 + r() * 0.7), g.tone * (0.88 + r() * 0.24), g.few ? 2 : Math.floor(r() * 4), o, g.few);
  }
  for (const g of guides) if (!g.traced) add(g.path, S.long ? 0.3 : 0.2, 0.95 + r() * 0.1, Math.floor(r() * 2));
  for (let i = 0; i < S.locks * S.per; i++) {
    let o = root(); if (traced) while (o.b[2] > 0.42) o = root(); let best = null, bd = 9; for (const g of guides) { if (g.traced) continue; const same = !S.long || (g.o.b[0] - S.part) * (o.b[0] - S.part) > 0 || o.b[2] < -0.1 ? 0 : 1, d = Math.hypot(g.o.b[0] - o.b[0], g.o.b[1] - o.b[1], g.o.b[2] - o.b[2]) + same; if (d < bd) { bd = d; best = g; } }
    const off = o.p.map((v, k) => v - best.o.p[k]), tight = S.long ? 0.35 + r() * 0.4 : r() < 0.12 ? 0.2 : 0.72 + r() * 0.24, j = [r() - 0.5, r() - 0.5, r() - 0.5].map((v) => v * (S.long ? 0.16 : 0.09)), cut = 0.82 + r() * 0.18, n = best.path.length - 1;
    const path = best.path.map((_, k) => { const f = k * cut, a = Math.floor(f), t = f - a, A = best.path[a], Bq = best.path[Math.min(n, a + 1)], s = k / n; const q = [0, 1, 2].map((c) => mix(A[c], Bq[c], t) + off[c] * (1 - tight * smooth(0, 0.9, s)) + j[c] * s); if (k) push(q, 0.03 + r() * 0.01); return q; });
    add(path, (S.long ? 0.2 : 0.13) * (0.6 + r() * 0.7), 0.55 + r() ** 2 * 1.1, Math.floor(r() * 4));
  }
  if (S.bangs) for (let i = 0, k = 0; k < 90 * S.bangs && i < 9000; i++) { const o = root(); if (o.b[2] < 0.98 || Math.abs(o.b[0]) > 0.42 || o.b[1] < 7.95) continue; k++; add(march(o, 'bang'), 0.05 + r() * 0.05, 0.9 + r() * 0.2, 2 + Math.floor(r() * 2)); }
  // 이마 경계의 잔머리
  for (let i = 0, k = 0; k < 160 && i < 9000; i++) { const o = root(); if (traced || o.b[2] < 0.62 || scalp(...o.b) > 0.85) continue; k++; const p = march(o), q = p.map((_, j) => { const f = j * (S.long ? 0.3 : 0.55), a = Math.floor(f); return [0, 1, 2].map((c) => mix(p[a][c], p[Math.min(p.length - 1, a + 1)][c], f - a)); }); add(q, 0.06, 1, 3); }

  if (bare) { const kept = cards.splice(0); for (const c of kept) { const p = bare.trim(c.path); if (p) cards.push({ ...c, path: p }); } }
  // 목 옆으로 삐져나온 다발은 버린다
  if (!S.long) for (let i = cards.length - 1; i >= 0; i--) if (cards[i].path.some((p) => p[1] < C[1] - 0.8 && Math.abs(p[0]) > 0.7)) cards.splice(i, 1);
  const n = cards.length * (SEG + 1) * 2, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), tan = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), idx = new Uint32Array(cards.length * SEG * 6);
  const hb = bones.head, nb = bones.neck, sb = bones.spine, neckY = C[1] - 1.35; let v = 0, q = 0;
  for (const c of cards) {
    const { path } = c, tilt = (r() - 0.5) * 0.7, flip = r() < 0.5;
    for (let i = 0; i <= SEG; i++, v += 2) {
      const p = path[i], a = path[Math.max(0, i - 1)], b = path[Math.min(SEG, i + 1)], s = i / SEG, t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), low = p[1] < C[1] - 0.9, o = new THREE.Vector3(p[0], low ? 0.15 : p[1] - C[1], p[2] - (low ? F.zc : C[2])).normalize();
      const side = new THREE.Vector3().crossVectors(t, o).normalize().applyAxisAngle(t, tilt), N = o.clone().add(c.puff ? new THREE.Vector3(...c.puff).multiplyScalar(5) : new THREE.Vector3()), _ = N.addScaledVector(t, -N.dot(t)).normalize(), w = c.w * 0.5 * (c.root ? 0.1 + 0.9 * smooth(0, 0.45, s) : 0.55 + 0.45 * smooth(0, 0.15, s)) * (1 - 0.8 * smooth(0.45, 1, s)), dark = c.shade * mix(0.72, 1, smooth(0, 0.3, s));
      const fall = smooth(neckY + 0.3, neckY - 1.1, p[1]);
      for (let k = 0; k < 2; k++) { const g = v + k, d = k ? 1 : -1; pos.set([(p[0] + side.x * w * d) * 0.1, (p[1] + side.y * w * d) * 0.1, (p[2] + side.z * w * d) * 0.1], g * 3); nor.set([N.x + side.x * d * 0.15, N.y + side.y * d * 0.15, N.z + side.z * d * 0.15], g * 3); tan.set([t.x, t.y, t.z], g * 3); uv.set([(c.col + (k === +flip ? 0.03 : 0.97)) / 4, s], g * 2); col.set([dark, dark, dark], g * 3); si.set([hb, nb, sb, 0], g * 4); sw.set([Math.round((1 - fall) * 255), Math.round(fall * 90), Math.round(fall * 165), 0], g * 4); }
      if (i < SEG) { idx.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], q); q += 6; }
    }
  }
  const g = new THREE.BufferGeometry(); for (const [k, a, s, z] of [['position', pos, 3], ['normal', nor, 3], ['strand', tan, 3], ['uv', uv, 2], ['color', col, 3], ['skinIndex', si, 4], ['skinWeight', sw, 4, true]]) g.setAttribute(k, new THREE.BufferAttribute(a, s, z)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}

// 다발 하나에 그려 넣는 가는 올. 왼쪽 두 칸은 빽빽하고 오른쪽 두 칸은 성글다
let sheet;
export function strandSheet(rand) {
  if (sheet) return sheet; const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d');
  for (let k = 0; k < 4; k++) { const n = [150, 105, 46, 22][k]; for (let i = 0; i < n; i++) {
    const u = 0.5 + (rand() - 0.5) * 0.9, a = (k + u) * 256, len = 1024 * (0.6 + 0.4 * rand() ** 0.6), b = 45 + 210 * rand() ** 1.5 | 0, mid = (k + 0.5) * 256; x.strokeStyle = `rgb(${b},${b},${b})`; x.lineWidth = 2.2 + rand() * 3.6;
    const way = rand() * 6, am = rand() * 10; const w0 = x.lineWidth, spot = (s) => [mix(a, mid + (a - mid) * 0.72, s) + Math.sin(way + s * 4) * am * s, s * len]; for (let j = Math.floor(rand() * 2.4); j < 24; j++) { x.lineWidth = w0 * (j > 14 ? 1 - (j - 14) * 0.08 : 1); x.beginPath(); x.moveTo(...spot(j / 24)); x.lineTo(...spot((j + 1.1) / 24)); x.stroke(); }
  } }
  // 올 사이 빈자리도 중간 밝기로 채워 두어야 멀리서 검은 테가 안 생긴다
  const im = x.getImageData(0, 0, 1024, 1024); for (let i = 0; i < im.data.length; i += 4) if (im.data[i + 3] < 40) im.data[i] = im.data[i + 1] = im.data[i + 2] = 95; 
  sheet = new THREE.DataTexture(new Uint8Array(im.data.buffer), 1024, 1024); sheet.flipY = false; sheet.colorSpace = THREE.SRGBColorSpace; sheet.minFilter = THREE.LinearMipmapLinearFilter; sheet.magFilter = THREE.LinearFilter; sheet.generateMipmaps = true; sheet.anisotropy = 8; sheet.needsUpdate = true; return sheet;
}
/** 머릿결은 올을 따라 길게 빛난다. 둥근 표면용 광택을 올 방향 광택으로 바꾼다 */
export function hairMaterial(color, soft, rand) {
  const m = new THREE.MeshStandardMaterial({ map: strandSheet(rand), color, vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, envMapIntensity: 0.6, ...(soft ? { transparent: true, depthWrite: false, alphaTest: 0.04 } : { alphaTest: 0.45, alphaToCoverage: true }) });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 strand; varying vec3 vStrand;').replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nvec3 st = strand;\n#ifdef USE_SKINNING\nst = ( skinMatrix * vec4( st, 0.0 ) ).xyz;\n#endif\nvStrand = normalMatrix * st;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vStrand;').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;')
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', `
        vec3 H = normalize( directLight.direction + geometryViewDir ), T1 = normalize( normalize( vStrand ) + geometryNormal * 0.12 ), T2 = normalize( normalize( vStrand ) - geometryNormal * 0.1 );
        float a1 = dot( T1, H ), a2 = dot( T2, H ), up = smoothstep( -0.7, 0.7, dot( geometryNormal, directLight.direction ) );
        reflectedLight.directSpecular += directLight.color * up * ( 0.05 * pow( max( 0.0, 1.0 - a1 * a1 ), 50.0 ) * ( 0.4 + 6.0 * material.diffuseColor.r ) + material.diffuseColor * ( 0.55 * pow( max( 0.0, 1.0 - a2 * a2 ), 8.0 ) + 1.0 * ( 1.0 - 0.45 * a2 * a2 ) ) );`).replace('reflectedLight.directDiffuse += irradiance *', 'reflectedLight.directDiffuse += directLight.color * ( 0.55 + 0.45 * dot( geometryNormal, directLight.direction ) ) *'));
  };
  return m;
}
