// 저녁 식탁이 있는 집. 자리와 크기는 촬영 세트 시안(mockup/shooting-set)과 같아서 거기 카메라를 그대로 쓸 수 있다.
// 왼쪽 벽은 부엌, 오른쪽 벽은 책장, 정면은 창과 서랍장, 카메라 뒤쪽은 현관으로 나가는 문이다. 배우 얼굴 뒤에 무엇이 걸리는지로 나눴다
import * as T from 'three';
import { Kit, box, can, ball, lathe, paint, strokes, toon, contact, rnd } from './kit.js';

export const TABLE = 0.74, SEATS = { 지은: [-0.92, 0, Math.PI / 2], 민호: [0.92, 0, -Math.PI / 2], 서윤: [0.05, -0.68, 0] };
const WOOD = '#a8744c', DARK = '#6b4632', CREAM = '#efe3cd', SAGE = '#8fa593', HALF = Math.PI / 2;

const planks = (base, gap) => paint(1024, 1024, (g, w, h) => {
  for (let i = 0; i < 8; i++) { const cut = rnd(0.2, 0.8) * h; for (const [a, b] of [[0, cut], [cut, h]]) { g.fillStyle = base[Math.floor(rnd(0, base.length))]; g.fillRect(i * 128, a, 128, b - a); g.save(); g.beginPath(); g.rect(i * 128, a, 128, b - a); g.clip(); g.translate(i * 128, a); strokes(g, 128, b - a, ['#5a3220', '#f3c795', '#7b4a2e'], 46, 420, 5, 0.17, true); g.restore(); g.fillStyle = gap; g.fillRect(i * 128, b - 3, 128, 3); } g.fillStyle = gap; g.fillRect(i * 128, 0, 3, h); g.fillStyle = 'rgba(255,225,180,.25)'; g.fillRect(i * 128 + 3, 0, 3, h); }
});
const grain = (base) => paint(512, 512, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); strokes(g, w, h, ['#4d2a1a', '#ffd9a8', '#7a4a30'], 150, 460, 7, 0.13); for (let i = 0; i < 5; i++) { g.strokeStyle = 'rgba(80,42,24,.16)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, i * 110 + 20); g.bezierCurveTo(170, i * 110 - 20, 330, i * 110 + 70, 512, i * 110 + 20); g.stroke(); } });
/** 벽지. 위 모서리와 양옆이 조금 짙어야 방이 상자처럼 보이지 않는다 */
const paper = (base, w) => paint(1024, 512, (g, W, H) => {
  g.fillStyle = base; g.fillRect(0, 0, W, H); strokes(g, W, H, ['#ffffff', '#c7a67e', '#b9b7a0'], 420, 90, 26, 0.07, true);
  g.fillStyle = 'rgba(150,115,80,.06)'; for (let x = 0; x < W; x += 1024 / (w * 9)) g.fillRect(x, 0, 2, H);
  for (const [a, b, c, d] of [[0, 0, 0, 120], [0, H, 0, H - 70]]) { const s = g.createLinearGradient(a, b, c, d); s.addColorStop(0, 'rgba(104,66,52,.34)'); s.addColorStop(1, 'rgba(104,66,52,0)'); g.fillStyle = s; g.fillRect(0, 0, W, H); }
  for (const [a, b] of [[0, 130], [W, W - 130]]) { const s = g.createLinearGradient(a, 0, b, 0); s.addColorStop(0, 'rgba(104,66,52,.36)'); s.addColorStop(1, 'rgba(104,66,52,0)'); g.fillStyle = s; g.fillRect(0, 0, W, H); }
});
const tiles = () => paint(1024, 256, (g, W, H) => { g.fillStyle = '#c9c4b4'; g.fillRect(0, 0, W, H); for (let r = 0; r < 5; r++) for (let c = -1; c < 13; c++) { const x = c * 82 + (r % 2) * 41, y = r * 52; g.fillStyle = ['#f3efe2', '#ece8da', '#e5e6da', '#f7f2e6'][Math.floor(rnd(0, 4))]; g.fillRect(x, y, 79, 49); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x + 4, y + 4, 60, 4); g.fillStyle = 'rgba(120,110,90,.13)'; g.fillRect(x, y + 41, 79, 8); } });

