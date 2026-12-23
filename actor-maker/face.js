// 얼굴 위에 눈썹, 눈매, 입술, 볼을 그린다. 원본 피부 그림은 얼굴이 작아 가까이 찍으면 눈가와 눈썹이 뭉개진다
// 좌표는 기본 얼굴을 정면에서 본 자리다. 점에 붙어 있어 얼굴을 바꾸면 그림도 따라 움직인다. 1이 10cm
export const AREA = { x: -0.9, y: 5.9, w: 1.8, h: 2.8 };
const PX = 640;

export function drawFace(canvas, a, lids, rand) {
  canvas.width = AREA.w * PX; canvas.height = AREA.h * PX; const c = canvas.getContext('2d'); c.setTransform(PX, 0, 0, -PX, -AREA.x * PX, (AREA.y + AREA.h) * PX); c.lineCap = c.lineJoin = 'round';
  const soft = (r) => { c.filter = r ? `blur(${r * PX}px)` : 'none'; };
  const curve = (pts) => { c.beginPath(); c.moveTo(...pts[0]); for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(...pts[i], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); c.lineTo(...pts.at(-1)); };
  const stroke = (pts, w, color, alpha, blur) => { soft(blur); c.globalAlpha = alpha; c.strokeStyle = color; c.lineWidth = w; curve(pts); c.stroke(); };
  const spot = (x, y, rx, ry, color, alpha, turn = 0) => { soft(0); c.save(); c.translate(x, y); c.rotate(turn); c.scale(rx, ry); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, color); g.addColorStop(0.45, `${color}99`); g.addColorStop(1, `${color}00`); c.globalAlpha = alpha; c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore(); };
  const lift = (pts, d) => pts.map(([x, y], i) => [x, y + d * Math.sin(Math.PI * (0.12 + 0.82 * i / (pts.length - 1)))]);
  const brow = a.browColor || '#2a211d';
  // 콧대와 콧방울 옆 그늘, 콧등 빛
  for (const s of [-1, 1]) { spot(s * 0.14, 7.38, 0.08, 0.09, '#9c716b', 0.22 * a.contour); spot(s * 0.2, 6.85, 0.05, 0.07, '#a06a64', 0.2); spot(s * 0.62, 6.62, 0.2, 0.4, '#a07a72', 0.12 * a.contour, s * 0.35); }
  spot(0, 7.12, 0.04, 0.3, '#ffffff', 0.2 * a.glow); spot(0, 6.95, 0.06, 0.05, '#ffffff', 0.2 * a.glow); spot(0, 6.8, 0.045, 0.05, '#ffffff', 0.16 * a.glow); spot(0, 6.3, 0.12, 0.08, '#ffffff', 0.12 * a.glow);
  for (const s of [-1, 1]) {
    spot(s * 0.42, 6.98, 0.3, 0.2, a.blushColor, 0.6 * a.blush, s * 0.35);
    const up = lids.up.map(([x, y]) => [x * s, y]), low = lids.low.map(([x, y]) => [x * s, y]), n = up.length, end = up[n - 1];
    // 눈두덩 색과 그늘
    spot(s * 0.32, 7.36, 0.2, 0.1, a.shadowColor, 0.75 * a.shadow, s * 0.05); spot(s * 0.43, 7.3, 0.11, 0.085, a.shadowColor, 0.7 * a.shadow, 0); spot(s * 0.34, 7.2, 0.17, 0.06, a.shadowColor, 0.55 * a.shadow);
    // 눈밑 도톰한 살은 밝은 띠와 그 아래 옅은 선으로 보인다
    stroke(lift(low, -0.022).slice(1, -1), 0.024, '#fff3ee', 0.3 * a.aegyo, 0.012); stroke(lift(low, -0.048).slice(1, -1), 0.011, '#8d5f5a', 0.4 * a.aegyo, 0.012);
    // 쌍꺼풀 선
    if (a.fold) { const f = lift(up, 0.036 + 0.014 * a.fold); f[n - 1] = [end[0] + s * 0.02, end[1] + 0.03]; stroke(f, 0.011, '#5d3a35', 0.65 * Math.min(1, a.fold * 1.6), 0.006); stroke(f.map(([x, y]) => [x, y + 0.012]), 0.03, '#7d5650', 0.25 * a.fold, 0.012); }
    // 속눈썹 뿌리와 눈꼬리 선
    const tail = [end[0] + s * 0.035 * a.liner, end[1] + 0.012 * a.liner];
    stroke([...up, tail], 0.022, '#1c1210', 0.55 + 0.4 * a.liner, 0.005); stroke([...up.slice(Math.floor(n * 0.55)), tail], 0.022, '#140d0c', 0.7 * a.liner, 0.004);
    stroke(low, 0.009, '#4a2c28', 0.42 + 0.2 * a.liner, 0.006); stroke(low.slice(Math.floor(n * 0.5)), 0.013, '#3a211e', 0.45 * a.liner, 0.009);
    if (a.browStyle) {
      const B = { 일자: [[0.13, 7.465], [0.3, 7.475], [0.44, 7.47], [0.57, 7.43]], 둥근: [[0.125, 7.45], [0.29, 7.515], [0.46, 7.515], [0.61, 7.42]], 각진: [[0.12, 7.43], [0.32, 7.505], [0.47, 7.54], [0.64, 7.43]] }[a.browStyle], at = (t) => { const k = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]; return [0, 1].map((q) => B.reduce((v, p, i) => v + p[q] * k[i], 0)); };
      const thick = 0.075 * a.browThick, under = Array.from({ length: 12 }, (_, i) => at(0.04 + i / 11 * 0.92).map((v, q) => (q ? v : v * s)));
      for (let i = 0; i < 11; i++) stroke([under[i], under[i + 1]], thick * (0.75 + 0.35 * Math.sin(i / 11 * 2.4)) * (i > 7 ? 1 - (i - 7) * 0.2 : 1), brow, Math.min(0.9, 0.34 * a.browDark), 0.017);
      for (let i = 0; i < 210; i++) { const t = rand() ** 0.9, [x, y] = at(t), w = thick * (0.45 + 0.5 * Math.sin(Math.min(1, t * 1.25) * 2.2)) * (t > 0.7 ? 1 - (t - 0.7) * 2.4 : 1), o = rand() - 0.5, len = 0.05 + rand() * 0.03, tilt = 1.15 * (1 - t) ** 1.6 - o * 1.1 - t * 0.25; const p = [x, y + o * w], q = [x + Math.cos(tilt) * len, p[1] + Math.sin(tilt) * len * 0.55]; stroke([[p[0] * s, p[1]], [q[0] * s, q[1]]], 0.0052, brow, Math.min(1, (0.2 + rand() * 0.3) * a.browDark), 0.0015); }
    }
    for (let i = 0; i < 110 * a.freckle; i++) spot(s * rand() * 0.6, 7.02 + (rand() - 0.5) * 0.36, 0.012, 0.011, '#8f5a40', 0.25 + rand() * 0.4);
  }
  // 입술 사이 그늘과 입가
  stroke([[-0.26, 6.6], [-0.12, 6.618], [0, 6.607], [0.12, 6.618], [0.26, 6.6]], 0.03, '#3f1a1c', 0.8, 0.009); for (const s of [-1, 1]) spot(s * 0.275, 6.6, 0.03, 0.025, '#7b4c48', 0.3); for (const s of [-1, 1]) spot(s * 0.08, 6.843, 0.034, 0.02, '#2a1413', 1, s * 0.3); spot(0, 6.455, 0.15, 0.045, '#8a5a54', 0.32);
  c.filter = 'none'; c.globalAlpha = 1;
}
