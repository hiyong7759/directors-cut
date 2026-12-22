// 세트장. 식탁, 배우, 조명을 만들고 어느 시각의 모습으로든 세운다. 카메라가 몇 대든 이 세트 하나를 본다.
import * as THREE from 'three';
import { LINES, RING, ACTS, THINGS } from './take.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
export const scene = new THREE.Scene();
scene.background = new THREE.Color('#07090b');
const mat = (color, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...more });
function add(geo, m, x = 0, y = 0, z = 0, to = scene) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o);
  return o;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), ball = (r) => new THREE.SphereGeometry(r, 28, 20), can = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 32);
function paint(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

// ── 방 ──
const wall = mat('#c9bda4'), low = mat('#7d9187'), wood = mat('#6d4a30', { roughness: 0.6 }), dark = mat('#3a2a1f');
add(box(6, 0.1, 6.2), mat('', { map: paint(512, 512, (g) => { for (let i = 0; i < 8; i++) { g.fillStyle = ['#6b4c34', '#63452e', '#735238', '#5e412b'][i % 4]; g.fillRect(i * 64, 0, 63, 512); } }) }), 0, -0.05, 0.6);
for (const [w, d, x, z] of [[6, 0.1, 0, -2.4], [6, 0.1, 0, 3.75], [0.1, 6.2, -2.85, 0.6], [0.1, 6.2, 2.85, 0.6]]) {
  add(box(w, 2.7, d), wall, x, 1.35, z);
  add(box(w === 6 ? 6 : 0.14, 0.9, d === 6.2 ? 6.2 : 0.14), low, x, 0.45, z);
}
add(box(6, 0.1, 6.2), mat('#8d8676', { emissive: '#1c1812' }), 0, 2.76, 0.6);
// 밤이 보이는 창
add(box(1.7, 1.2, 0.08), wood, -1.35, 1.6, -2.34);
add(box(1.56, 1.06, 0.09), new THREE.MeshBasicMaterial({ map: paint(256, 176, (g) => { const s = g.createLinearGradient(0, 0, 0, 176); s.addColorStop(0, '#0d1a33'); s.addColorStop(1, '#2c456b'); g.fillStyle = s; g.fillRect(0, 0, 256, 176); g.fillStyle = '#0a1120'; [[0, 90, 60], [62, 60, 50], [114, 104, 70], [186, 72, 70]].forEach(([x, y, w]) => g.fillRect(x, y, w, 176)); g.fillStyle = '#e8c67a'; for (let i = 0; i < 26; i++) g.fillRect((i * 37) % 250, 78 + (i * 23) % 92, 5, 6); }) }), -1.35, 1.6, -2.33);
add(box(0.05, 1.1, 0.12), wood, -1.35, 1.6, -2.32);
for (const x of [-2.3, -0.42]) add(box(0.34, 1.7, 0.1), mat('#a8564a'), x, 1.55, -2.25);
// 찬장과 가족사진, 문틀
add(box(1.3, 0.85, 0.42), wood, 1.5, 0.43, -2.1);
for (const [x, c, h] of [[1.05, '#c9c2b0', 0.2], [1.3, '#53786f', 0.28], [1.95, '#b06a3b', 0.16]]) add(can(0.06, 0.07, h), mat(c), x, 0.86 + h / 2, -2.08);
add(box(0.62, 0.46, 0.04), dark, 1.5, 1.6, -2.33); add(box(0.54, 0.38, 0.05), mat('#d8d0bd'), 1.5, 1.6, -2.33);
for (const [x, h, c] of [[1.4, 0.13, '#30506a'], [1.52, 0.15, '#a4473e'], [1.6, 0.09, '#d1a13c']]) add(box(0.09, h, 0.055), mat(c), x, 1.43 + h / 2, -2.33);
for (const x of [0.98, 1.88]) add(box(0.12, 2.3, 0.16), dark, x, 1.15, 2.1);
add(box(1.02, 0.14, 0.16), dark, 1.43, 2.36, 2.1);
add(box(0.5, 1.75, 0.6), mat('#c6cbcb', { roughness: 0.4 }), -2.5, 0.875, 0.9);

// ── 식탁 ──
export const TABLE = 0.74;
add(box(1.36, 0.05, 0.86), wood, 0, TABLE - 0.025, 0);
for (const x of [-0.6, 0.6]) for (const z of [-0.36, 0.36]) add(box(0.06, 0.7, 0.06), wood, x, 0.35, z);
function chair(x, z, a) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = a; scene.add(g);
  add(box(0.44, 0.04, 0.42), dark, 0, 0.43, 0, g); add(box(0.44, 0.1, 0.03), dark, 0, 0.86, -0.22, g);
  for (const i of [-0.2, 0.2]) { add(box(0.04, 0.9, 0.04), dark, i, 0.45, -0.22, g); add(box(0.04, 0.43, 0.04), dark, i, 0.21, 0.18, g); }
}
const bowls = { 지은: [-0.46, 0.02], 민호: [0.46, -0.02], 서윤: [0.28, -0.3] };
for (const [x, z] of Object.values(bowls)) {
  add(can(0.062, 0.04, 0.055), mat('#e9e6de', { roughness: 0.35 }), x, TABLE + 0.028, z);
  add(ball(0.054), mat('#fbfaf5'), x, TABLE + 0.045, z).scale.y = 0.45;
}
for (const [x, z, c] of [[-0.3, 0.27, '#a63a24'], [-0.12, 0.31, '#5d7c3b'], [0.28, 0.3, '#d8b04a'], [-0.27, -0.25, '#7b5a3a']]) { add(can(0.055, 0.045, 0.02), mat('#dcdad2', { roughness: 0.4 }), x, TABLE + 0.01, z); add(ball(0.04), mat(c), x, TABLE + 0.022, z).scale.y = 0.4; }
const pot = new THREE.Group(); scene.add(pot);
add(can(0.15, 0.13, 0.1), mat('#22201f', { roughness: 0.45 }), 0, 0.05, 0, pot);
for (let i = 0; i < 9; i++) add(box(0.07, 0.045, 0.045), mat(['#5b2c17', '#6d3a1c', '#c2662b'][i % 3], { roughness: 0.4 }), Math.cos(i * 2.4) * 0.03 * Math.sqrt(i), 0.1, Math.sin(i * 2.4) * 0.03 * Math.sqrt(i), pot).rotation.y = i;
const PHONE = V(0.5, TABLE + 0.006, 0.24), phone = add(box(0.075, 0.01, 0.15), mat('#15171a', { roughness: 0.25, metalness: 0.4 }), 0, 0, 0);
const glow = add(box(0.085, 0.002, 0.16), new THREE.MeshBasicMaterial({ color: '#bfe0ff' }), 0, 0, 0); glow.castShadow = false;
const picture = add(box(0.3, 0.003, 0.21), mat('', { map: paint(300, 210, (g) => {
  g.fillStyle = '#fbf8ee'; g.fillRect(0, 0, 300, 210); g.lineWidth = 5; g.lineCap = 'round';
  const man = (x, r, c) => { g.strokeStyle = c; g.beginPath(); g.arc(x, 70, r, 0, 7); g.moveTo(x, 70 + r); g.lineTo(x, 150); g.lineTo(x - 18, 185); g.moveTo(x, 150); g.lineTo(x + 18, 185); g.moveTo(x - 24, 118); g.lineTo(x + 24, 118); g.stroke(); };
  man(70, 28, '#c2453a'); man(150, 28, '#e09a2b'); man(232, 9, '#33548c'); g.fillStyle = '#e8c02e'; g.beginPath(); g.arc(280, 20, 24, 0, 7); g.fill();
}) }), 0, 0, 0);
const shade = add(new THREE.CylinderGeometry(0.07, 0.24, 0.17, 36, 1, true), mat('#8c3f2d', { side: THREE.DoubleSide }), 0, 1.93, 0); shade.castShadow = false;
const cord = add(can(0.006, 0.006, 0.75), dark, 0, 2.35, 0); cord.castShadow = false;
const bulb = add(ball(0.045), new THREE.MeshBasicMaterial(), 0, 1.9, 0); bulb.castShadow = false;