/** 창밖. 시간마다 하늘과 불 켜진 집이 다르다 */
function outside(sky, far, near, lit, extra) {
  return paint(1024, 720, (g, W, H) => {
    const s = g.createLinearGradient(0, 0, 0, H * 0.85); sky.forEach((c, i) => s.addColorStop(i / (sky.length - 1), c)); g.fillStyle = s; g.fillRect(0, 0, W, H); extra?.(g, W, H);
    const block = (x, y, w, color, cols, on) => {
      g.fillStyle = color; g.fillRect(x, y, w, H); g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x, y, w * 0.3, H); g.fillStyle = color; g.fillRect(x + w * 0.4, y - 22, w * 0.2, 24);
      const cw = w / cols; for (let r = 0; y + 26 + r * 34 < H; r++) for (let c = 0; c < cols; c++) { const k = rnd(); g.fillStyle = k < on ? lit[Math.floor(rnd(0, lit.length))] : 'rgba(20,26,48,.28)'; g.globalAlpha = k < on ? rnd(0.65, 1) : 1; g.fillRect(x + c * cw + cw * 0.18, y + 26 + r * 34, cw * 0.64, 17); g.globalAlpha = 1; }
    };
    for (const [x, y, w] of [[-20, 330, 150], [170, 270, 120], [330, 350, 170], [560, 250, 130], [730, 320, 150], [910, 280, 140]]) block(x, y, w, far, 6, lit.on * 0.8);
    for (const [x, y, w] of [[60, 420, 210], [420, 390, 190], [700, 450, 240]]) block(x, y, w, near, 6, lit.on);
    g.fillStyle = 'rgba(28,44,40,.75)'; for (let i = 0; i < 30; i++) { g.beginPath(); g.arc(i * 37, H - 6 + rnd(-10, 10), rnd(24, 48), 0, 7); g.fill(); }
  });
}
const warmLit = Object.assign(['#ffd98a', '#ffe9b8', '#ffc06a', '#e8f2ff'], { on: 0.42 });
const cloud = (g, x, y, k, c) => { g.save(); g.filter = 'blur(5px)'; g.fillStyle = c; for (const [a, b, r] of [[0, 0, 40], [48, -20, 52], [104, -6, 44], [150, 8, 30], [60, 14, 48]]) { g.beginPath(); g.ellipse(x + a * k, y + b * k, r * k * 1.25, r * k * 0.7, 0, 0, 7); g.fill(); } g.restore(); };
const VIEWS = {
  evening: () => outside(['#27315f', '#5c4f86', '#c2708a', '#ffb27a'], '#5a4c78', '#3a3459', warmLit, (g) => { cloud(g, 120, 150, 1.2, 'rgba(240,150,150,.45)'); cloud(g, 640, 210, 1.5, 'rgba(255,176,140,.5)'); }),
  day: () => outside(['#5fb0e8', '#a5d8f2', '#e9f6f4'], '#c3cfd8', '#e0dcd0', Object.assign(['#8fb4cc'], { on: 0.9 }), (g) => { cloud(g, 90, 160, 1.7, 'rgba(255,255,255,.95)'); cloud(g, 600, 110, 2, 'rgba(255,255,255,.9)'); }),
  night: () => outside(['#070d24', '#101c40', '#24365f'], '#16203f', '#0c1430', Object.assign(['#ffd98a', '#ffc06a', '#cfe2ff'], { on: 0.14 }), (g) => { g.fillStyle = '#fff'; for (let i = 0; i < 50; i++) { g.globalAlpha = rnd(0.2, 0.8); g.fillRect(rnd(0, 1024), rnd(0, 280), 2, 2); } g.globalAlpha = 1; g.save(); g.shadowColor = '#cfe0ff'; g.shadowBlur = 50; g.fillStyle = '#f4f3e2'; g.beginPath(); g.arc(300, 120, 34, 0, 7); g.fill(); g.restore(); }),
};

/** 서윤이 그린 그림. 아빠만 작다 (대본의 가족 그림과 같은 버릇) */
const drawing = (kind) => paint(300, 220, (g) => {
  g.fillStyle = '#fbf8ee'; g.fillRect(0, 0, 300, 220); g.lineCap = 'round'; g.lineWidth = 6;
  if (kind === 'house') { g.fillStyle = '#e98a6a'; g.beginPath(); g.moveTo(60, 100); g.lineTo(130, 45); g.lineTo(200, 100); g.fill(); g.fillStyle = '#f5cf6a'; g.fillRect(76, 100, 108, 80); g.fillStyle = '#6fa3d2'; g.fillRect(92, 116, 30, 28); g.fillStyle = '#8a5a3c'; g.fillRect(142, 130, 26, 50); g.strokeStyle = '#6cab62'; g.lineWidth = 14; g.beginPath(); g.moveTo(16, 192); g.lineTo(284, 190); g.stroke(); g.fillStyle = '#e8b52e'; g.beginPath(); g.arc(252, 44, 24, 0, 7); g.fill(); }
  else { const man = (x, r, c) => { g.strokeStyle = c; g.beginPath(); g.arc(x, 74, r, 0, 7); g.moveTo(x, 74 + r); g.lineTo(x, 150); g.lineTo(x - 16, 188); g.moveTo(x, 150); g.lineTo(x + 16, 188); g.moveTo(x - 26, 122); g.lineTo(x + 26, 122); g.stroke(); }; man(72, 28, '#c2453a'); man(152, 26, '#e09a2b'); man(232, 10, '#33548c'); }
});
const photo = (sky, ground, people) => paint(256, 200, (g) => { const s = g.createLinearGradient(0, 0, 0, 200); s.addColorStop(0, sky); s.addColorStop(1, '#f4ead4'); g.fillStyle = s; g.fillRect(0, 0, 256, 200); g.fillStyle = ground; g.fillRect(0, 150, 256, 50); for (const [x, h, c, hair] of people) { g.fillStyle = c; g.beginPath(); g.ellipse(x, 200, 34 * h, 74 * h, 0, 0, 7); g.fill(); g.fillStyle = hair; g.beginPath(); g.arc(x, 200 - 96 * h, 25 * h, 0, 7); g.fill(); g.fillStyle = '#f0c6a6'; g.beginPath(); g.ellipse(x, 200 - 90 * h, 19 * h, 20 * h, 0, 0, 7); g.fill(); } });
const flat = (w, h) => new T.PlaneGeometry(w, h), pic = (map) => toon({ map });