// ── 배우 ──
const CAST = {
  지은: { at: [-0.92, 0], turn: Math.PI / 2, size: 1, top: '#c9a24a', skin: '#e2b597', hair: '#2a1a14', legs: '#454b57' },
  민호: { at: [0.92, 0], turn: -Math.PI / 2, size: 1.06, top: '#dfe3e6', skin: '#d3a07f', hair: '#17130f', legs: '#2a3040' },
  서윤: { at: [0.05, -0.68], turn: 0, size: 0.82, lift: 0.1, top: '#cf4a3c', skin: '#ecc2a4', hair: '#33201a', legs: '#54749a' },
};
const people = {};
const rod = (r, m) => { const o = add(can(r, r, 1), m); return (a, b) => { o.position.copy(a).add(b).multiplyScalar(0.5); o.scale.y = a.distanceTo(b); o.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()); }; };
for (const [name, c] of Object.entries(CAST)) {
  chair(c.at[0] - Math.sin(c.turn) * 0.02, c.at[1] - Math.cos(c.turn) * 0.02, c.turn);
  const k = c.size, body = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group(), skin = mat(c.skin, { roughness: 0.65 }), top = mat(c.top), hair = mat(c.hair, { roughness: 0.82 }), leg = mat(c.legs), ink = mat('#1a1210', { roughness: 0.3 });
  body.position.set(c.at[0], 0.47 + (c.lift || 0), c.at[1]); body.rotation.y = c.turn; scene.add(body); body.add(torso); torso.scale.setScalar(k);
  add(new THREE.CapsuleGeometry(0.14, 0.27, 8, 24), top, 0, 0.26, 0, torso).scale.set(1.15, 1, 0.75);
  add(new THREE.CapsuleGeometry(0.075, 0.24, 6, 20), top, 0, 0.47, 0, torso).rotation.z = Math.PI / 2;
  add(can(0.045, 0.052, 0.12), skin, 0, 0.57, 0, torso);
  head.position.set(0, 0.74, 0.02); torso.add(head);
  add(ball(0.125), skin, 0, 0, 0, head).scale.set(0.9, 1.1, 0.98);
  for (const x of [-0.112, 0.112]) add(ball(0.024), skin, x, -0.005, -0.005, head);
  add(ball(0.015), skin, 0, -0.015, 0.125, head).scale.set(0.9, 1.3, 1);
  const cap = add(new THREE.SphereGeometry(0.137, 30, 20, 0, Math.PI * 2, 0, name === '민호' ? 1.74 : 1.6), hair, 0, 0.014, -0.014, head); cap.scale.set(0.94, 1.1, 1); cap.rotation.x = name === '민호' ? -0.66 : -0.74;
  if (name === '지은') { add(ball(0.13), hair, 0, -0.045, -0.05, head).scale.set(1.02, 1.15, 0.72); }
  if (name === '서윤') for (const x of [-1, 1]) { add(ball(0.05), hair, x * 0.15, 0.03, -0.05, head); add(new THREE.CapsuleGeometry(0.03, 0.1, 6, 14), hair, x * 0.175, -0.06, -0.05, head).rotation.z = x * 0.3; }
  if (name === '민호') { add(box(0.02, 0.22, 0.012), mat('#2f4a72'), 0, 0.36, 0.112, torso); add(new THREE.TorusGeometry(0.055, 0.014, 8, 24), mat('#f1f3f4'), 0, 0.53, 0.004, torso).rotation.x = 1.4; }
  const eyes = [-1, 1].map((x) => {
    const w = add(ball(0.0195), mat('#f7f4ee', { roughness: 0.25 }), x * 0.043, 0.012, 0.1, head), p = add(ball(0.0105), ink, 0, 0, 0, head), b = add(box(0.036, 0.0065, 0.008), hair, x * 0.044, 0.05, 0.114, head), lid = add(new THREE.SphereGeometry(0.0212, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), skin, x * 0.043, 0.012, 0.1, head);
    for (const o of [w, p, b, lid]) o.castShadow = false;
    w.scale.z = lid.scale.z = 0.8;
    return { x, w, p, b, lid };
  });
  const lip = add(new THREE.TorusGeometry(0.027, 0.0042, 8, 20, Math.PI), mat('#8d4238', { side: THREE.DoubleSide }), 0, -0.055, 0.112, head), hole = add(ball(0.02), mat('#4a1613'), 0, -0.058, 0.112, head);
  lip.castShadow = hole.castShadow = false;
  const P = (x, y, z) => body.localToWorld(V(x * k, y * k, z * k)), arms = {};
  for (const [side, x] of [['right', -1], ['left', 1]]) {
    const hip = P(x * 0.09, 0.02, 0.02), knee = P(x * 0.11, 0.03, 0.4), foot = V(knee.x, 0.05, knee.z); // 앉은 다리는 연기 내내 그대로다
    rod(0.068 * k, leg)(hip, knee); rod(0.05 * k, leg)(knee, foot); add(ball(0.068 * k), leg, ...knee.toArray()); add(box(0.09, 0.06, 0.2), dark, foot.x, 0.03, foot.z).rotation.y = c.turn;
    arms[side] = { x, upper: rod(0.041 * k, top), fore: rod(0.033 * k, top), elbow: add(ball(0.042 * k), top), hand: add(ball(0.04 * k), skin) };
  }
  const sticks = [-1, 1].map((i) => ({ i, set: rod(0.0035, mat('#b9b9b4', { metalness: 0.6, roughness: 0.35 })) }));
  people[name] = { name, c, k, body, torso, head, eyes, lip, hole, arms, sticks };
}
// 가만히 앉았을 때의 머리 자리. 카메라는 움직이는 머리를 쫓지 않고 여기를 본다
export const HEAD = Object.fromEntries(Object.entries(CAST).map(([n, c]) => [n, V(c.at[0], 0.47 + (c.lift || 0) + 0.74 * c.size, c.at[1])]));
export const SEAT = Object.fromEntries(Object.entries(CAST).map(([n, c]) => [n, c.at]));
export const AIM = { ...HEAD, '식탁 전체': V(0, 1.0, -0.1), 전화기: PHONE.clone(), '식탁 위': V(0, TABLE, 0), 그림: V(0.05, TABLE, -0.16) };

// ── 조명 ──
const spots = {};
for (const [id, angle, shadow] of [['lamp', 1.25, true], ['key', 0.62, true], ['fill', 0.8, false], ['back', 0.7, false], ['moon', 0.9, false]]) {
  const l = new THREE.SpotLight('#fff', 0, 0, angle, 0.7, 1.6);
  if (shadow) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.02; l.shadow.camera.near = 0.1; l.shadow.radius = 5; }
  scene.add(l, l.target); spots[id] = l;
}
const ring = new THREE.PointLight('#a9d2ff', 0, 1.2, 2); scene.add(ring);
const air = new THREE.HemisphereLight('#ffffff', '#5b4636', 0.1); scene.add(air);
const POWER = { lamp: 16, key: 34, fill: 16, back: 30, moon: 40 }; // 밝기 100일 때의 세기. 화면을 보고 맞춘 값
export function setLights(lights) {
  const mix = new THREE.Color(0, 0, 0), c = new THREE.Color();
  let sum = 0;
  for (const l of lights) {
    const s = spots[l.id], v = l.power / 100;
    s.color.set(l.color); s.intensity = POWER[l.id] * v; s.position.set(...l.pos);
    s.target.position.set(0, l.id === 'lamp' ? 0 : 1, l.id === 'lamp' ? 0 : -0.15);
    if (l.id === 'lamp') { shade.position.set(l.pos[0], l.pos[1] + 0.03, l.pos[2]); bulb.position.set(...l.pos); cord.position.set(l.pos[0], l.pos[1] + 0.49, l.pos[2]); bulb.material.color.set(l.color).multiplyScalar(0.15 + v * 1.4); s.position.y -= 0.05; shade.material.emissive.set(l.color).multiplyScalar(v * 0.12); }
    mix.add(c.set(l.color).multiplyScalar(v)); sum += v;
  }
  // 벽에 튕긴 빛. 켠 조명들의 색과 밝기를 따라간다
  if (sum) air.color.copy(mix.multiplyScalar(1 / sum)); air.intensity = 0.06 + sum * 0.42;
}