export function room(scene) {
  const k = new Kit(), wood = toon({ map: grain('#b27d52') }), darkWood = toon({ map: grain('#7d5139') });

  // ── 벽, 바닥, 천장 ──
  const floor = flat(5.7, 6.1); floor.rotateX(-HALF); const boards = planks(['#b9835a', '#ad7850', '#c18c62', '#a56f49'], '#6d4330'); boards.wrapS = boards.wrapT = T.RepeatWrapping; boards.repeat.set(1.6, 1.6); k.put(floor, pic(boards), 0, 0, 0.7, { line: false, cast: false });
  const top = flat(5.7, 6.1); top.rotateX(HALF); k.put(top, '#f3ead9', 0, 2.7, 0.7, { line: false, cast: false, deep: 0 });
  const wall = (w, x, z, ry, base) => { k.put(flat(w, 2.7), pic(paper(base, w)), x, 1.35, z, { ry, line: false, cast: false }); k.group(x, 0, z, ry, () => { k.put(box(w, 0.09, 0.03), '#d9c5a6', 0, 0.045, 0.012); k.put(box(w, 0.06, 0.05), '#f6eedd', 0, 2.67, 0.02); }); };
  wall(5.7, 0, -2.35, 0, '#ecdcbf'); wall(5.7, 0, 3.75, Math.PI, '#ecdcbf'); wall(6.1, -2.85, 0.7, HALF, '#e9dcc4'); wall(6.1, 2.85, 0.7, -HALF, '#dfd9c2');

  // ── 정면: 창과 커튼 ──
  const views = {}; k.group(-1.35, 1.55, -2.35, 0, () => {
    for (const [name, make] of Object.entries(VIEWS)) views[name] = make;
    for (const x of [-0.89, 0, 0.89]) k.put(box(0.06, 1.3, 0.09), '#f7efe0', x, 0, 0.03);
    for (const y of [-0.64, 0.64]) k.put(box(1.84, 0.06, 0.09), '#f7efe0', 0, y, 0.03);
    k.put(box(2, 0.045, 0.2), '#f7efe0', 0, -0.69, 0.08);
    k.put(can(0.014, 0.014, 2.5), DARK, 0, 0.8, 0.17, { rz: HALF }); for (const x of [-1.26, 1.26]) k.put(ball(0.03), DARK, x, 0.8, 0.17);
    for (const d of [-1, 1]) { // 주름을 그늘로도 칠한다. 빛만으로는 만화풍에서 주름이 안 보인다
      const g = new T.PlaneGeometry(0.46, 2.2, 90, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), h = 0.5 - p.getY(i) / 2.2; p.setX(i, x * (0.86 + 0.2 * h)); p.setZ(i, Math.sin(x * 62) * 0.034 * (0.7 + 0.5 * h) + Math.sin(x * 23 + 1) * 0.015); } g.computeVertexNormals();
      const cloth = paint(512, 256, (c, W, H) => { c.fillStyle = '#d98b6e'; c.fillRect(0, 0, W, H); for (let x = 0; x < W; x++) { const s = Math.sin((x / W - 0.5) * 0.46 * 62); c.fillStyle = s > 0 ? `rgba(255,214,180,${s * 0.28})` : `rgba(110,42,42,${-s * 0.42})`; c.fillRect(x, 0, 1, H); } strokes(c, W, H, ['#ffe0c4', '#9a4a40'], 90, 160, 5, 0.12, true); });
      k.put(g, toon({ map: cloth, side: T.DoubleSide }), d * 1.06, -0.32, 0.17, { line: false });
    }
    // 창턱의 작은 화분 둘
    for (const [x, c, n] of [[-0.45, '#e9e4d6', 9], [0.52, '#c96f4d', 7]]) { k.put(can(0.055, 0.042, 0.09), c, x, -0.62, 0.1); for (let i = 0; i < n; i++) k.put(ball(0.03), ['#6d9a58', '#83ad66', '#578348'][i % 3], x + rnd(-0.045, 0.045), -0.55 + rnd(0, 0.075), 0.1 + rnd(-0.03, 0.03), { s: [1, 1.25, 0.8], rz: rnd(-0.6, 0.6) }); }
  });
  const glass = new T.Mesh(flat(1.78, 1.26), new T.MeshBasicMaterial()); glass.position.set(-1.35, 1.55, -2.342); glass.layers.set(1); scene.add(glass);

  // ── 정면 오른쪽: 서랍장, 액자, 스탠드 ──
  k.group(1.45, 0, -2.1, 0, () => {
    contact(k, 0, 0.004, 0.03, 1.5, 0.5); k.put(box(1.4, 0.72, 0.42), wood, 0, 0.46, 0); k.put(box(1.46, 0.035, 0.46), darkWood, 0, 0.835, 0);
    for (const x of [-0.62, 0.62]) for (const z of [-0.15, 0.15]) k.put(can(0.022, 0.015, 0.1), DARK, x, 0.05, z);
    for (const x of [-0.46, 0, 0.46]) for (const y of [0.3, 0.63]) { k.put(box(0.43, 0.3, 0.02), '#bd875b', x, y, 0.215); k.put(ball(0.016), '#e6c27c', x, y + 0.07, 0.235); }
    k.put(lathe([[0, 0], [0.07, 0], [0.085, 0.05], [0.06, 0.15], [0.028, 0.2], [0.04, 0.235]]), '#6f97a0', -0.52, 0.853, 0); for (let i = 0; i < 9; i++) { const a = i * 2.4, x = -0.52 + Math.cos(a) * 0.075, z = Math.sin(a) * 0.05, y = 1.2 + rnd(-0.05, 0.09); k.put(can(0.004, 0.004, 0.2), '#6b8a52', (x - 0.52) / 2, y - 0.1, z / 2, { rz: -Math.cos(a) * 0.35, line: false }); k.put(ball(0.034), ['#f6e6d8', '#f2b8a4', '#eccb78'][i % 3], x, y, z); }
    k.put(can(0.06, 0.07, 0.02), DARK, 0.5, 0.86, 0); k.put(can(0.011, 0.011, 0.2), DARK, 0.5, 0.96, 0);
    for (const [x, y, w, h, map] of [[-0.2, 1.01, 0.26, 0.21, photo('#9cc8de', '#8bb070', [[84, 1, '#c9a24a', '#3a241c'], [172, 1.1, '#dfe3e6', '#221a16'], [128, 0.72, '#cf4a3c', '#3a241c']])], [0.14, 0.96, 0.16, 0.2, photo('#f0c9a0', '#d9a878', [[128, 1.15, '#cf4a3c', '#3a241c']])]]) { k.put(box(w + 0.035, h + 0.035, 0.02), DARK, x, y - (h < 0.21 ? 0 : 0.035), 0.03, { rx: -0.12 }); k.put(flat(w, h), pic(map), x, y - (h < 0.21 ? 0 : 0.035), 0.0425, { rx: -0.12, line: false }); }
  });
  const shade = new T.Mesh(can(0.075, 0.125, 0.17, 36).toNonIndexed(), new T.MeshBasicMaterial({ color: '#ffe2ae' })); shade.position.set(1.95, 1.13, -2.1); shade.layers.set(1); scene.add(shade);
  const art = paint(512, 340, (g, W, H) => { g.fillStyle = '#f3ddb6'; g.fillRect(0, 0, W, H); for (const [y, c, a] of [[130, '#e8b489', 30], [180, '#c98872', 24], [230, '#8d8a93', 18], [280, '#55717c', 14]]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 16) g.lineTo(x, y + Math.sin(x / 70 + y) * a + Math.sin(x / 29) * a * 0.3); g.lineTo(W, H); g.fill(); } g.fillStyle = '#d9604a'; g.beginPath(); g.arc(360, 92, 30, 0, 7); g.fill(); strokes(g, W, H, ['#fff', '#70402e'], 160, 80, 8, 0.08); });
  k.put(box(0.86, 0.6, 0.03), DARK, 1.42, 1.72, -2.33); k.put(flat(0.8, 0.54), '#fbf6ea', 1.42, 1.72, -2.313, { line: false }); k.put(flat(0.68, 0.43), pic(art), 1.42, 1.72, -2.311, { line: false });

  // ── 왼쪽: 부엌 (지은 얼굴 뒤에 걸린다) ──
  k.group(-2.85, 0, 0, HALF, () => { // 이 안에서 x는 벽을 따라, z는 방 안쪽. x가 작을수록 카메라 쪽이다
    const tile = tiles(); k.put(flat(3, 0.62), pic(tile), 0.75, 1.21, 0.006, { line: false, cast: false });
    contact(k, 0.75, 0.004, 0.32, 3.1, 0.7); k.put(box(3, 0.1, 0.5), '#5c4a40', 0.75, 0.05, 0.27); k.put(box(3, 0.77, 0.58), SAGE, 0.75, 0.485, 0.29); k.put(box(3.04, 0.04, 0.64), '#f1e9da', 0.75, 0.89, 0.31);
    for (let i = 0; i < 5; i++) { const x = -0.45 + i * 0.6; k.put(box(0.57, 0.72, 0.022), '#9db3a0', x, 0.49, 0.585); k.put(box(0.45, 0.58, 0.01), '#93aa97', x, 0.49, 0.598); k.put(box(0.16, 0.014, 0.022), '#d9b36c', x, 0.79, 0.61); }
    for (let i = 0; i < 5; i++) if (i !== 2) { const x = -0.45 + i * 0.6; k.put(box(0.59, 0.68, 0.34), CREAM, x, 1.9, 0.17); k.put(box(0.55, 0.64, 0.02), '#f6ecd9', x, 1.9, 0.345); k.put(box(0.43, 0.52, 0.01), '#efe2ca', x, 1.9, 0.357); k.put(box(0.014, 0.13, 0.022), '#d9b36c', x + (i % 2 ? -0.22 : 0.22), 1.68, 0.365); }
    k.put(box(3, 0.42, 0.34), '#f3ead9', 0.75, 2.47, 0.165);
    // 불 앞: 후드, 가스레인지, 냄비, 주전자
    k.put(box(0.56, 0.1, 0.46), '#c9ced0', 0.75, 1.57, 0.23); k.put(box(0.3, 0.64, 0.28), '#d6dadb', 0.75, 1.94, 0.15);
    k.put(box(0.56, 0.03, 0.46), '#3f4346', 0.75, 0.925, 0.32); for (const x of [0.61, 0.89]) { k.put(can(0.085, 0.085, 0.018), '#23272a', x, 0.948, 0.32); }
    k.put(lathe([[0, 0], [0.1, 0], [0.115, 0.03], [0.115, 0.13], [0.12, 0.135]]), '#d2664c', 0.61, 0.957, 0.32); k.put(can(0.118, 0.122, 0.02), '#dd7459', 0.61, 1.1, 0.32); k.put(ball(0.02), '#f4ddb8', 0.61, 1.125, 0.32); for (const d of [-1, 1]) k.put(box(0.05, 0.018, 0.04), '#d2664c', 0.61 + d * 0.135, 1.06, 0.32);
    k.put(lathe([[0, 0], [0.085, 0], [0.095, 0.05], [0.06, 0.12], [0.025, 0.135]]), '#e6c46c', 0.89, 0.957, 0.32); k.put(new T.TorusGeometry(0.06, 0.009, 8, 20, Math.PI), DARK, 0.89, 1.08, 0.32); k.put(can(0.011, 0.018, 0.09), '#e6c46c', 0.99, 1.03, 0.32, { rz: -0.8 });
    // 개수대, 수도꼭지, 양념통, 도마, 걸어 둔 국자
    k.put(box(0.52, 0.012, 0.4), '#a9b2b4', 1.75, 0.912, 0.32); k.put(box(0.44, 0.014, 0.32), '#737d80', 1.75, 0.914, 0.32); k.put(can(0.014, 0.018, 0.26), '#dfe4e5', 1.75, 1.04, 0.09); k.put(new T.TorusGeometry(0.06, 0.012, 8, 18, Math.PI), '#dfe4e5', 1.75, 1.17, 0.15, { ry: HALF });
    [['#c96f4d', 0.11], ['#e9d9a8', 0.14], ['#7d9a86', 0.1], ['#f5efe0', 0.13]].forEach(([c, h], i) => { k.put(can(0.036, 0.036, h), c, 0.02 + i * 0.09, 0.91 + h / 2, 0.12); k.put(can(0.038, 0.038, 0.018), DARK, 0.02 + i * 0.09, 0.92 + h, 0.12); });
    k.put(box(0.26, 0.36, 0.022), '#c99461', 1.22, 1.1, 0.06, { rx: -0.12 }); k.put(box(0.2, 0.28, 0.02), '#ddb07c', 1.3, 1.055, 0.1, { rx: -0.14 });
    k.put(can(0.007, 0.007, 0.9), '#d9b36c', 0.75, 1.44, 0.04, { rz: HALF }); for (let i = 0; i < 4; i++) { const x = 0.42 + i * 0.1 + (i > 1 ? 0.38 : 0); k.put(box(0.012, 0.17, 0.008), '#8a5a3c', x, 1.35, 0.045); k.put(ball(0.03), '#c5cacb', x, 1.25, 0.045, { s: [1, 1.1, 0.4] }); }
    k.put(box(0.21, 0.24, 0.17, 0.05), '#f4efe4', -0.32, 1.03, 0.26); k.put(box(0.12, 0.05, 0.01), '#5c7f86', -0.32, 0.98, 0.347); // 밥솥
    k.put(box(0.2, 0.3, 0.012), '#e3856a', 2.13, 0.72, 0.62, { rz: 0.02 }); // 걸어 둔 행주
    // 냉장고와 거기 붙인 것들
    k.group(-1.2, 0, 0.36, 0, () => {
      contact(k, 0, 0.004, 0, 0.86, 0.75); k.put(box(0.82, 1.82, 0.68, 0.03), '#dfe6e2', 0, 0.92, 0); k.put(box(0.8, 1.14, 0.03, 0.012), '#eaf0ec', 0, 1.25, 0.35); k.put(box(0.8, 0.6, 0.03, 0.012), '#eaf0ec', 0, 0.36, 0.35); for (const [y, h] of [[1.15, 0.5], [0.5, 0.22]]) k.put(box(0.022, h, 0.035), '#b7c0bd', 0.33, y, 0.38);
      for (const [x, y, w, r, kind] of [[-0.12, 1.5, 0.3, 0.05, 'family'], [-0.17, 1.2, 0.24, -0.07, 'house']]) { k.put(flat(w, w * 0.73), pic(drawing(kind)), x, y, 0.368, { rz: r, line: false }); k.put(ball(0.014), kind === 'family' ? '#d9604a' : '#e6b53e', x, y + w * 0.33, 0.372); }
      for (const [x, y, c] of [[0.13, 1.32, '#fbe38a'], [0.12, 1.2, '#f7b9a8']]) k.put(box(0.08, 0.08, 0.003), c, x, y, 0.368, { rz: rnd(-0.1, 0.1) });
    });
  });

  // ── 오른쪽: 책장, 시계, 큰 화분 (민호 얼굴 뒤에 걸린다) ──
  k.group(2.85, 0, 0, -HALF, () => { // 여기서는 x가 클수록 카메라 쪽이다
    k.group(-0.35, 0, 0.17, 0, () => {
      contact(k, 0, 0.004, 0.03, 1.9, 0.42); for (const x of [-0.9, -0.3, 0.3, 0.9]) k.put(box(0.035, 1.95, 0.32), wood, x, 0.975, 0); for (const y of [0.06, 0.52, 0.88, 1.24, 1.6, 1.94]) k.put(box(1.83, 0.03, 0.32), wood, 0, y, 0); k.put(box(1.8, 1.9, 0.015), '#8a5b40', 0, 0.98, -0.155);
      for (let i = 0; i < 3; i++) { k.put(box(0.55, 0.41, 0.02), '#bd875b', -0.6 + i * 0.6, 0.29, 0.155); k.put(ball(0.016), '#e6c27c', -0.6 + i * 0.6, 0.42, 0.175); }
      const inks = ['#b8564a', '#3f6675', '#d9a94e', '#6f8d6a', '#e6d9bd', '#7a5876', '#4c5a7c', '#cf7d56', '#93b0ad'];
      for (const [col, y] of [[0, 0.535], [1, 0.535], [2, 0.535], [0, 0.895], [2, 0.895], [1, 1.255], [0, 1.255], [2, 1.615]]) { let x = -0.87 + col * 0.6; const stop = x + rnd(0.34, 0.53); while (x < stop) { const w = rnd(0.022, 0.05), h = rnd(0.2, 0.29), c = inks[Math.floor(rnd(0, inks.length))]; k.put(box(w, h, 0.2, 0.004), c, x + w / 2, y + h / 2, 0.02); if (rnd() < 0.5) k.put(box(w * 0.7, 0.016, 0.002), '#f6ecd4', x + w / 2, y + h * 0.78, 0.122, { line: false }); x += w + 0.002; } }
      k.put(lathe([[0, 0], [0.05, 0], [0.09, 0.07], [0.05, 0.16], [0.03, 0.19]]), '#e8dfcb', -0.08, 0.895, 0.03); k.put(box(0.17, 0.13, 0.015), DARK, 0.13, 0.965, 0.05, { rx: -0.1 }); k.put(flat(0.14, 0.1), pic(photo('#bfe0ea', '#e6d2a0', [[90, 1, '#fff', '#3a241c'], [165, 1.05, '#30405a', '#221a16']])), 0.13, 0.966, 0.06, { rx: -0.1, line: false });
      k.put(box(0.34, 0.2, 0.24, 0.02), '#d6b98a', 0.6, 1.355, 0.01); k.put(box(0.1, 0.05, 0.004), '#fbf6ea', 0.6, 1.37, 0.133, { line: false }); // 바구니
      k.put(ball(0.065), '#b98058', -0.6, 1.68, 0.05); k.put(ball(0.05), '#c48c64', -0.6, 1.78, 0.05); for (const d of [-1, 1]) { k.put(ball(0.019), '#b98058', -0.6 + d * 0.036, 1.822, 0.05); k.put(ball(0.006), '#2a1814', -0.6 + d * 0.017, 1.787, 0.097, { line: false }); k.put(ball(0.026), '#b98058', -0.6 + d * 0.052, 1.635, 0.09); } // 곰 인형
      k.put(can(0.05, 0.04, 0.08), '#f0e9d8', 0, 1.655, 0.04); for (let i = 0; i < 14; i++) k.put(ball(0.026), ['#6d9a58', '#83ad66', '#578348'][i % 3], (i % 2 ? 1 : -1) * rnd(0.02, 0.1), 1.71 - rnd(-0.03, 0.2) * (i > 5 ? 1 : 0.1), 0.17 * (i > 5 ? 1 : 0.4), { s: [1, 1.3, 0.6], rz: rnd(-0.7, 0.7) });
    });
    k.put(can(0.16, 0.16, 0.035, 40), DARK, 1.12, 1.85, 0.02, { rx: HALF }); k.put(new T.CircleGeometry(0.14, 40), '#fbf6ea', 1.12, 1.85, 0.039, { line: false, deep: 0.05 }); for (let i = 0; i < 12; i++) k.put(box(0.007, i % 3 ? 0.014 : 0.028, 0.002, 0.001), DARK, 1.12 + Math.sin(i * Math.PI / 6) * 0.118, 1.85 + Math.cos(i * Math.PI / 6) * 0.118, 0.041, { rz: -i * Math.PI / 6, line: false });
    for (const [a, l, w] of [[-7.25 * Math.PI / 6, 0.07, 0.012], [-Math.PI / 2, 0.1, 0.008]]) k.put(box(w, l, 0.003, 0.001), DARK, 1.12 - Math.sin(a) * l / 2, 1.85 + Math.cos(a) * l / 2, 0.044, { rz: a, line: false });
    contact(k, 1.12, 0.004, 0.32, 0.5, 0.5); k.put(lathe([[0, 0], [0.13, 0], [0.17, 0.3], [0.185, 0.31], [0.18, 0.34], [0.15, 0.34]]), '#e7dcc6', 1.12, 0, 0.32); k.put(can(0.15, 0.15, 0.01), '#4d352a', 1.12, 0.32, 0.32); k.put(can(0.014, 0.02, 0.62), '#7c5b3e', 1.12, 0.62, 0.32, { rz: 0.05 });
    const leaf = new T.SphereGeometry(1, 14, 8); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.08 + (i % 5) * 0.035, y = 0.72 + i * 0.026; k.put(leaf, ['#5d8a4e', '#77a35d', '#4c7646', '#8bb46b'][i % 4], 1.12 + Math.cos(a) * r, y, 0.32 + Math.sin(a) * r * 0.8, { s: [0.095, 0.012, 0.055], ry: -a, rz: 0.55 - (i % 3) * 0.3 }); }
  });

  // ── 카메라 뒤쪽: 현관으로 나가는 문간. 문밖에서 엿보는 자리다 ──
  k.near(() => {
    for (const x of [0.98, 1.88]) k.put(box(0.1, 2.24, 0.16), '#8a5b40', x, 1.12, 2.1); k.put(box(1, 0.11, 0.16), '#8a5b40', 1.43, 2.29, 2.1);
    k.put(box(0.92, 2.7, 0.1), '#e2d3b6', 2.39, 1.35, 2.1, { line: false }); k.put(box(0.9, 0.36, 0.1), '#e2d3b6', 1.43, 2.52, 2.1, { line: false }); k.put(box(0.1, 2.7, 1.64), '#e2d3b6', 0.92, 1.35, 2.92, { line: false });
  });
  k.group(-0.9, 0, 3.75, Math.PI, () => { k.put(box(1.02, 2.14, 0.06), '#8a5b40', 0, 1.07, 0.01); k.put(box(0.88, 2.04, 0.05), '#c79a70', 0, 1.02, 0.03); for (const y of [0.55, 1.5]) k.put(box(0.62, 0.7, 0.02), '#bb8d63', 0, y, 0.055); k.put(ball(0.03), '#e6c27c', -0.36, 1, 0.09); });

  // ── 식탁과 의자, 차린 음식 ──
  k.near(() => {
    contact(k, 0, 0.005, 0, 1.4, 0.95); k.put(box(1.36, 0.045, 0.86, 0.016), wood, 0, TABLE - 0.0225, 0); k.put(box(1.2, 0.08, 0.7), DARK, 0, TABLE - 0.085, 0); for (const x of [-0.6, 0.6]) for (const z of [-0.36, 0.36]) k.put(box(0.06, 0.69, 0.06), WOOD, x, 0.35, z);
    for (const [x, z, ry] of Object.values(SEATS)) k.group(x, 0, z, ry, () => { contact(k, 0, 0.004, 0, 0.44, 0.44); k.put(box(0.44, 0.035, 0.43, 0.014), WOOD, 0, 0.42, 0); k.put(box(0.4, 0.035, 0.38, 0.016), '#d9a08a', 0, 0.452, 0.005); for (const i of [-0.2, 0.2]) { k.put(box(0.036, 0.92, 0.036), WOOD, i, 0.46, -0.215); k.put(box(0.036, 0.41, 0.036), WOOD, i, 0.205, 0.185); } for (const y of [0.62, 0.72, 0.86]) k.put(box(0.4, y > 0.8 ? 0.1 : 0.03, 0.022), WOOD, 0, y, -0.215); });
    const Y = TABLE, bowl = (x, z, c, r, fill, food) => { k.put(lathe([[0, 0], [r * 0.55, 0], [r * 0.62, 0.008], [r, r * 0.75], [r * 0.96, r * 0.78], [r * 0.9, r * 0.6]]), c, x, Y, z); food(x, Y + r * 0.62, z, fill); };
    const heap = (n, size, spread, colors) => (x, y, z) => { for (let i = 0; i < n; i++) { const a = i * 2.4, d = spread * Math.sqrt(i / n); k.put(ball(size), colors[i % colors.length], x + Math.cos(a) * d, y + (1 - i / n) * size * 0.9, z + Math.sin(a) * d, { s: [rnd(0.9, 1.4), rnd(0.5, 0.8), rnd(0.8, 1.2)], ry: a, line: i % 3 === 0 }); } };
    for (const [x, z] of [[-0.46, 0.02], [0.46, -0.02], [0.05, -0.3]]) bowl(x, z, '#f3efe4', 0.062, 0, (a, b, c) => { k.put(ball(0.052), '#fffdf4', a, b - 0.004, c, { s: [1, 0.5, 1], deep: 0.08 }); for (let i = 0; i < 16; i++) k.put(ball(0.0065), '#ffffff', a + Math.cos(i * 2.4) * 0.011 * Math.sqrt(i), b + 0.02 - i * 0.0009, c + Math.sin(i * 2.4) * 0.011 * Math.sqrt(i), { s: [1.6, 0.8, 0.9], ry: i, line: false }); });
    bowl(-0.3, 0.27, '#e4ebe6', 0.066, 0, heap(16, 0.017, 0.042, ['#c8402a', '#e0573a', '#f0d9b4', '#a83222'])); bowl(-0.1, 0.33, '#e4ebe6', 0.06, 0, heap(20, 0.013, 0.04, ['#5a8a48', '#79a558', '#416e3a'])); bowl(0.27, 0.3, '#e4ebe6', 0.066, 0, heap(9, 0.022, 0.038, ['#f0c654', '#e6b23e', '#f7da82'])); bowl(-0.31, -0.24, '#e4ebe6', 0.058, 0, heap(14, 0.013, 0.036, ['#7a4a2c', '#935c36', '#5d3620']));
    // 갈비찜 냄비: 고기, 당근, 대추, 파
    k.put(can(0.19, 0.19, 0.012), '#8a5b40', 0, Y + 0.006, 0.07); k.put(lathe([[0, 0], [0.13, 0], [0.155, 0.03], [0.16, 0.1], [0.166, 0.104], [0.15, 0.1], [0.145, 0.075], [0, 0.075]]), '#3d3a3c', 0, Y + 0.012, 0.07); for (const d of [-1, 1]) k.put(box(0.05, 0.022, 0.07), '#3d3a3c', d * 0.178, Y + 0.09, 0.07);
    k.put(can(0.146, 0.146, 0.01), '#6a2f16', 0, Y + 0.088, 0.07, { line: false });
    for (let i = 0; i < 17; i++) { const a = i * 2.4, d = 0.03 * Math.sqrt(i), kind = i % 5; const at = [Math.cos(a) * d, Y + 0.102 + rnd(0, 0.012), 0.07 + Math.sin(a) * d], o = { ry: a, rx: rnd(-0.3, 0.3), rz: rnd(-0.3, 0.3) }; kind === 3 ? k.put(can(0.02, 0.02, 0.022), '#ee8a3c', ...at, o) : kind === 4 ? k.put(ball(0.015), '#9c2c22', ...at, o) : k.put(box(0.06, 0.034, 0.042, 0.012), ['#7a3b1e', '#8d4a26', '#6b3018'][i % 3], ...at, o); }
    for (let i = 0; i < 12; i++) k.put(can(0.007, 0.007, 0.006, 10), i % 2 ? '#8cbf5c' : '#c9e08e', rnd(-0.09, 0.09), Y + 0.134, 0.07 + rnd(-0.08, 0.08), { rx: rnd(-0.6, 0.6), rz: rnd(-0.6, 0.6), line: false });
    for (const [x, z, a] of [[-0.46, 0.13, 0], [0.46, -0.13, 0], [0.17, -0.3, HALF]]) k.group(x, Y + 0.004, z, a, () => { for (const d of [0, 0.012]) k.put(box(0.2, 0.005, 0.005, 0.002), '#cfd3d2', 0, 0, d, { line: false }); k.put(box(0.13, 0.005, 0.009, 0.002), '#cfd3d2', 0.03, 0, 0.035, { line: false }); k.put(ball(0.02), '#dfe3e2', -0.06, 0.001, 0.035, { s: [1.4, 0.25, 1] }); });
    for (const [x, z, c] of [[-0.52, -0.16, '#8fb0b8'], [0.55, 0.12, '#8fb0b8'], [-0.1, -0.33, '#e9a58a']]) { k.put(can(0.031, 0.026, 0.085), c, x, Y + 0.043, z); k.put(can(0.027, 0.027, 0.004), '#e6f1f2', x, Y + 0.0845, z, { line: false }); }
    k.put(box(0.075, 0.009, 0.15, 0.004), '#23272d', 0.5, Y + 0.0055, 0.26, { ry: 0.25 }); // 엎어 둔 민호의 전화기
    k.put(can(0.005, 0.005, 0.62), DARK, 0, 2.39, 0); k.put(can(0.05, 0.05, 0.03), DARK, 0, 2.685, 0);
  });
  const lamp = new T.Mesh(new T.CylinderGeometry(0.075, 0.25, 0.18, 40, 1, true), toon({ color: '#e07a56', side: T.DoubleSide, emissive: '#e07a56' })), bulb = new T.Mesh(ball(0.055), new T.MeshBasicMaterial()); lamp.position.set(0, 2, 0); bulb.position.set(0, 1.94, 0); lamp.layers.set(2); bulb.layers.set(2); scene.add(lamp, bulb);
  k.build(scene);

  // ── 빛 ──
  const sun = new T.DirectionalLight(), hang = new T.PointLight('#fff', 1, 9, 1.1), stand = new T.PointLight('#ffc98a', 1, 2.6, 1.4), sky = new T.HemisphereLight(), moon = new T.SpotLight('#fff', 0, 0, 0.75, 0.6, 1);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -2.1, right: 2.1, top: 2.1, bottom: -2.1, near: 0.5, far: 9 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.012; sun.shadow.radius = 5; sun.target.position.set(0, 0.8, 0);
  hang.position.set(0, 1.86, 0); stand.position.set(1.95, 1.15, -1.95); moon.position.set(-1.35, 2.1, -2.3); moon.target.position.set(0.2, 0.3, 0.6);
  for (const l of [sun, hang, stand, sky, moon]) { l.layers.enableAll(); scene.add(l); } scene.add(sun.target, moon.target);
  const made = {};
  /** 시간을 바꾼다. 창밖 그림은 처음 고를 때 한 번만 그린다 */
  return (t) => {
    glass.material.map = made[t.view] ||= views[t.view](); glass.material.color.setScalar(t.glass); glass.material.needsUpdate = true;
    sun.color.set(t.sun[0]); sun.intensity = t.sun[1]; sun.position.set(...t.from); hang.color.set(t.lamp[0]); hang.intensity = t.lamp[1]; stand.intensity = t.stand; sky.color.set(t.sky[0]); sky.groundColor.set(t.sky[1]); sky.intensity = t.sky[2]; moon.color.set(t.window[0]); moon.intensity = t.window[1];
    lamp.material.emissiveIntensity = Math.min(0.6, t.lamp[1] * 0.35); bulb.material.color.set(t.lamp[1] > 0.1 ? '#fff1cf' : '#b9b2a4'); shade.material.color.set(t.stand > 0.05 ? '#ffe2ae' : '#d8cbb2');
  };
}
export const TIMES = {
  evening: { name: '저녁', view: 'evening', glass: 1, sun: ['#ffe3c2', 1.25], from: [0.6, 3.2, 3.4], lamp: ['#ffc78c', 1.7], stand: 0.7, sky: ['#ffeedd', '#c99a80', 0.75], window: ['#c79ad0', 0.8] },
  day: { name: '낮', view: 'day', glass: 1.05, sun: ['#fff8ec', 1.6], from: [0.6, 3.2, 3.4], lamp: ['#fff', 0], stand: 0, sky: ['#f4f8ff', '#e0c8ae', 1.5], window: ['#fff2d6', 5] },
  night: { name: '늦은 밤', view: 'night', glass: 1, sun: ['#8ea4e0', 0.38], from: [-1.6, 2.6, 2.6], lamp: ['#ffb877', 0], stand: 0.75, sky: ['#7f92cc', '#3b3a5c', 0.62], window: ['#9db8ff', 3.4] },
};