// ── 어느 시각의 모습 ──
const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
function key(track, t, slow) { let i = 0; while (i + 1 < track.length && track[i + 1][0] <= t) i++; return [track[Math.max(0, i - 1)][1], track[i][1], ease((t - track[i][0]) / slow)]; }
const num = (track, t, slow = 0.7) => { const [a, b, k] = key(track, t, slow); return a + (b - a) * k; };

export function pose(t) {
  const ringing = t > RING[0] && t < RING[1] && (t - RING[0]) % 1.6 < 1;
  phone.position.copy(PHONE); if (ringing) phone.position.x += Math.sin(t * 130) * 0.0022;
  phone.rotation.y = 0.25 + (ringing ? Math.sin(t * 110) * 0.02 : 0);
  glow.position.copy(phone.position).y -= 0.004; glow.rotation.y = phone.rotation.y; glow.visible = ringing;
  ring.position.set(PHONE.x, PHONE.y + 0.05, PHONE.z); ring.intensity = ringing ? 0.06 : 0;
  pot.position.set(num(THINGS.pot, t), TABLE, 0.1);
  const out = num(THINGS.picture, t); picture.visible = out > 0.02; picture.position.set(0.05, TABLE + 0.004 + (1 - out) * 0.06, -0.33 + out * 0.17); picture.rotation.y = -0.1;

  const heads = {};
  for (const p of Object.values(people)) {
    p.torso.rotation.x = num(ACTS[p.name].lean, t, 0.8) + Math.sin(t * 1.5 + p.k * 9) * 0.006;
    p.body.updateMatrixWorld(true);
    heads[p.name] = p.head.getWorldPosition(V(0, 0, 0));
  }
  for (const p of Object.values(people)) {
    const act = ACTS[p.name], P = (x, y, z) => p.body.localToWorld(V(x * p.k, y * p.k, z * p.k)), bowl = V(bowls[p.name][0], TABLE + 0.08, bowls[p.name][1]);
    const spot = (n) => heads[n]?.clone() || { 냄비: V(pot.position.x, TABLE + 0.1, pot.position.z), 전화: PHONE.clone(), 그림: V(0.05, TABLE, -0.16), 그릇: bowl.clone() }[n];
    // 고개
    const [a, b, k] = key(act.look, t, 0.55), look = spot(a).lerp(spot(b), k);
    p.head.lookAt(look); p.head.updateMatrixWorld(true);
    // 눈동자와 깜박임
    const [ea, eb, ek] = key(act.eye, t, 0.18), see = p.head.worldToLocal((ea ? spot(ea) : look.clone()).lerp(eb ? spot(eb) : look, ek)).normalize();
    const beat = (t + p.k * 7) % 3.7, shut = beat < 0.16 ? 1 : 0, down = Math.max(0, -see.y) * 0.9, brow = num(act.brow, t), smile = num(act.smile, t);
    for (const e of p.eyes) {
      e.p.position.set(e.w.position.x + Math.max(-0.75, Math.min(0.75, see.x)) * 0.0125, e.w.position.y + Math.max(-0.5, Math.min(0.5, see.y)) * 0.011, e.w.position.z + 0.0072);
      e.lid.rotation.x = -0.75 + down + shut * 1.5 + (smile > 0.6 ? 0.2 : 0);
      e.b.rotation.z = -e.x * brow * 0.38; e.b.position.y = 0.05 + brow * 0.004 + smile * 0.003;
    }
    // 입
    const l = LINES.find((x) => x.who === p.name && t >= x.at && t < x.end - 0.2), open = l ? Math.abs(Math.sin(t * 11) * Math.sin(t * 6.3 + 1)) : 0;
    p.lip.rotation.z = Math.PI; p.lip.scale.y = smile * 0.62 || 0.01; p.lip.position.y = -0.058 + smile * 0.007; p.lip.visible = open < 0.25;
    p.hole.scale.set(0.95 - open * 0.15 + smile * 0.35, 0.12 + open * 0.75, 0.5); p.hole.visible = open >= 0.25;
    // 손
    for (const [side, arm] of Object.entries(p.arms)) {
      const x = arm.x, place = { 식탁: P(x * 0.2, 0.32, 0.36), 무릎: P(x * 0.12, 0.1, 0.24), 냄비: V(pot.position.x - Math.sign(pot.position.x - p.c.at[0]) * (p.name === '서윤' ? 0 : 0.15), TABLE + 0.09, p.name === '서윤' ? -0.12 : 0.1 + (p.name === '민호' ? -0.06 : 0.06)), 그릇: bowl, 젓가락: bowl.clone().add(V(0, 0.09, 0)), 전화: PHONE.clone().setY(TABLE + 0.035), 전화앞: PHONE.clone().add(V(0.09, 0.05, -0.03)), 그림: V(p.name === '서윤' ? 0.05 + x * 0.14 : 0.0, TABLE + 0.03, p.name === '서윤' ? -0.2 : -0.1), 서윤머리: heads.서윤.clone().add(V(Math.sign(p.c.at[0]) * 0.09, 0.12, 0.02)), 서윤어깨: heads.서윤.clone().add(V(0.15, -0.17, 0.03)), 서윤그릇: V(0.3, TABLE + 0.13, -0.27) };
      const [ha, hb, hk] = key(act[side], t, 0.75), hand = place[ha].clone().lerp(place[hb], hk); hand.y += Math.sin(hk * Math.PI) * 0.05;
      if (hb === '서윤머리' && hk === 1) hand.x += Math.sin(t * 5) * 0.03;
      const s = p.torso.localToWorld(V(x * 0.175, 0.47, 0)), to = hand.clone().sub(s), len = 0.3 * p.k, d = Math.min(to.length(), len * 2.95), each = Math.max(len, d / 2 + 0.002);
      to.normalize(); hand.copy(s).addScaledVector(to, d);
      const out2 = V(0, -1, 0).add(P(x * 1, 0, 0).sub(P(0, 0, 0)).normalize().multiplyScalar(0.7)); out2.addScaledVector(to, -out2.dot(to)).normalize();
      const elbow = s.clone().addScaledVector(to, d / 2).addScaledVector(out2, Math.sqrt(Math.max(0, each * each - d * d / 4)));
      arm.upper(s, elbow); arm.fore(elbow, hand); arm.elbow.position.copy(elbow); arm.hand.position.copy(hand);
      if (side === (p.name === '서윤' ? 'left' : 'right')) {
        const held = hb === '젓가락' || ha === '젓가락' && hk < 0.5, f = P(0, 0, 1).sub(P(0, 0, 0)).normalize();
        for (const c of p.sticks) c.set(held ? hand.clone().addScaledVector(f, -0.05).add(V(0, 0.05, c.i * 0.004)) : V(bowl.x + f.z * 0.1 + f.x * -0.06, TABLE + 0.006, bowl.z + 0.1 + c.i * 0.006), held ? hand.clone().addScaledVector(f, 0.12).add(V(0, -0.09, c.i * 0.006)) : V(bowl.x + f.z * 0.1 + f.x * 0.12, TABLE + 0.006, bowl.z + 0.1 + c.i * 0.006));
      }
    }
  }
}

// ── 카메라 ──
const lens = new THREE.PerspectiveCamera(40, 1.85, 0.04, 30);
// 카메라 하나의 값으로 렌즈를 세운다. near는 다가가기·물러나기로 옮긴 정도
export function lensOf(cam, near = 0) {
  const aim = AIM[cam.aim], pos = V(...cam.pos).lerp(aim, near);
  lens.fov = cam.fov; lens.position.copy(pos); lens.up.set(0, 1, 0);
  lens.lookAt(aim);
  lens.setViewOffset(1.85, 1, -(cam.x || 0) / 100 * 1.85, (cam.y || 0) / 100, 1.85, 1);
  lens.updateProjectionMatrix();
  return lens;
}
const gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05;
gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
let W = 0, H = 0;
// 그림판 하나에 카메라 하나가 본 모습을 그린다. 그림자는 한 순간에 한 번만 다시 만든다
export function shoot(canvas, cam, near, fresh) {
  const w = canvas.width, h = canvas.height;
  if (w > W || h > H) { W = Math.max(W, w); H = Math.max(H, h); gl.setSize(W, H, false); }
  if (fresh) gl.shadowMap.needsUpdate = true;
  gl.setViewport(0, 0, w, h); gl.setScissor(0, 0, w, h); gl.setScissorTest(true);
  gl.render(scene, lensOf(cam, near));
  canvas.getContext('2d').drawImage(gl.domElement, 0, H - h, w, h, 0, 0, w, h);
}
