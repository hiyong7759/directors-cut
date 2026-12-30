import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { Hands } from './gestures.js';
import { GRIP, HOLD, grip } from './grip.js';

// 연기 지시에 쓰는 짧은 이름 → 캐릭터 파일 속 얼굴 모양
const SHAPES = {
  browAngry: 'BRW_Angry', browSad: 'BRW_Sorrow', browUp: 'BRW_Surprised', browSoft: 'BRW_Fun', browFun: 'BRW_Fun', browUpL: 'BRW_Surprised_L', browUpR: 'BRW_Surprised_R', browAngryL: 'BRW_Angry_L', browAngryR: 'BRW_Angry_R',
  eyeShut: 'EYE_Close', eyeAngry: 'EYE_Angry', eyeSad: 'EYE_Sorrow', eyeWide: 'EYE_Surprised', eyeSmile: 'EYE_Joy', eyeFun: 'EYE_Fun', eyeOpen: 'EYE_Spread', dull: 'EYE_Highlight_Hide',
  lipPress: 'MTH_Close', lipUp: 'MTH_Up', lipDown: 'MTH_Down', lipSmall: 'MTH_Small', lipWide: 'MTH_Large', mouthAngry: 'MTH_Angry', mouthSmile: 'MTH_Fun', mouthLaugh: 'MTH_Joy', mouthSad: 'MTH_Sorrow', mouthGasp: 'MTH_Surprised', smileL: 'MTH_Fun_L', smileR: 'MTH_Fun_R', sadL: 'MTH_Sorrow_L', sadR: 'MTH_Sorrow_R',
  a: 'MTH_A', i: 'MTH_I', u: 'MTH_U', e: 'MTH_E', o: 'MTH_O',
};
// 원래 파일의 모양은 좌우가 늘 같이 움직인다. 사람은 한쪽만 올리거나 웃을 때 속마음이 보이므로 반쪽 모양을 따로 만든다
const HALVES = ['BRW_Surprised', 'BRW_Angry', 'MTH_Fun', 'MTH_Sorrow'];
// 부위마다 움직이는 빠르기. 눈이 먼저, 눈썹이 다음, 입과 고개가 늦게 따라와야 한 번에 바뀌는 가면처럼 보이지 않는다
const SPEED = { eye: 13, brow: 8, lip: 7, talk: 22, head: 8.5, body: 5.5, gaze: 20, slow: 1.2 };
// 고개와 몸은 무게가 있어서 천천히 떠나고 천천히 멈춘다. 몸통은 고개보다 늦게 따라온다
const HEAVY = { turn: 'body', shift: 'body', yaw: 'head', pitch: 'head', roll: 'head', lean: 'body', shoulder: 'body', hand: 'head', fist: 'head' };
/** 배우마다 다른 얼굴 손질 */
export const LOOKS = { man: { chin: 0.009, eye: 0.95, mouth: [1.24, 1.2], nose: 1.8, sheen: 1, bulky: 1 }, woman: { chin: 0.0075, round: 0.0028, eye: 0.91, mouth: [1.3, 1.22], nose: 1.8, face: [1, 0.955, 0.965], body: [1, 1.05, 1.13], back: '#7d5350' } };
const REST = { turn: 0, shift: 0, yaw: 0, pitch: 0, roll: 0, lean: 0, shoulder: 0, lookX: 0, lookY: 0, blush: 0, tear: 0, shake: 0, wet: 0, fist: 0, hand: 0, breath: 1, blink: 1, dart: 1, burst: 0 }; // burst 소리치는 정도. 턱이 그만큼 더 벌어진다

/** 안쪽 머리만 회색으로 칠해져 있어 다른 사람 머리처럼 보인다. 색이 없는 어두운 부분을 머리 색으로 물들인다 */
const warms = new WeakMap();
function warm(map, color) {
  const s = map.image, key = String(color), had = warms.get(s)?.[key]; if (had) { const t = had.clone(); for (const k of ['flipY', 'wrapS', 'wrapT', 'colorSpace', 'channel', 'anisotropy']) t[k] = map[k]; t.needsUpdate = true; return t; } const c = document.createElement('canvas'); c.width = s.width; c.height = s.height; const g = c.getContext('2d'); g.drawImage(s, 0, 0); const d = g.getImageData(0, 0, c.width, c.height), a = d.data, t = new T.Color(color).getRGB({}, T.SRGBColorSpace);
  for (let i = 0; i < a.length; i += 4) { const hi = Math.max(a[i], a[i + 1], a[i + 2]), k = (1 - T.MathUtils.smoothstep((hi - Math.min(a[i], a[i + 1], a[i + 2])) / (hi || 1), 0.04, 0.12)) * (1 - T.MathUtils.smoothstep(hi, 170, 215)); if (!k) continue; ['r', 'g', 'b'].forEach((n, j) => { a[i + j] *= 1 - k + (k * t[n]) / 0.58; }); }
  g.putImageData(d, 0, 0); const out = new T.CanvasTexture(c); for (const k of ['flipY', 'wrapS', 'wrapT', 'colorSpace', 'channel', 'anisotropy']) out[k] = map[k]; if (!warms.has(s)) warms.set(s, {}); warms.get(s)[key] = out; return out;
}

/** 한글 글자의 모음을 입 모양으로 바꾼다. 입술이 닿는 첫소리(ㅁㅂㅃㅍ)는 앞에 다문 입을 넣는다 */
const VOWEL = ['a', 'e', 'a', 'e', 'o', 'e', 'o', 'e', 'o', 'a', 'e', 'e', 'o', 'u', 'o', 'e', 'i', 'u', 'u', 'i', 'i'];
export function mouths(line) {
  const out = [];
  for (const ch of line) {
    const c = ch.charCodeAt(0) - 0xac00;
    if (c >= 0 && c < 11172) out.push({ v: VOWEL[Math.floor(c / 28) % 21], lips: [6, 7, 8, 17].includes(Math.floor(c / 588)), n: 1 });
    else if (/[.…]/.test(ch)) out.push({ n: 1.6 }); else if (/[,?!]/.test(ch)) out.push({ n: 1.2 }); else if (ch === ' ') out.push({ n: 0.35 });
  }
  return out;
}

/** 어떤 모양을 켰을 때 움직이는 점들. 파일 안에 부위 이름이 없어서 이것으로 눈썹과 눈동자를 찾는다 */
function moved(mesh, name, least = 1e-5) {
  const src = mesh.geometry.morphAttributes.position[mesh.morphTargetDictionary[`Fcl_${name}`]], on = new Uint8Array(src.count);
  for (let i = 0; i < src.count; i++) if (Math.hypot(src.getX(i), src.getY(i), src.getZ(i)) > least) on[i] = 1; return on;
}

/** 원래 비율은 아이처럼 턱이 짧다. 눈 아래를 조금 늘려 어른 배우로 만든다. 눈은 줄이지 않는다. 줄이면 감을 때 안쪽 틈이 보인다 */
function grow(skins, irises, { chin, round = 0 }) {
  const seen = new Set(), at = irises.map((e) => e.y)[0];
  for (const m of skins) {
    const p = m.geometry.attributes.position; if (seen.has(p)) continue; seen.add(p);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const d = at - y, jaw = T.MathUtils.smoothstep(d, 0.05, 0.078) * (1 - T.MathUtils.smoothstep(d, 0.1, 0.125)); // 뾰족한 턱끝은 들어 올리고 양옆을 조금 채워 둥글린다
      p.setXYZ(i, x * (1 + jaw * round * 7), y - chin * T.MathUtils.smoothstep(d, 0.012, 0.075) * (1 - T.MathUtils.smoothstep(d, 0.1, 0.13)) + round * jaw * Math.exp(-((x / 0.012) ** 2)), z);
    }
    p.needsUpdate = true;
  }
}

/** 다문 입술 선의 높이. 입을 벌릴 때 아래로 내려가는 점 가운데 가장 위에 있다 */
function lipLine(skin, eyeY, front) {
  const g = skin.geometry, p = g.attributes.position, drop = g.morphAttributes.position[skin.morphTargetDictionary.Fcl_MTH_A], end = g.drawRange.count === Infinity ? g.index.count : g.drawRange.start + g.drawRange.count; let line = -9;
  for (let i = g.drawRange.start; i < end; i++) { const k = g.index.getX(i); if (Math.abs(p.getX(k)) < 0.012 && drop.getY(k) < -0.004 && eyeY - p.getY(k) < 0.1 && p.getZ(k) * front > 0.04) line = Math.max(line, p.getY(k)); }
  return line;
}

/** 눈에 비해 코와 입이 작아서 비율을 맞춘다. 표정 모양에도 똑같이 적용해야 눈을 감거나 입을 벌릴 때 틈이 안 생긴다 */
function balance(skins, irises, { eye, mouth, nose }) {
  const skin = skins.find((m) => /_Face_00_SKIN/.test([].concat(m.material)[0].name)), front = Math.sign(irises[0].z) || 1, eyeY = irises[0].y, line = lipLine(skin, eyeY, front), S = T.MathUtils.smoothstep, tip = eyeY - (eyeY - line) * 0.63;
  const move = (x, y, z) => {
    const f = z * front > 0 ? 1 : 0; let X = x, Y = y, Z = z;
    for (const e of irises) { const w = (1 - S(Math.hypot(x - e.x, (y - e.y) * 1.25), 0.027, 0.046)) * S(x * Math.sign(e.x), 0.002, 0.012) * f; X += (x - e.x) * (eye - 1) * w; Y += (y - e.y) * (eye - 1) * w; }
    const m = (1 - S(Math.hypot(x, (y - line) * 1.35), 0.014, 0.046)) * f; X += x * (mouth[0] - 1) * m; Y += (y - line) * (mouth[1] - 1) * m;
    const n = Math.exp(-((x / 0.0075) ** 2) - ((y - tip) / (y > tip ? 0.017 : 0.006)) ** 2) * f; Z += front * (nose - 1) * 0.005 * n; return [X, Y, Z];
  };
  const seen = new Set(); for (const s of skins) {
    const g = s.geometry, p = g.attributes.position; if (seen.has(p)) continue; seen.add(p); const base = p.array.slice(), at = (i) => [base[i * 3], base[i * 3 + 1], base[i * 3 + 2]], to = Array.from({ length: p.count }, (_, i) => move(...at(i)));
    for (const d of g.morphAttributes.position) { if (seen.has(d)) continue; seen.add(d); for (let i = 0; i < p.count; i++) { const dx = d.getX(i), dy = d.getY(i), dz = d.getZ(i); if (!dx && !dy && !dz) continue; const [x, y, z] = at(i), q = move(x + dx, y + dy, z + dz); d.setXYZ(i, q[0] - to[i][0], q[1] - to[i][1], q[2] - to[i][2]); } }
    to.forEach((q, i) => p.setXYZ(i, ...q)); p.needsUpdate = true;
  }
}

/** 앞머리가 눈을 덮으면 표정이 안 보인다. 눈앞으로 내려온 앞머리는 눈꺼풀 위까지 줄이고, 옆 가닥은 얼굴 옆으로 조금 물린다 */
function trimBangs(root, irises) {
  const front = Math.sign(irises[0].z) || 1, eye = irises[0], out = Math.abs(eye.x), S = T.MathUtils.smoothstep, geos = new Set(); root.traverse((o) => { if (o.isMesh && [].concat(o.material).some((m) => /HAIR/.test(m.name))) geos.add(o.geometry); });
  const top = eye.y + 0.055, stop = eye.y + 0.013, locks = [];
  // 가닥째로 옮겨야 중간이 꺾이지 않는다. 이어진 점끼리 묶어 가닥을 찾고, 끝이 눈앞에 있으면 앞머리, 바깥이면 옆머리로 본다
  for (const g of geos) {
    const p = g.attributes.position, up = Int32Array.from({ length: p.count }, (_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, same = new Map(); for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`; if (same.has(k)) up[find(i)] = find(same.get(k)); else same.set(k, i); }
    const x = g.index; for (let i = 0; i < x.count; i += 3) { const a = find(x.getX(i)); up[find(x.getX(i + 1))] = a; up[find(x.getX(i + 2))] = find(a); }
    const sets = new Map(); for (let i = 0; i < p.count; i++) { const k = find(i); if (!sets.has(k)) sets.set(k, []); sets.get(k).push(i); }
    for (const ids of sets.values()) { const at = ids.filter((i) => p.getY(i) < top && p.getY(i) > eye.y - 0.16 && p.getZ(i) * front > eye.z * front - 0.05); if (!at.length) continue; const tip = at.filter((i) => p.getY(i) < eye.y + 0.02), low = Math.min(...at.map((i) => p.getY(i))); if (!tip.length) continue; const mid = tip.reduce((s, i) => s + Math.abs(p.getX(i)), 0) / tip.length, near = Math.min(...tip.map((i) => Math.abs(p.getX(i)))); locks.push({ p, ids, low, bang: mid < out + 0.017 && low > eye.y - 0.1, near }); }
  }
  for (const { p, ids, low, bang, near } of locks) {
    const goal = stop - 0.005 + ((low * 1e4) % 1) * 0.008, k = Math.min(1, (top - goal) / (top - low)), push = bang ? 0 : Math.max(0, out + 0.024 - near);
    for (const i of ids) { const y = p.getY(i), x = p.getX(i), z = p.getZ(i); if (y > top) continue; if (bang) p.setY(i, top - (top - y) * k); else { const d = S(top - y, 0, 0.045); const ax = Math.abs(x) + push * d * 0.5, lim = out + 0.035; p.setX(i, Math.sign(x) * (ax < lim ? ax + (lim - ax) * 0.8 * d : ax)); p.setZ(i, z - front * 0.009 * d * S(z * front, eye.z * front - 0.05, eye.z * front - 0.01)); } } p.needsUpdate = true;
  }
}

function halve(mesh) {
  const g = mesh.geometry, d = mesh.morphTargetDictionary, pos = g.attributes.position;
  for (const name of HALVES) {
    const at = d[`Fcl_${name}`]; if (at === undefined) continue;
    for (const side of ['L', 'R']) {
      for (const kind of ['position', 'normal']) {
        const list = g.morphAttributes[kind]; if (!list) continue; const src = list[at], half = new Float32Array(src.count * 3);
        // 캐릭터가 바라보는 쪽 기준으로 왼쪽이 L
        for (let i = 0; i < src.count; i++) { const w = T.MathUtils.smoothstep((side === 'L' ? -1 : 1) * mesh.userData.front * pos.getX(i), -0.008, 0.008); half[i * 3] = src.getX(i) * w; half[i * 3 + 1] = src.getY(i) * w; half[i * 3 + 2] = src.getZ(i) * w; }
        list.push(new T.BufferAttribute(half, 3));
      }
      d[`Fcl_${name}_${side}`] = mesh.morphTargetInfluences.length; mesh.morphTargetInfluences.push(0);
    }
  }
}

const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
const BLUSH = () => paint(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, 'rgba(222,104,92,.5)'); r.addColorStop(0.35, 'rgba(226,110,97,.36)'); r.addColorStop(0.7, 'rgba(232,118,104,.1)'); r.addColorStop(1, 'rgba(240,120,110,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
});
const TRAIL = (out) => paint(64, 512, (g) => { // 뺨의 굴곡을 따라 바깥으로 휘었다가 턱으로 모이는 가는 물길
  const way = (w, c, blur, by = 0) => { g.filter = blur ? `blur(${blur}px)` : 'none'; g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.save(); g.translate(by, 0); g.beginPath(); g.moveTo(32 - out * 12, 6); g.bezierCurveTo(32 - out * 4, 130, 32 + out * 16, 230, 32 + out * 10, 350); g.quadraticCurveTo(32 + out * 6, 440, 32 - out * 2, 506); g.stroke(); g.restore(); };
  way(9, 'rgba(255,255,255,.2)', 2.4); way(4.5, 'rgba(255,255,255,.4)', 1); way(1.6, 'rgba(255,255,255,.85)', 0.5); g.globalCompositeOperation = 'source-in'; g.filter = 'none'; g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 512); g.globalCompositeOperation = 'destination-over'; way(3, 'rgba(150,96,90,.2)', 1.4, out * 3.6); /* 물길 양옆의 가는 그늘 */
});

/** 눈 흰자와 입안은 같은 재질을 쓴다. 입안만 어둡게 하고, 보랏빛 그늘이 짙게 칠해진 흰자는 맑게 되돌린다. 재질째 어둡게 하면 흰자까지 멍든 것처럼 보인다 */
const clears = new WeakMap(); function clear(map) {
  const s = map.image; if (!clears.has(s)) clears.set(s, (() => { const c = document.createElement('canvas'), W = (c.width = c.height = s.width / 2); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(s, 0, 0, W, W);
    const zone = (x, y, w, h, f) => { const d = g.getImageData(x * W, y * W, w * W, h * W), a = d.data; for (let i = 0; i < a.length; i += 4) f(a, i); g.putImageData(d, x * W, y * W); };
    zone(0.5, 0.25, 0.5, 0.25, (a, i) => { const l = (a[i] + a[i + 1] + a[i + 2]) / 3, v = 246 - (255 - l) * 0.34; a[i] = v + 2; a[i + 1] = v - 1; a[i + 2] = v - 1; }); zone(0.5, 0.75, 0.25, 0.25, (a, i) => { const tooth = a[i + 2] > 235 && a[i + 1] > 235, k = tooth ? [0.92, 0.87, 0.86] : [0.8, 0.66, 0.66]; for (let j = 0; j < 3; j++) a[i + j] *= k[j]; }); return c; })());
  const t = new T.CanvasTexture(clears.get(s)); for (const k of ['flipY', 'wrapS', 'wrapT', 'colorSpace', 'channel', 'anisotropy']) t[k] = map[k]; return t;
}

const PICTURES = {}, FILES = {};
export const unzip = async (bytes) => { const b = new Uint8Array(bytes, 0, 2); return b[0] === 0x1f && b[1] === 0x8b ? new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : bytes; };
export class Actor {
  /** 같은 샘플로 여러 명을 만들므로 파일은 한 번만 받는다. 압축해서 올린 파일이면 푼다 */
  static fetch(url, onBytes) {
    return (FILES[url] ||= (async () => {
      const res = await fetch(url); if (!res.ok) throw new Error(`배우 파일을 읽지 못했습니다 (${res.status})`); const parts = []; let got = 0; const reader = res.body.getReader();
      for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onBytes?.(got); } return unzip(await new Blob(parts).arrayBuffer());
    })().catch((e) => { delete FILES[url]; throw e; }));
  }
  /** ready는 얼굴을 손질하기 전에 얼굴형, 머리, 옷을 바꿀 기회다 */
  static async load(url, onBytes, look, ready) {
    const loader = new GLTFLoader(); loader.register((p) => { p.sourceCache = PICTURES[url] ||= {}; return new VRMLoaderPlugin(p); }); // 그림은 한 번만 풀어 여러 배우가 나눠 쓴다. 배우마다 풀면 한 명에 몇 초씩 걸린다
    const bytes = await Actor.fetch(url, onBytes);
    const gltf = await loader.parseAsync(bytes, ''); await ready?.(gltf.userData.vrm); return new Actor(gltf.userData.vrm, look);
  }

  constructor(vrm, look = LOOKS.man) {
    this.vrm = vrm; this.root = vrm.scene; this.now = { ...REST }; this.goal = { ...REST }; this.face = {}; this.want = {}; this.talk = {}; this.t = 0; this.nextBlink = 1.4; this.blinkAt = -9; this.dart = [0, 0]; this.nextDart = 0.8; this.seed = 7; this.speed = {};
    for (const k in SHAPES) this.face[k] = 0;
    VRMUtils.rotateVRM0(vrm); this.root.updateMatrixWorld(true); this.skins = [];
    vrm.scene.traverse((o) => { o.frustumCulled = false; if (/skirt|mini/.test(o.name) && o.morphTargetInfluences) (this.skirts ||= []).push(o); if (!o.morphTargetDictionary) return; o.userData.front = vrm.meta.metaVersion === '0' ? -1 : 1; this.skins.push(o); });
    const part = this.skins.find((m) => moved(m, 'EYE_Iris_Hide').some(Boolean)), on = moved(part, 'EYE_Iris_Hide'), p = part.geometry.attributes.position, box = [new T.Box3(), new T.Box3()], v = new T.Vector3();
    for (let i = 0; i < p.count; i++) if (on[i]) box[p.getX(i) > 0 ? 0 : 1].expandByPoint(v.fromBufferAttribute(p, i)); this.irises = box.map((b) => b.getCenter(new T.Vector3())); this.irisSize = box[0].max.y - box[0].min.y;
    grow(this.skins, this.irises, look); balance(this.skins, this.irises, look); trimBangs(this.root, this.irises);
    const seen = new Set(); for (const m of this.skins) { if (seen.has(m.geometry)) { m.geometry.morphAttributes.position.length !== m.morphTargetInfluences.length && halveNames(m); continue; } seen.add(m.geometry); halve(m); }
    this.look = look; this.hands = {}; this.beats = []; this.arms = new Hands(this); this.front = vrm.meta.metaVersion === '0' ? -1 : 1; this.tempo = 0; const at = (n) => this.bone(n).getWorldPosition(new T.Vector3()); this.home = this.bone('hips').position.clone(); const y = Object.fromEntries(['hips', 'leftUpperLeg', 'leftLowerLeg', 'leftFoot'].map((n) => [n, at(n).y]));
    this.sizes = { hips: y.hips, leg: y.leftUpperLeg - y.leftFoot, shin: y.leftLowerLeg - y.leftFoot, foot: y.leftFoot, gap: y.hips - y.leftUpperLeg }; this.body = { sit: 0, walk: 0, run: 0, stride: 0, left: 0, right: 0 }; this.girth(); this.slit(); this.tone(look); this.brows(); this.decals(); this.stance(); this.pose('stand');
    // 파일에 적힌 눈 움직임 폭이 좁아 곁눈질이 안 보인다. 감독이 정한 각도만큼 눈동자가 가게 한다
    const a = vrm.lookAt.applier; for (const k of ['rangeMapHorizontalInner', 'rangeMapHorizontalOuter']) { a[k].inputMaxValue = 40; a[k].outputScale = 13; } for (const k of ['rangeMapVerticalDown', 'rangeMapVerticalUp']) { a[k].inputMaxValue = 30; a[k].outputScale = 11; }
  }

  /** 원래 재질은 그늘 색이 밝은 색과 같아 얼굴이 납작하고, 얼굴과 목의 색이 다르다. 살과 머리에 부드러운 그늘을 넣고 머리카락 그림자가 얼굴에 지게 한다 */
  tone({ sheen, back, face = [1, 1, 1], body = face }) {
    const skin = this.skins.find((m) => /_Face_00_SKIN/.test([].concat(m.material)[0].name)), g = skin.geometry, p = g.attributes.position, n = g.attributes.normal, all = g.index, start = g.drawRange.start, end = g.drawRange.count === Infinity ? all.count : start + g.drawRange.count, key = (i) => `${Math.round(p.getX(i) * 4e4)},${Math.round(p.getY(i) * 4e4)},${Math.round(p.getZ(i) * 4e4)}`;
    // 얼굴 면의 방향을 이웃끼리 고르게 해서 그늘이 얼룩지지 않게 한다
    const near = new Map(), used = new Set(); let dir = new Map(); for (let i = start; i < end; i += 3) { const f = [all.getX(i), all.getX(i + 1), all.getX(i + 2)], ks = f.map(key); f.forEach((v, j) => { used.add(v); if (!near.has(ks[j])) { near.set(ks[j], new Set()); dir.set(ks[j], new T.Vector3()); } dir.get(ks[j]).add(new T.Vector3().fromBufferAttribute(n, v)); ks.forEach((k) => near.get(ks[j]).add(k)); }); }
    for (const v of dir.values()) v.normalize(); for (let k = 0; k < 9; k++) { const next = new Map(); for (const [a, list] of near) { const s = new T.Vector3(); for (const b of list) s.add(dir.get(b)); next.set(a, s.normalize()); } dir = next; }
    for (const v of used) { const d = dir.get(key(v)); n.setXYZ(v, d.x, d.y, d.z); } n.needsUpdate = true;
    for (const list of new Set(this.skins.map((m) => m.geometry.morphAttributes.normal).filter(Boolean))) for (const a of list) a.array.fill(0);
    const gloss = paint(256, 256, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, 256, 256); c.filter = 'blur(7px)'; c.lineCap = 'round'; c.strokeStyle = '#75675f'; c.lineWidth = 17; c.beginPath(); c.arc(128, 150, 92, Math.PI * 1.13, Math.PI * 1.74); c.stroke(); }); gloss.flipY = false; // 윗머리에 띠처럼 맺히는 윤기
    this.root.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) {
      const u = m.uniforms, name = m.name || ''; if (/FaceMouth/.test(name) && u?.litFactor && u.map.value?.image && !m.isOutline) { u.map.value = u.shadeMultiplyTexture.value = clear(u.map.value); u.litFactor.value.setRGB(1, 1, 1); u.shadeColorFactor.value.set('#cfc4c6'); m.uniformsNeedUpdate = true; } // 입안이 밝으면 크게 벌려도 다문 것처럼 보인다
      if (!u?.shadeColorFactor || m.isOutline) { if (m.isOutline) u.outlineColorFactor?.value.set(/HAIR/.test(name) ? '#1a1212' : m.userData.sewn && /CLOTH/.test(name) ? '#231d28' : '#7a4438'); continue; }
      const kind = /_SKIN/.test(name) ? 'skin' : /HAIR/.test(name) ? 'hair' : /CLOTH/.test(name) ? 'cloth' : null; o.castShadow = !!kind; o.receiveShadow = !!kind && !o.userData.flat; if (!kind) continue;
      u.shadeMultiplyTexture.value = u.map.value; u.shadeColorFactor.value.set({ skin: /Body/.test(name) ? '#edc6ba' : '#e0a48f', hair: '#8d8088', cloth: '#9a97a6' }[kind]); u.shadingToonyFactor.value = { skin: 0.42, hair: 0.3, cloth: 0.35 }[kind]; u.shadingShiftFactor.value = { skin: 0.12, hair: -0.05, cloth: 0 }[kind];
      u.parametricRimColorFactor.value.set({ skin: '#3a2a26', hair: '#4a4650', cloth: '#2a2a30' }[kind]); u.parametricRimFresnelPowerFactor.value = 4; u.parametricRimLiftFactor.value = 0; u.rimLightingMixFactor.value = 1; if (kind === 'skin') u.litFactor.value.setRGB(...(/Body/.test(name) ? body : face)); if (kind === 'hair' && back) u.map.value = u.shadeMultiplyTexture.value = warm(u.map.value, back); if (kind === 'hair' && sheen) { u.matcapTexture.value = gloss; u.matcapFactor.value.set('#ffffff'); } m.uniformsNeedUpdate = true;
    } });
  }

  /** 눈마다 뜬 높이와 검은자 크기를 재 둔다. 눈이 가는 배우는 조금만 치떠도 흰자만 남아서, 배우마다 움직일 수 있는 폭이 다르다 */
  slit() {
    const skin = this.skins.find((m) => /_Face_00_SKIN/.test([].concat(m.material)[0].name)), g = skin.geometry, p = g.attributes.position, front = Math.sign(this.irises[0].z) || 1, e = this.irises[0], all = g.index, start = g.drawRange.start, end = g.drawRange.count === Infinity ? all.count : start + g.drawRange.count, near = [];
    for (let i = start; i < end; i += 3) { const f = [all.getX(i), all.getX(i + 1), all.getX(i + 2)]; if (f.some((k) => p.getZ(k) * front > 0 && Math.abs(p.getY(k) - e.y) < 0.045 && p.getX(k) * e.x > 0)) near.push(...f); }
    const lid = new T.Mesh(new T.BufferGeometry().setAttribute('position', p).setIndex(near), new T.MeshBasicMaterial({ side: T.DoubleSide })), ray = new T.Raycaster(), hit = (y) => { ray.set(new T.Vector3(e.x, y, front), new T.Vector3(0, 0, -front)); return !!ray.intersectObject(lid)[0]; };
    const edge = (way) => { let y = e.y; while (Math.abs(y - e.y) < 0.03 && !hit(y)) y += way * 0.0004; let best = -1, far = 9; for (const k of new Set(near)) { const d = Math.hypot(p.getX(k) - e.x, p.getY(k) - y, (p.getZ(k) - e.z) * 0.3); if (d < far) { far = d; best = k; } } const by = {}; for (const n in SHAPES) if (n.startsWith('eye') || n.startsWith('brow')) { const i = skin.morphTargetDictionary[`Fcl_${SHAPES[n]}`], a = i === undefined ? null : g.morphAttributes.position[i]; if (a && Math.abs(a.getY(best)) > 1e-5) by[n] = a.getY(best); } return { y, by }; };
    const bone = this.vrm.humanoid.getRawBoneNode(e.x * this.bone('leftUpperArm').getWorldPosition(new T.Vector3()).x > 0 ? 'leftEye' : 'rightEye'), c = skin.localToWorld(e.clone()); this.eye = { top: edge(1), low: edge(-1), y: e.y, r: this.irisSize / 2, arm: bone ? Math.abs(c.z - bone.getWorldPosition(new T.Vector3()).z) : 0.02 }; this.eye.slim = 1 - T.MathUtils.smoothstep(this.eye.top.y - this.eye.low.y, 0.008, 0.0165);
  }
  /** 검은자가 눈꺼풀 뒤로 숨지 않는 만큼만 눈을 올리고 내린다. 감는 동안에는 눈꺼풀을 따라 내려간다. 돌려주는 값은 눈의 각도(아래가 +) */
  seen(pitch) {
    const E = this.eye, w = this.lids; if (!E || !w) return pitch; const at = (d) => { let y = d.y; for (const k in d.by) y += Math.min(1, Math.max(0, w[k] || 0)) * d.by[k]; return y; }, low = at(E.low), top = Math.max(low + 0.0008, at(E.top)), least = Math.max(top - E.r * 0.7, low - E.r * 0.1), most = Math.max(least, Math.min(top - E.r * 0.08, low + E.r * 1.08)), y = T.MathUtils.clamp(E.y - Math.sin((T.MathUtils.clamp(pitch, -30, 30) * 11) / 30 * T.MathUtils.DEG2RAD) * E.arm, least, most); // 검은자 윗부분은 늘 눈꺼풀에 조금 덮이고, 가운데는 눈 안에 남는다
    return (Math.asin(T.MathUtils.clamp((E.y - y) / E.arm, -0.2, 0.2)) * T.MathUtils.RAD2DEG * 30) / 11;
  }

  /** 몸통 둘레를 4cm 높이마다 잰다. 옷과 배를 더한 크기라서, 팔을 접을 때 팔꿈치와 손목이 몸속으로 들어가지 않게 하는 데 쓴다 */
  girth() {
    const chest = this.vrm.humanoid.getRawBoneNode('chest').getWorldPosition(new T.Vector3()), trunk = new Set(['hips', 'spine', 'chest', 'upperChest'].map((n) => this.vrm.humanoid.getRawBoneNode(n)).filter(Boolean)), v = new T.Vector3(), rows = Array.from({ length: 14 }, () => ({ w: 0, f: 0, b: 0 })), big = this.root.scale.x;
    this.root.traverse((o) => { if (!o.isSkinnedMesh || o.name.includes('HAIR') || !o.geometry.attributes.skinIndex) return; const g = o.geometry, p = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight, on = o.skeleton.bones.map((b) => trunk.has(b)); if (!on.some(Boolean)) return; for (let i = 0; i < p.count; i += 2) { let k = 0; for (let m = 0; m < 4; m++) if (on[J.getComponent(i, m)]) k += W.getComponent(i, m); if (k < 0.75) continue; v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).sub(chest); const q = rows[Math.round((v.y / big + 0.36) / 0.04)]; if (!q) continue; q.w = Math.max(q.w, Math.abs(v.x) / big); q.f = Math.max(q.f, v.z / big); q.b = Math.min(q.b, v.z / big); } });
    this.trunk = rows;
  }
  /** 가슴뼈 기준 자리 p가 몸통에 얼마나 파묻혔는지. 0보다 크면 속이다 */
  inside(p, more = 0) { const q = this.trunk?.[Math.round((p.y + 0.36) / 0.04)]; if (!q || q.w < 0.05) return -1; const mid = (q.f + q.b) / 2, deep = (q.f - q.b) / 2 + more; return 1 - Math.hypot(p.x / (q.w * 0.94 + more), (p.z - mid) / deep); }

  random() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; } // 같은 연기는 다시 틀어도 똑같아야 하므로 정해진 차례로만 뽑는다
  bone(n) { return this.vrm.humanoid.getNormalizedBoneNode(n); }

  /** 눈썹은 앞머리에 가려도 보여야 표정이 읽힌다. 만화처럼 머리카락 위에 한 번 더 그린다 */
  brows() {
    this.overlays = []; this.window();
    for (const m of this.skins) {
      const on = moved(m, 'BRW_Angry'), g = m.geometry, far = (name, i) => { const s = g.morphAttributes.position[m.morphTargetDictionary[`Fcl_${name}`]]; return Math.hypot(s.getX(i), s.getY(i), s.getZ(i)); }; on.forEach((v, i) => { if (v && far('EYE_Close', i) > far('BRW_Angry', i)) on[i] = 0; }); // 눈 안쪽 살도 눈썹을 따라 조금 움직인다. 같이 덧그리면 눈가에 회색 얼룩이 진다
      const all = g.index, range = g.groups.length ? null : g.drawRange, pick = []; const from = range?.start || 0, to = Math.min(all.count, from + (range?.count ?? Infinity));
      for (let i = from; i < to; i += 3) { const [a, b, c] = [all.getX(i), all.getX(i + 1), all.getX(i + 2)]; if (on[a] && on[b] && on[c]) pick.push(a, b, c); }
      if (pick.length) this.lay(m, pick, { opacity: 0.95, color: '#8d8280', side: T.DoubleSide }, 60);
    }
  }

  /** 눈썹 둘레의 앞머리를 옅게 해서 눈썹이 비쳐 보이게 한다. 이마 살을 머리카락 위에 반투명하게 덧그리는 방식이다 */
  window() {
    const brow = this.skins.find((m) => moved(m, 'BRW_Angry').some(Boolean)), on = moved(brow, 'BRW_Angry'), bp = brow.geometry.attributes.position, box = [new T.Box3(), new T.Box3()], v = new T.Vector3(); for (let i = 0; i < bp.count; i++) if (on[i]) box[bp.getX(i) > 0 ? 0 : 1].expandByPoint(v.fromBufferAttribute(bp, i));
    const mid = box.map((b) => b.getCenter(new T.Vector3())), half = box[0].getSize(new T.Vector3()), m = this.skins.find((x) => /_Face_00_SKIN/.test([].concat(x.material)[0].name)), g = m.geometry, p = g.attributes.position, tone = new Float32Array(p.count * 4), pick = [], all = g.index, end = g.drawRange.count === Infinity ? all.count : g.drawRange.start + g.drawRange.count;
    for (let i = 0; i < p.count; i++) { const d = Math.min(...mid.map((c) => Math.hypot((p.getX(i) - c.x) / (half.x * 0.52), (p.getY(i) - c.y + 0.002) / 0.017))); tone.set([1, 1, 1, (1 - T.MathUtils.smoothstep(d, 0.45, 1.15)) * (p.getZ(i) * mid[0].z > 0 ? 1 : 0)], i * 4); }
    for (let i = g.drawRange.start; i < end; i += 3) { const f = [all.getX(i), all.getX(i + 1), all.getX(i + 2)]; if (f.some((k) => tone[k * 4 + 3] > 0)) pick.push(...f); }
    this.lay(m, pick, { opacity: 0.18, color: '#d9cfc9', vertexColors: true }, 59, { color: new T.BufferAttribute(tone, 4) });
  }
  lay(m, pick, look, order, extra = {}, lift = 0.055) {
    const src = [].concat(m.material)[0], g = m.geometry, geo = new T.BufferGeometry(); Object.assign(geo.attributes, g.attributes, extra); Object.assign(geo.morphAttributes, g.morphAttributes); geo.morphTargetsRelative = g.morphTargetsRelative; geo.setIndex(pick);
    const mat = new T.MeshBasicMaterial({ map: src.map || src.uniforms?.map?.value, transparent: true, depthWrite: false, side: T.FrontSide, ...look });
    // 머리카락 두께만큼만 앞으로 당겨 그린다. 아예 맨 위에 그리면 손이나 다른 배우까지 뚫고 보인다
    mat.customProgramCacheKey = () => `lift${lift}`; mat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n vec4 nearer = mvPosition; nearer.z += ${lift.toFixed(4)}; nearer = projectionMatrix * nearer; gl_Position.z = nearer.z / nearer.w * gl_Position.w;`); };
    const o = new T.SkinnedMesh(geo, mat); o.bind(m.skeleton, m.bindMatrix); o.morphTargetInfluences = m.morphTargetInfluences; o.morphTargetDictionary = m.morphTargetDictionary; o.renderOrder = order; o.frustumCulled = false; m.parent.add(o); o.position.copy(m.position); o.quaternion.copy(m.quaternion); o.scale.copy(m.scale); this.overlays.push(o);
  }

  /** 홍조와 눈물 길을 얼굴 굴곡에 붙인다 */
  decals() {
    const head = this.vrm.humanoid.getRawBoneNode('head'), eyes = this.irises.map((e) => this.skins[0].localToWorld(e.clone()));
    const skin = this.skins.find((m) => (Array.isArray(m.material) ? m.material : [m.material]).some((x) => /Face_00_SKIN|_Face_/.test(x.name))) || this.skins.at(-1), ray = new T.Raycaster(), wide = Math.abs(eyes[0].x - eyes[1].x);
    const stick = (x, y, w, h, map, turn = 0) => {
      ray.set(new T.Vector3(x, y, 1), new T.Vector3(0, 0, -1)); const hit = ray.intersectObject(skin)[0]; if (!hit) return null;
      const m = new T.Mesh(new DecalGeometry(skin, hit.point, new T.Euler(0, Math.sign(x) * 0.35, turn), new T.Vector3(w, h, 0.05)), new T.MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
      const p = m.geometry.attributes.position, n = m.geometry.attributes.normal; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 0.0006, p.getY(i) + n.getY(i) * 0.0006, p.getZ(i) + n.getZ(i) * 0.0006);
      m.renderOrder = 3; this.root.parent?.add(m); head.attach(m); return m;
    };
    this.well(skin, ray); this.nose(skin);
    const blush = BLUSH(); this.blushes = eyes.map((e) => stick(e.x * 1.1, e.y - wide * 0.43, wide * 1.15, wide * 0.5, blush, -Math.sign(e.x) * 0.16)).filter(Boolean);
    // 눈물은 얼굴에 드는 빛을 그대로 받는다. 스스로 빛나는 재질로 그리면 어두운 장면에서 형광등처럼 보인다
    this.trails = eyes.map((e) => { const m = stick(e.x * 1.1, e.y - wide * 0.57, 0.016, wide * 0.94, null); if (!m) return null; m.material.dispose(); m.material = new T.MeshPhongMaterial({ map: TRAIL(Math.sign(e.x)), color: new T.Color('#f2e6e2').multiplyScalar(2.3), specular: '#aab0b6', shininess: 90, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }); m.receiveShadow = true; m.userData.run = { value: 0 };
      m.material.onBeforeCompile = (s) => { s.uniforms.run = m.userData.run; s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vDown; void main() { vDown = 1.0 - uv.y;'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float run; varying float vDown; void main() {').replace('#include <opaque_fragment>', 'float bead = exp( - pow( ( vDown - run + 0.02 ) * 22.0, 2.0 ) ); diffuseColor.a *= ( 0.42 + 0.9 * bead ) * ( 1.0 - smoothstep( run - 0.01, run + 0.012, vDown ) ) * smoothstep( 0.0, 0.05, vDown ); outgoingLight *= 1.15 + 1.7 * bead;\n#include <opaque_fragment>'); }; return m; }).filter(Boolean);
  }

  /** 아래 눈꺼풀에 고인 눈물. 눈꺼풀 선을 따라 그려서 눈을 움직이면 같이 움직인다 */
  well(skin, ray) {
    const g = skin.geometry, p = g.attributes.position, uv = new Float32Array(p.count * 2), pick = [], all = g.index, start = g.drawRange.start, end = g.drawRange.count === Infinity ? all.count : start + g.drawRange.count, front = Math.sign(this.irises[0].z) || 1, half = 0.022, lids = [];
    // 눈 둘레의 면만 떼어 내 재면 배우 한 명을 부르는 시간이 크게 준다
    const near = []; for (let i = start; i < end; i += 3) { const f = [all.getX(i), all.getX(i + 1), all.getX(i + 2)]; if (f.some((k) => p.getZ(k) * front > 0 && Math.abs(p.getY(k) - this.irises[0].y) < 0.045)) near.push(...f); } const eyelid = new T.Mesh(new T.BufferGeometry().setAttribute('position', p).setIndex(near), [].concat(skin.material)[0]); eyelid.matrixWorld.copy(skin.matrixWorld);
    for (const e of this.irises) { const line = []; for (let i = -8; i <= 8; i++) { const x = e.x + (i / 8) * half; let y = e.y; for (; y > e.y - 0.03; y -= 0.0006) { ray.set(skin.localToWorld(new T.Vector3(x, y, front)), new T.Vector3(0, 0, -front).transformDirection(skin.matrixWorld)); if (ray.intersectObject(eyelid)[0]) break; } line.push(y); } lids.push(line); }
    for (let i = 0; i < p.count; i++) { const k = p.getX(i) * this.irises[0].x > 0 ? 0 : 1, e = this.irises[k], u = ((p.getX(i) - e.x) / half) * 8 + 8, c = T.MathUtils.clamp(u, 0, 16), a = Math.min(15, Math.floor(c)), y = lids[k][a] + (lids[k][a + 1] - lids[k][a]) * (c - a); uv[i * 2] = u / 16; uv[i * 2 + 1] = (p.getY(i) - y) / 0.012 + 0.75; if (p.getZ(i) * front < 0) uv[i * 2] = 9; }
    for (let i = start; i < end; i += 3) { const f = [all.getX(i), all.getX(i + 1), all.getX(i + 2)]; if (f.some((k) => uv[k * 2] > -0.1 && uv[k * 2] < 1.1 && uv[k * 2 + 1] > -0.2 && uv[k * 2 + 1] < 1.6)) pick.push(...f); }
    const map = paint(256, 64, (c) => { c.filter = 'blur(1.5px)'; c.lineCap = 'round'; for (const [w, s] of [[11, 'rgba(150,185,220,.55)'], [4, 'rgba(255,255,255,.95)']]) { c.lineWidth = w; c.strokeStyle = s; c.beginPath(); c.moveTo(52, 20); c.lineTo(204, 20); c.stroke(); } });
    this.lay(skin, pick, { map, opacity: 0 }, 5, { uv: new T.BufferAttribute(uv, 2) }, 0.002); this.pool = this.overlays.pop();
    const sore = paint(256, 64, (c) => { c.filter = 'blur(5px)'; c.lineCap = 'round'; c.lineWidth = 15; c.strokeStyle = 'rgba(196,84,78,.8)'; c.beginPath(); c.moveTo(34, 34); c.quadraticCurveTo(128, 30, 222, 34); c.stroke(); }); this.lay(skin, pick, { map: sore, opacity: 0 }, 4, { uv: new T.BufferAttribute(uv, 2) }, 0.002); this.sore = this.overlays.pop(); // 울기 전에 눈가가 먼저 붉어진다
  }

  /** 원래 얼굴은 코가 거의 안 보인다. 가까이 찍으면 비어 보여서 콧대 한쪽 그늘, 코끝 아래 그늘, 콧방울을 옅게 그려 넣는다 */
  nose(skin) {
    const g = skin.geometry, p = g.attributes.position, front = Math.sign(this.irises[0].z) || 1, eyeY = this.irises[0].y, all = g.index, start = g.drawRange.start, end = g.drawRange.count === Infinity ? all.count : start + g.drawRange.count; let tip = null;
    for (let i = 0; i < p.count; i++) { const dy = eyeY - p.getY(i); if (Math.abs(p.getX(i)) < 0.006 && dy > 0.012 && dy < 0.05 && (!tip || p.getZ(i) * front > tip.z)) tip = { y: p.getY(i), z: p.getZ(i) * front }; }
    if (!tip) return; const w = 0.05 * this.look.nose, h = 0.06 * (0.6 + this.look.nose * 0.4), uv = new Float32Array(p.count * 2), pick = [], in1 = (k) => Math.abs(uv[k * 2] - 0.5) < 0.6 && Math.abs(uv[k * 2 + 1] - 0.5) < 0.6;
    for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getZ(i) * front > 0 ? (p.getX(i) * front) / w + 0.5 : 9; uv[i * 2 + 1] = (p.getY(i) - tip.y) / h + 0.3; }
    for (let i = start; i < end; i += 3) { const f = [all.getX(i), all.getX(i + 1), all.getX(i + 2)]; if (f.some(in1)) pick.push(...f); }
    const map = paint(400, 480, (c) => {
      const Y = 480 * 0.7, soft = (blur, color, draw) => { c.save(); c.filter = `blur(${blur}px)`; c.fillStyle = c.strokeStyle = color; c.lineCap = 'round'; c.beginPath(); draw(); c.restore(); };
      soft(9, 'rgba(186,112,92,.24)', () => { c.moveTo(188, Y - 215); c.quadraticCurveTo(176, Y - 90, 168, Y - 14); c.lineTo(186, Y + 2); c.quadraticCurveTo(190, Y - 100, 196, Y - 215); c.fill(); }); // 콧대 한쪽 그늘
      soft(6, 'rgba(170,92,74,.5)', () => { c.moveTo(166, Y + 12); c.quadraticCurveTo(200, Y + 44, 234, Y + 12); c.quadraticCurveTo(200, Y + 24, 166, Y + 12); c.fill(); }); // 코끝 아래
      soft(1.6, 'rgba(120,58,46,.7)', () => { c.lineWidth = 4; c.moveTo(177, Y + 20); c.quadraticCurveTo(184, Y + 15, 190, Y + 21); c.moveTo(210, Y + 21); c.quadraticCurveTo(216, Y + 15, 223, Y + 20); c.stroke(); }); // 콧구멍 선
      soft(5, 'rgba(255,255,255,.3)', () => { c.ellipse(204, Y - 14, 7, 9, 0, 0, 7); c.fill(); });
    });
    this.lay(skin, pick, { map }, 4, { uv: new T.BufferAttribute(uv, 2) }, 0.0015); this.lips(skin);
  }

  /** 원래 얼굴은 입이 선 하나뿐이다. 입술 빛깔과 아랫입술 밑 그늘을 옅게 넣는다. 살에 붙어 있어 입을 벌리면 같이 벌어진다 */
  lips(skin) {
    const g = skin.geometry, p = g.attributes.position, front = Math.sign(this.irises[0].z) || 1, all = g.index, start = g.drawRange.start, end = g.drawRange.count === Infinity ? all.count : start + g.drawRange.count, line = lipLine(skin, this.irises[0].y, front); if (line < 0) return;
    const w = 0.07 * this.look.mouth[0], h = 0.05 * this.look.mouth[1], uv = new Float32Array(p.count * 2), pick = [], in1 = (k) => Math.abs(uv[k * 2] - 0.5) < 0.6 && Math.abs(uv[k * 2 + 1] - 0.5) < 0.6;
    for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getZ(i) * front > 0 ? (p.getX(i) * front) / w + 0.5 : 9; uv[i * 2 + 1] = (p.getY(i) - line) / h + 0.5; }
    for (let i = start; i < end; i += 3) { const f = [all.getX(i), all.getX(i + 1), all.getX(i + 2)]; if (f.some(in1)) pick.push(...f); }
    const map = paint(448, 320, (c) => { const spot = (blur, color, x, y, a, b) => { c.filter = `blur(${blur}px)`; c.fillStyle = color; c.beginPath(); c.ellipse(x, y, a, b, 0, 0, 7); c.fill(); };
      spot(6, 'rgba(206,104,92,.34)', 224, 151, 58, 8); spot(7, 'rgba(210,104,94,.40)', 224, 171, 54, 12); spot(5, 'rgba(255,240,234,.32)', 220, 172, 20, 4); spot(8, 'rgba(172,96,78,.26)', 224, 203, 42, 7); });
    this.lay(skin, pick, { map }, 4, { uv: new T.BufferAttribute(uv, 2) }, 0.001);
  }

  /** 편히 내린 팔. 팔꿈치는 조금 굽고 두 팔이 똑같지 않다 */
  stance(fist = 0) {
    const f = this.vrm.meta.metaVersion === '0' ? 1 : -1, B = this.look.bulky ? 1 : 0, sway = Math.sin(this.t * 0.42 + this.tempo) * 0.012;
    for (const [s, d] of [['left', 1], ['right', -1]]) {
      const own = ((this.tempo * 7 + (d > 0 ? 3 : 0)) % 5) / 5; this.bone(`${s}UpperArm`).rotation.set(0.04 + f * 0.05 * own, 0, d * f * (1.38 - (this.look.coat ?? B) * 0.09 + d * sway)); this.bone(`${s}LowerArm`).rotation.set(-0.9 * f, -d * f * (0.2 + 0.12 * own + fist * 0.12), d * f * 0.05); this.bone(`${s}Hand`).rotation.set(-0.9 * 0.5 * f, -d * f * 0.02, d * f * 0.1); this.curl(s, 0.36 + fist * 0.82, 0.5 + fist * 0.72); // 내린 손은 손등이 앞을 보고 손가락이 살짝 말린다
    }
  }
  /** 손가락을 굽힌다. 0 펴기, 1 주먹. index 집게손가락, rest 나머지 */
  curl(side, index, rest, mix = 1) {
    const m = (side === 'left' ? 1 : -1) * (this.vrm.meta.metaVersion === '0' ? 1 : -1);
    [['Index', index], ['Middle', rest * 0.92], ['Ring', rest], ['Little', rest * 1.08]].forEach(([k, c]) => { for (const [j, a] of [['Proximal', 1.15], ['Intermediate', 1.35], ['Distal', 0.8]]) { const b = this.bone(`${side}${k}${j}`); if (b) b.rotation.z += (m * a * Math.min(1.15, c) - b.rotation.z) * mix; } });
  }

  /** 몸 자세를 바꾼다. 표정과 고개 연기는 그대로 이어진다
   *  stand 서기, sit 앉기, walk 제자리걸음, listen 두 손을 모으고 듣기, phone 오른손으로 전화 받기, hold 오른손에 물건 들기, reach 앞으로 손 뻗기, table 앉아서 두 손을 탁자에, folded 팔짱
   *  seat 방석 높이(m), table 탁자 높이(m), pace 걷는 속도(m/s). 평소의 1.9배쯤이면 저절로 뛴다. run(0~1)으로 직접 정해도 된다. 앉은 채로 전화를 받으려면 { sit: true }를 준다 */
  pose(name, { sit = name === 'sit' || name === 'table', seat = 0.47, table = 0.74, pace, run = pace ? T.MathUtils.clamp((pace / this.pace - 1.45) / 0.45, 0, 1) : 0 } = {}) {
    const V = (x, y, z) => new T.Vector3(x, y, z), k = 1 / (this.root.scale.x || 1), bone = (n) => this.bone(n), hip = bone('hips'), up = this.sizes, floor = (sit ? seat * k + 0.085 : up.hips), B = this.look.bulky ? 1 : 0;
    const flat = { finger: V(0.35, -0.05, 1), palm: V(0.1, -1, 0), pole: V(-1, -0.5, -0.4), open: true }, arms = { stand: null, walk: null,
      sit: [{ from: hip, at: V(-0.088 - B * 0.012, 0.1 + B * 0.012, 0.26), finger: V(0.22, -0.16, 1), palm: V(0.16, -1, -0.1), pole: V(-0.55, -0.35, -0.9) }], table: [{ from: hip, at: V(-0.055, table * k - floor + 0.062, 0.325 + B * 0.02), ...flat, finger: V(0.9, -0.12, 0.45), pole: V(-0.7, -0.8, -0.3) }, { from: hip, at: V(-0.085, table * k - floor + 0.042, 0.30 + B * 0.02), ...flat, finger: V(0.95, -0.04, 0.4), pole: V(-0.7, -0.8, -0.3) }],
      listen: [{ from: hip, at: V(-0.055, 0.0, 0.15 + B * 0.02), finger: V(0.85, -0.55, 0.1), palm: V(0.1, 0, -1), pole: V(-0.75, -0.8, -0.4) }, { from: hip, at: V(-0.065, 0.025, 0.175 + B * 0.02), finger: V(0.8, -0.6, 0.1), palm: V(0.1, 0, -1), pole: V(-0.75, -0.8, -0.4) }],
      reach: [{ from: hip, at: V(-0.10, sit ? table * k - floor + 0.06 : 0.12, 0.50), finger: V(0.1, -0.12, 1), palm: V(0.15, -1, 0), pole: V(-0.8, -0.7, -0.2), open: true }, null], ...HOLD(bone, V, B, sit), folded: [{ from: bone('chest'), at: V(0.075, -0.02, 0.165 + B * 0.03), finger: V(0.95, 0.25, -0.15), palm: V(0, -0.3, -1), pole: V(-1, -0.7, 0.2) }, { from: bone('chest'), at: V(0.07, -0.055, 0.195 + B * 0.03), finger: V(0.95, 0.2, -0.25), palm: V(0, -0.3, -1), pole: V(-1, -0.7, 0.2) }] };
    if (!(name in arms)) throw new Error(`모르는 자세입니다: ${name}`); const a = arms[name], natural = sit ? arms.sit : null, pick = (i) => (a && a[i] === null ? natural?.[0] : a ? a[i] || a[0] : natural?.[0]) || null;
    this.posture = name; Object.assign(this.body, { desk: name === 'table' ? table : null, toSit: sit ? 1 : 0, toWalk: name === 'walk' ? 1 : 0, toRun: name === 'walk' ? +run : 0, drop: up.hips - floor, right_: pick(0), left_: pick(1), pace: pace || this.pace }); return this;
  }
  /** 어울리는 걷는 속도(m/s). 세트 위에서 이만큼 옮기면 발이 미끄러지지 않는다 */
  get pace() { return this.sizes.leg * 1.36 * this.root.scale.x; }
  /** 멀리 서는 엑스트라는 테두리와 얼굴 덧그림을 빼서 그리는 양을 줄인다 */
  lighten() { this.root.traverse((o) => { if (Array.isArray(o.material) && o.material.some((m) => m.isOutline)) { o.material = o.material.find((m) => !m.isOutline); o.geometry.clearGroups?.(); } }); for (const o of this.overlays) o.removeFromParent(); this.overlays = []; if (this.pool) { this.pool.removeFromParent(); this.pool = null; } }
  /** 물건을 쥔다. kind는 grip.js의 GRIP 이름(phone, call, flat, stem, cup, bag)이고, null이면 놓는다. 물건은 매 순간 step 뒤에 grasp()가 주는 자리에 둔다 */
  clasp(kind, side = 'right') { if (kind && this.held?.kind !== kind) { this.since = this.t; for (const s in this.arms.arm) if (this.arms.arm[s].till > this.t) this.arms.arm[s].till = this.t; } /* 물건을 쥐는 순간 하던 손짓은 거둔다. 안 거두면 두 손이 물건 속으로 겹친다 */ this.held = kind ? { kind, side, [side]: GRIP[kind].curl } : null; return this; }
  /** 쥔 물건의 자리. { position, quaternion }을 actor.root의 부모 좌표로 준다. 물건의 원점과 방향은 grip.js에 적혀 있다 */
  grasp() { return this.held ? grip(this, this.held) : null; }
  /** 물건을 쥐여 줄 때 쓰는 손 뼈 */
  hand(side = 'right') { return this.vrm.humanoid.getRawBoneNode(`${side}Hand`); }
  /** 다리와 골반, 자세에 딸린 팔을 움직인다 */
  move(dt) {
    const b = this.body, S = T.MathUtils.smootherstep, near = (k, to, secs) => { b[k] += T.MathUtils.clamp(to - b[k], -dt / secs, dt / secs); }; near('sit', b.toSit, 0.9); near('walk', b.toWalk, 0.4); near('run', b.toRun || 0, 0.35); const run = S(b.run, 0, 1); const sit = S(b.sit, 0, 1), walk = S(b.walk, 0, 1), { leg, shin, foot, hips } = this.sizes, big = this.root.scale.x, wide = 0.40 + 0.2 * run, cycle = 4 * leg * Math.sin(wide) * (0.86 + 0.24 * run); b.stride += (dt * (b.pace || this.pace)) / big / cycle; for (const m of this.skirts || []) m.morphTargetInfluences[0] = sit;
    const w = b.stride * Math.PI * 2, knee = b.drop > 0 ? hips - b.drop - this.sizes.gap : hips, rise = T.MathUtils.clamp((foot + shin * 0.985 - knee) / (leg - shin), 0, 0.16), ahead = Math.acos(T.MathUtils.clamp((knee + rise * (leg - shin) - foot) / shin, 0.35, 1)), hip = this.bone('hips'), bow = Math.sin(Math.PI * sit) * 0.5, idle = Math.sin(this.t * 0.31 + this.tempo) * (1 - sit) * (1 - walk);
    const lean = this.now.shift * (1 - sit) * (1 - walk), aside = lean * 0.022; hip.position.set(this.home.x + this.front * (idle * 0.008) + aside, this.home.y - b.drop * sit - walk * (0.018 + 0.03 * run + (0.016 + 0.024 * run) * Math.cos(w * 2)), this.home.z); hip.rotation.set(0, Math.sin(w) * 0.07 * walk, idle * 0.012 - lean * 0.03); this.bone('spine').rotation.x += this.front * (bow * 0.75 + walk * (0.03 + 0.2 * run)); this.bone('chest').rotation.y -= Math.sin(w) * 0.12 * walk;
    for (const [s, d] of [['left', 1], ['right', -1]]) {
      const p = w + (d > 0 ? 0 : Math.PI), swing = Math.sin(p), lift = Math.max(0, Math.cos(p)), out = this.look.bulky ? 0.13 : 0.03, thigh = -wide * swing * 0.92 - (0.10 + 0.3 * run) * lift, bend = 0.10 + 0.12 * run + (0.95 + 0.6 * run) * lift ** 1.4 * (swing < 0.6 ? 1 : 1 - (swing - 0.6) * 1.2);
      const upper = this.bone(`${s}UpperLeg`), lower = this.bone(`${s}LowerLeg`), sole = this.bone(`${s}Foot`), a = thigh * walk * (1 - sit) - (Math.PI / 2 + rise) * sit, c = bend * walk * (1 - sit) + (Math.PI / 2 + rise - ahead) * sit; upper.rotation.set(-a, 0, d * -this.front * (out * sit + 0.02 * (1 - walk)) + lean * 0.03 - (aside / leg)); /* 체중을 옮겨도 발은 제자리에 둔다 */ lower.rotation.set(-c, 0, 0); sole.rotation.set((a + c) * (sit + 0.75 * walk * (1 - sit)), 0, 0);
      const arm = this.bone(`${s}UpperArm`); if (walk > 0.001) { const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -swing * (0.42 + 0.3 * run) * walk); arm.quaternion.premultiply(q); this.bone(`${s}LowerArm`).rotation.y += d * this.front * walk * (0.10 * (1 - swing) + 1.45 * run); }
      const want = b[`${s}_`]; if (want && this.held?.side === s && this.held.kind !== 'call' && ['small', 'open', 'hold', 'bite', 'bouquet'].includes(this.posture)) { want.home ||= want.at.clone(); want.at.y = want.home.y - 0.075 * T.MathUtils.smootherstep(this.t - (this.since || 0), 2.6, 4.6); } /* 받은 물건은 잠시 뒤 편한 높이로 내려온다. 내민 채로 굳어 있지 않게 한다 */ near(s, want ? 1 : 0, 0.7); if (want) b[`${s}Last`] = want; if (b[s] > 0.001 && b[`${s}Last`]) this.reach(b[s], b[`${s}Last`], s, `${s}Pose`); else this.hands[`${s}Pose`] = null;
    }
  }

  /** 손을 얼굴이나 몸에 댄다. 불안하면 제 몸을 만지고 북받치면 입을 막는다. 손목 자리를 정하면 팔꿈치는 거꾸로 셈한다 */
  reach(amount, place, side = 'right', keep = side) {
    const V = (x, y, z) => new T.Vector3(x, y, z), up = this.bone(`${side}UpperArm`), low = this.bone(`${side}LowerArm`), hand = this.bone(`${side}Hand`), head = this.bone('head'), chest = this.bone('chest'), m = side === 'left' ? -1 : 1, mine = (this.hands[keep] ||= {});
    const B = this.look.bulky, was = typeof place === 'object' ? place : { mouth: { from: head, at: B ? V(-0.095, -0.075, 0.13) : V(-0.08, -0.06, 0.128), finger: B ? V(0.97, 0.12, -0.12) : V(0.88, 0.48, -0.12), palm: V(0.15, 0, -1), pole: V(-0.55, -1, 0.25) }, neck: { from: head, at: V(-0.125, -0.03, 0.035), finger: V(0.3, 0.12, -1), palm: V(1, 0.1, 0.25), pole: V(-0.75, -1, -0.15) }, collar: { from: head, at: V(-0.115, -0.1, 0.105), finger: V(0.62, 0.72, -0.25), palm: V(0.5, -0.1, -0.85), pole: V(-0.5, -1, 0) }, chest: { from: chest, at: V(-0.1, B ? 0.12 : 0.08, B ? 0.165 : 0.135), finger: V(1, 0.3, 0.05), palm: V(0.05, 0, -1), pole: V(-1, -0.8, 0.1) } }[place === 'neck' && this.look.bulky ? 'collar' : place], P = was && { ...was, ...Object.fromEntries(['at', 'finger', 'palm', 'pole'].map((k) => [k, was[k].clone().multiply(V(m, 1, 1))])) }; if (!P) return; // 소매가 두꺼운 옷은 목 뒤로 손을 넣으면 손이 가려진다
    const rest = [up, low, hand].map((b) => b.quaternion.clone()), Q = () => new T.Quaternion(), wq = (b) => b.getWorldQuaternion(Q()), wp = (b) => b.getWorldPosition(V()); [up, low, hand].forEach((b) => b.quaternion.identity()); this.vrm.humanoid.normalizedHumanBonesRoot.updateWorldMatrix(true, true);
    const own = this.root.quaternion.clone().multiply(this.vrm.humanoid.normalizedHumanBonesRoot.quaternion), way = wq(P.from).multiply(own.clone().invert()), big = this.root.getWorldScale(V()).x, turn = (v) => v.clone().applyQuaternion(way); // 배우를 세트에 돌려 세우거나 키를 바꿔도 손은 제 몸을 기준으로 간다
    const mid = wp(chest), flat = wq(chest).multiply(own.clone().invert()), back = flat.clone().invert(), near = (p) => p.clone().sub(mid).applyQuaternion(back).divideScalar(big); const s = wp(up), a = s.distanceTo(wp(low)), b = wp(low).distanceTo(wp(hand)), goal = wp(P.from).add(turn(P.at).multiplyScalar(big)); { const g = near(goal); if (g.z > 0) { let n = 0; while (this.inside(g, 0.028) > 0 && n++ < 40) g.z += 0.004; if (n) goal.copy(g.multiplyScalar(big).applyQuaternion(flat).add(mid)); } } /* 손목이 배나 두꺼운 옷 속에 묻히면 겉으로 꺼낸다 */ const d = goal.clone().sub(s), len = Math.min(d.length(), (a + b) * 0.995); d.normalize();
    const x = (a * a - b * b + len * len) / (2 * len), pole = P.pole.clone().addScaledVector(d, -P.pole.dot(d)).normalize(), tall = Math.sqrt(Math.max(0, a * a - x * x)), bend = (deg) => s.clone().addScaledVector(d, x).addScaledVector(pole.clone().applyAxisAngle(d, (deg * Math.PI) / 180), tall);
    // 팔꿈치가 몸통에 박히면 팔이 끊긴 것처럼 보인다. 어깨와 손목은 그대로 두고 팔꿈치만 바깥으로 돌려 몸을 비킨다
    let best = 0, least = 1e9; const reachTo = s.clone().addScaledVector(d, len), sunk = (e) => { let sum = 0; for (const [p, q, t] of [[s, e, 0.6], [s, e, 0.85], [e, e, 0], [e, reachTo, 0.2], [e, reachTo, 0.45], [e, reachTo, 0.7]]) sum += Math.max(0, this.inside(near(p.clone().lerp(q, t)), 0.03)); return sum; };
    for (const deg of [0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75, 90, -90]) { const e = bend(deg), cost = sunk(e) * 10 + Math.abs(deg) * 0.004 + Math.max(0, (e.y - s.y) / big + 0.09) * (goal.y < s.y - 0.12 * big ? 30 : 4); /* 손이 아래에 있는데 팔꿈치가 어깨만큼 솟으면 안 된다 */ if (cost < least - 1e-6) { least = cost; best = deg; } }
    mine.tilt = mine.tilt === undefined || amount < 0.02 ? best : mine.tilt + (best - mine.tilt) * 0.12; const elbow = bend(mine.tilt);
    const aim = (bone, child, to) => { const parent = wq(bone.parent), from = child.position.clone().normalize().applyQuaternion(parent), r = Q().setFromUnitVectors(from, to.normalize()); bone.quaternion.copy(parent.clone().invert().multiply(r).multiply(parent)); bone.updateWorldMatrix(false, true); };
    aim(up, low, elbow.clone().sub(s)); aim(low, hand, s.clone().addScaledVector(d, len).sub(elbow));
    const basis = (f, p) => { const z = p.clone().addScaledVector(f, -p.dot(f)).normalize(); return new T.Matrix4().makeBasis(f, z, f.clone().cross(z)); }, parent = wq(hand.parent), f0 = V(-m, 0, 0), p0 = V(0, -1, 0);
    const want = Q().setFromRotationMatrix(basis(turn(P.finger).normalize(), turn(P.palm)).multiply(basis(f0, p0).invert())); hand.quaternion.copy(parent.clone().invert().multiply(want).multiply(own));
    // 손목만 비틀면 소매가 꼬이므로 비트는 몫의 절반은 아래팔이 맡는다
    const ax = hand.position.clone().normalize(), q = hand.quaternion, twist = 2 * Math.atan2(V(q.x, q.y, q.z).dot(ax), q.w), half = Q().setFromAxisAngle(ax, Math.atan2(Math.sin(twist), Math.cos(twist)) * 0.5); low.quaternion.multiply(half); hand.quaternion.premultiply(half.invert());
    // 손이 다른 자리로 갈 때는 있던 자리에서부터 이어서 움직인다
    const e = T.MathUtils.smoothstep(amount, 0, 1); if (mine.pose && mine.place !== place) mine.carry = { at: this.t, from: mine.pose }; const c = mine.carry ? T.MathUtils.smootherstep((this.t - mine.carry.at) / (keep.endsWith('Act') ? 0.52 : 0.75), 0, 1) : 1;
    if (c < 1) [up, low, hand].forEach((bone, i) => bone.quaternion.copy(mine.carry.from[i].clone().slerp(bone.quaternion, c))); else mine.carry = null;
    mine.place = place; mine.pose = [up, low, hand].map((b) => b.quaternion.clone()); [up, low, hand].forEach((bone, i) => bone.quaternion.copy(rest[i].slerp(bone.quaternion, e)));
    const thumb = this.bone(`${side}ThumbProximal`) || this.bone(`${side}ThumbMetacarpal`); const tuck = this.held?.[side] ? GRIP[this.held.kind].thumb : P.open ? 0 : 0.75; const over = (this.held?.[side] && GRIP[this.held.kind].over) || 0; if (thumb && (tuck || over)) thumb.rotation.set(over * e, (this.vrm.meta.metaVersion === '0' ? 1 : -1) * -tuck * e * m, 0); // 엄지를 모아야 눈을 찌르지 않는다
  }

  /** 지시 하나. 적지 않은 부위는 편한 상태로 돌아간다 */
  cue(c = {}, own = false) { if (!own) this.part = null; this.goal = { ...REST, ...c.body }; for (const k in this.goal) if (!Number.isFinite(this.goal[k])) this.goal[k] = REST[k] ?? 0; this.want = { ...c.face }; this.quick = c.quick || 1; if (c.hand) this.place = c.hand; if (c.flash) this.flash = { face: c.flash, at: this.t }; if (c.gulp) this.gulpAt = this.t;
    // 사람은 눈길을 크게 옮기거나 생각이 바뀔 때 눈을 깜빡인다. 아무 때나 깜빡이면 인형처럼 보인다
    if (c.blink || (!c.quiet && Math.abs(this.goal.lookX - this.now.lookX) + Math.abs(this.goal.yaw - this.now.yaw) > 16)) { this.blinkAt = this.t + 0.03; this.nextBlink = Math.max(this.nextBlink, this.t + 1.5); } }
  /** 짧은 몸짓 하나를 지금 표정과 자세 위에 얹는다. 부위(k), 크기(by), 걸리는 시간(secs), 늦추기(late), 되풀이(turns) */
  beat({ k, by, secs = 0.4, late = 0, turns = 0 }) { this.beats.push({ k, by, secs, turns, at: this.t + late }); }
  /** 연기 시간표(perform.js)를 받아 스스로 연기한다. 그다음은 step만 부르면 된다
   *  wait 목소리가 나오기까지 남은 시간(초). 이미 나오고 있으면 0보다 작게 준다. toward 상대 얼굴 쪽 각도 { yaw, pitch }나 그것을 돌려주는 함수, hold 물건을 든 손('right', 'left', 'both'), voice를 주면 그때 맞춰 입도 움직인다 */
  play(score, { wait = 0, toward, hold, voice } = {}) {
    // 방금 지은 표정을 또 지으면 가면처럼 보인다. 듣는 사람은 그때 다른 표정을 쓴다
    let last = this.lately; const zero = this.t + wait, marks = (score?.marks || []).map((m) => { if (!m.look) return m; if (m.look === last && m.alts?.length) { const o = m.alts[(this.swaps = (this.swaps || 0) + 1) % m.alts.length]; last = o.look; return { ...m, ...o, body: { ...o.body, roll: m.body.roll ?? o.body.roll ?? 0 } }; } last = m.look; return m; }); let i = 0, face = null, eyes = null; for (; i < marks.length && zero + marks[i].at < this.t - 0.12; i++) { if (marks[i].face) face = marks[i]; if (marks[i].gaze) eyes = marks[i].gaze; } // 늦게 받은 연기는 지나간 몸짓을 되풀이하지 않고 지금 표정부터 잇는다
    this.part = { marks, i, zero, hold, eyes: eyes || this.part?.eyes || '상대', toward: toward || this.part?.toward || { yaw: 0, pitch: 0 }, mood: this.part?.mood || null, shift: this.part?.shift ?? this.random() * 2 - 1, side: this.random() < 0.5 ? -1 : 1 }; if (face) this.mark({ ...face, hand: null, move: null }); if (voice) this.say(voice, { wait });
    return this;
  }
  mark(m) {
    const P = this.part, busy = P.hold || this.held?.side, wide = ['놀람', '충격'].includes(m.look); if (wide) this.nextBlink = Math.max(this.nextBlink, this.t + 1.1); /* 놀란 눈은 한동안 감기지 않는다 */ if (m.gaze && m.gaze !== P.eyes) { P.eyes = m.gaze; if (m.gaze !== '상대') P.side = -P.side; if (!wide && this.t - this.blinkAt > 0.9 && this.random() < 0.6) { this.blinkAt = this.t + 0.02; this.nextBlink = Math.max(this.nextBlink, this.t + 1.4); } }
    if (m.face) { if (m.look) this.lately = m.look; if (this.random() < 0.55) P.shift = this.random() * 2 - 1; P.mood = m; this.cue({ face: m.face, body: m.body, quick: m.quick, quiet: true }, true); } if (m.blink) this.blinkAt = this.t; if (m.gulp) this.gulpAt = this.t; for (const b of m.move || []) this.beat(b); if (m.hand && !(busy && ['머리쓸기', '입', '이마', '목', '턱', '눈물닦기', '손맞잡기', '팔짱', '모으기'].includes(m.hand.name))) this.arms.start(m.hand, busy, this.random());
  }
  /** 시간표를 읽어 나가며 고개와 눈을 상대나 딴 곳으로 보낸다. 눈이 먼저 가고 고개는 덜, 늦게 간다 */
  direct() {
    const P = this.part; while (P.i < P.marks.length && P.zero + P.marks[P.i].at <= this.t) this.mark(P.marks[P.i++]);
    const own = this.held && ['flat', 'stem', 'small'].includes(this.held.kind) ? this.t - this.since : -1, talk = this.voice && this.t - this.spoke > -1.2 && this.t - this.spoke < this.voice.secs, peek = own > 0.15 && own < 1.7 ? 1 : own > 5 && !talk && (own + this.tempo % 3) % 6.5 < 1.3 ? 1 : 0; /* 받아 든 물건은 먼저 들여다보고, 들고 있는 동안에도 가끔 내려다본다 */ const to = typeof P.toward === 'function' ? P.toward() : P.toward, m = P.mood?.body || {}, g = this.goal, s = P.side, away = { 상대: [0, 0, 0, 0], 아래: [s * 3, 7, s * 6, 24], 옆: [s * 9, 2, s * 25, 5], 위: [s * 5, -6, s * 12, -17], 먼곳: [s * 13, -1, s * 20, -2], 손: [this.held?.side === 'left' ? 5 : -5, 11, -6, 30] }[peek ? '손' : P.eyes] || [0, 0, 0, 0];
    g.shift = P.shift; g.turn = to.yaw * 0.34 + (m.turn || 0) * (Math.sign(to.yaw) || s); g.yaw = (m.yaw || 0) + to.yaw * 0.86 + away[0] - g.turn; // 몸통도 상대 쪽으로 열리거나 돌아선다
    g.pitch = Math.min(11, (m.pitch || 0) + to.pitch * 0.55 + away[1]); // 얼굴이 가려질 만큼 숙이지는 않는다
    g.lookX = away[2]; g.lookY = away[3]; if (P.eyes === '먼곳') g.dart = 0; P.lock = P.eyes === '상대' && !peek ? to : null;
  }
  /** 녹음된 목소리에 입을 맞춘다. 언제 어느 말을 하는지와 그때그때의 소리 크기는 목소리를 만들 때 적어 두었다 */
  /** wait초 뒤부터 말한다. add는 앞 구절에 이어 붙인다 (voiceParts가 하나씩 주는 구절을 그대로 넘기면 된다) */
  say(voice, { wait = 0, add = false } = {}) {
    const at = this.t + wait; if (add && this.voice) { const gap = Math.max(0, at - this.spoke), k = Math.round(gap * 30), loud = this.voice.loud.slice(0, k); while (loud.length < k) loud.push(0); this.voice = { secs: gap + voice.secs, loud: loud.concat(voice.loud), words: [...this.voice.words, ...voice.words.map((w) => ({ ...w, from: w.from + gap, to: w.to + gap }))] }; }
    else { this.voice = voice; this.spoke = at; this.words = []; }
    for (const w of voice.words) { const list = mouths(w.text).filter((x) => x.v), one = (w.to - w.from) / list.length; list.forEach((x, i) => this.words.push({ ...x, from: at + w.from + i * one, to: at + w.from + (i + 1) * one })); }
  }
  reset() { this.damp = 0; this.since = 0; this.lately = null; this.swaps = 0; this.short = 0; this.now = { ...REST }; this.cue(); for (const k in this.face) this.face[k] = 0; this.speed = {}; this.talk = {}; this.words = null; this.voice = null; this.flash = null; this.gulpAt = -9; this.place = null; this.hands = {}; this.beats = []; this.arms.clear(); this.part = null; this.pose('stand'); Object.assign(this.body, { sit: 0, walk: 0, run: 0, stride: 0, left: 0, right: 0 }); this.t = 0; this.seed = 7 + this.tempo; this.nextBlink = 1.4 + (this.tempo % 23) / 9; this.blinkAt = -9; this.dart = [0, 0]; this.nextDart = 0.8 + (this.tempo % 7) / 8; this.fall = 0; } // 여럿이 서 있을 때 똑같이 깜빡이고 숨 쉬지 않게 배우마다 때를 어긋나게 한다

  step(dt) {
    const t = (this.t += dt); if (this.part) this.direct(); let n = this.now; const g = this.goal, go = (from, to, speed) => from + (to - from) * (1 - Math.exp(-dt * speed * (this.quick || 1)));
    for (const k in g) if (HEAVY[k]) { const w = SPEED[HEAVY[k]] * (0.6 + 0.4 * (this.quick || 1)), v = this.speed[k] || 0, far = n[k] - g[k], hold = Math.exp(-w * dt), push = (v + w * far) * dt; n[k] = g[k] + (far + push) * hold; this.speed[k] = (v - w * push) * hold; }
      else n[k] = go(n[k], g[k], k.startsWith('look') ? SPEED.gaze : k === 'blush' || k === 'wet' ? SPEED.slow : k === 'shake' || k === 'breath' ? 3 : 4.5);
    // 한 번 젖은 눈은 다음 대사로 넘어가도 한동안 젖어 있다
    this.damp = g.wet > 0.6 ? Math.max(this.damp || 0, n.wet * 0.8) : (this.damp || 0) * Math.exp(-dt / 22); n.wet = Math.max(n.wet, this.damp);
    const add = {}; this.beats = this.beats.filter((b) => { const p = (t - b.at) / b.secs; if (p <= 0) return true; if (p >= 1) return false; add[b.k] = (add[b.k] || 0) + b.by * (b.turns ? Math.sin(p * Math.PI * 2 * b.turns) * Math.sin(Math.PI * p) ** 0.5 : b.secs > 0.9 ? T.MathUtils.smoothstep(p, 0, 0.28) * (1 - T.MathUtils.smoothstep(p, 0.62, 1)) : Math.sin(Math.PI * p ** 0.75) ** 1.3); return true; });
    // 말하는 동안에도 입꼬리의 감정은 남아야 해서, 소리 모양은 감정 모양 위에 얹는다
    const said = t - (this.spoke || 0), v = this.voice, loud = v && said < v.secs ? v.loud[Math.floor(said * 30)] || 0 : 0;
    const word = this.words?.find((w) => t >= w.from && t < w.to), sound = {}; if (word) { const p = (t - word.from) / (word.to - word.from); const wide = word.lips && p < 0.3 ? 0 : Math.min(1, 0.2 + loud) * Math.sin(Math.PI * Math.min(1, 0.25 + p * 0.75)); sound[word.v] = wide * (1 + n.burst * 0.35); sound.a = (sound.a || 0) + wide * n.burst * ({ a: 0.5, u: 0.45 }[word.v] ?? 0.85); if (n.burst > 0.3) sound.a = Math.max(sound.a, n.burst * (word.lips && p < 0.22 ? 0.35 : 1.7) * Math.min(1, 0.45 + loud * 1.1)); }
    // 말하기 직전에 숨을 들이쉰다. 가슴과 어깨가 먼저 오르고 입술이 살짝 떨어져야 말이 나올 것 같다
    const nextWord = v?.words.find((w) => said < w.to), inhale = v && nextWord && said < nextWord.from && nextWord.from - said < 0.6 ? 1 : 0; this.gasp = go(this.gasp || 0, inhale, inhale ? 9 : 3); if (inhale) sound.a = 0.1;
    for (const k of ['a', 'i', 'u', 'e', 'o']) this.talk[k] = go(this.talk[k] || 0, sound[k] || 0, SPEED.talk);
    const roar = n.burst * Math.min(1, this.talk.a || 0), open = Math.min(1, Math.max(...Object.values(this.talk))); this.open = open; this.force = go(this.force || 0, loud, 5);
    if (this.part) { n = { ...n }; for (const k in add) if (k in n) n[k] += add[k]; n.pitch = Math.min(16, n.pitch + (this.short || 0)); n.pitch += this.force * (2.2 - n.burst * 3.6); n.lean += this.force * (1.2 + n.burst * 4); n.shoulder += this.force * n.burst * 0.7; const L = this.part.lock, near = (v, m) => T.MathUtils.clamp(v, -m, m); if (L) { n.lookX += near((L.yaw - n.yaw - n.turn) * 1.5, 30); n.lookY += near((L.pitch - n.pitch - n.lean * 0.5) * 1.3, 22); } } // 고개를 끄덕이거나 숙여도 눈은 상대에게 남는다
    for (const k in this.face) { const s = k.startsWith('brow') ? SPEED.brow : k.startsWith('eye') || k === 'dull' ? SPEED.eye : SPEED.lip; this.face[k] = go(this.face[k], this.want[k] || 0, s); }

    if (t > this.nextBlink) { this.blinkAt = t; this.nextBlink = t + (1.6 + this.random() * 3) / Math.max(0.15, n.blink); }
    const b = t - this.blinkAt, lid = b < 0.08 ? T.MathUtils.smoothstep(b, 0, 0.08) : 1 - T.MathUtils.smoothstep(b, 0.11, 0.32); // 감을 때는 빠르고 뜰 때는 느리다
    // 가까이 선 상대를 볼 때는 두 눈을 번갈아 보고 가끔 입을 본다
    if (t > this.nextDart) { this.dart = [(this.dart[0] > 0 ? -1 : 1) * (0.6 + this.random()) * 1.3 * n.dart, (this.random() < 0.22 ? 3 : (this.random() - 0.5) * 1.2) * n.dart]; this.nextDart = t + 0.5 + this.random() * 1.6; }
    this.sx = go(this.sx || 0, this.dart[0], 26); this.sy = go(this.sy || 0, this.dart[1], 26);
    const me = t + this.tempo, wave = (a, b2) => Math.sin(me * a) * 0.6 + Math.sin(me * b2 + 1.7) * 0.4, shiver = n.shake * (Math.sin(t * 47) * 0.5 + Math.sin(t * 31 + 1) * 0.5), breath = Math.sin(t * 1.7 * n.breath + this.tempo), D = Math.PI / 180, F = this.front; // 옛 형식 배우는 뼈의 앞이 거꾸로라, 숙이는 방향에 앞(F)을 곱해야 앞으로 숙는다

    const deep = 0.012 * (0.6 + 0.4 * n.breath), g1 = (t - this.gulpAt) / 0.55, gulp = g1 > 0 && g1 < 1 ? Math.sin(Math.PI * g1) : 0; // 울음이나 화를 삼킬 때 목이 한 번 움직인다
    this.bone('spine').rotation.set(F * (n.lean * 0.5) * D, n.turn * 0.45 * D, wave(0.5, 0.83) * 0.006 + n.shift * 0.03); this.bone('chest').rotation.set(F * ((n.lean * 0.4) * D - breath * deep - this.gasp * 0.035), (n.yaw * 0.12 + n.turn * 0.55) * D, n.shift * 0.012);
    this.bone('neck').rotation.set(F * ((n.pitch * 0.45) * D + breath * deep * 0.5), n.yaw * 0.4 * D, n.roll * 0.4 * D); this.bone('head').rotation.set(F * (n.pitch * 0.55 + wave(0.7, 1.13) * 0.5 + open * -1.4 + gulp * 3.2 - this.gasp * 1.2) * D, (n.yaw * 0.48 + wave(0.43, 0.9) * 0.7) * D + shiver * 0.009, (n.roll * 0.6 + wave(0.37, 0.71) * 0.4) * D);
    for (const [s, d] of [['left', 1], ['right', -1]]) { const m = this.bone(`${s}Shoulder`); if (m) m.rotation.z = d * (this.vrm.meta.metaVersion === '0' ? -1 : 1) * (n.shoulder * 0.12 + (breath * 0.5 + 0.5) * 0.02 + shiver * 0.02 + this.gasp * 0.05); }
    this.stance(n.fist); for (const s of ['left', 'right']) (this.bone(`${s}ThumbProximal`) || this.bone(`${s}ThumbMetacarpal`))?.rotation.set(0, (this.vrm.meta.metaVersion === '0' ? 1 : -1) * (s === 'left' ? 1 : -1) * 0.5, 0); this.move(dt); if (n.hand > 0.01) this.reach(n.hand, this.place, 'right', 'act'); else this.hands.act = null; this.arms.step(dt); if (n.shake > 0.1) for (const s of ['left', 'right']) { const k = s === 'left' ? 1 : -0.8; this.bone(`${s}LowerArm`).rotation.z += shiver * 0.012 * k; this.bone(`${s}Hand`).rotation.z += Math.sin(t * 53 + k) * n.shake * 0.02; this.bone(`${s}Hand`).rotation.x += Math.sin(t * 41 + k) * n.shake * 0.016; } // 떨리는 마음은 손끝에 먼저 보인다
    this.vrm.lookAt.autoUpdate = false; // 고개가 도는 동안 눈은 보던 곳에 잠깐 머문다. 같이 돌면 인형 눈처럼 보인다
    const lag = (k, s) => T.MathUtils.clamp((this.speed[k] || 0) * s, -9, 9); this.vrm.lookAt.yaw = n.lookX + this.sx - lag('yaw', 0.07); const down = n.lookY + this.sy - lag('pitch', 0.05), got = (this.vrm.lookAt.pitch = this.seen(down)); this.short = go(this.short || 0, lid > 0.3 ? this.short || 0 : T.MathUtils.clamp((down - got) * 0.45, -9, 9), 4); // 눈으로 모자라는 만큼은 고개가 간다
    this.vrm.update(dt);

    const w = {}; for (const k in SHAPES) w[k] = this.face[k] + (add[k] || 0);
    // 감추려는 표정은 반 초도 안 되게 번쩍 지나간다
    if (this.flash) { const s = t - this.flash.at, on = T.MathUtils.smoothstep(s, 0, 0.07) * (1 - T.MathUtils.smoothstep(s, 0.22, 0.42)); for (const k in SHAPES) w[k] = w[k] * (1 - on) + (this.flash.face[k] || 0) * on; }
    // 눈꺼풀은 눈동자를 따라 내려오고 올라간다. 웃음은 한쪽이 조금 더 올라가야 사람 같다
    const slim = this.eye.slim; /* 가는 눈은 조금만 감겨도 검은자가 안 보인다 */ for (const k of ['eyeSad', 'eyeAngry', 'eyeFun']) w[k] *= 1 - slim * 0.4; w.eyeShut *= w.eyeShut < 0.5 ? 1 - slim * 0.5 : 1; w.eyeOpen += slim * 0.2 * (1 - w.eyeSmile); w.eyeShut += T.MathUtils.clamp((down - 4) / 30, 0, 0.27) * (1 - w.eyeSmile) * (1 - slim * 0.55); w.eyeOpen += T.MathUtils.clamp(-down / 40, 0, 0.3); const grin = w.mouthSmile * 0.16; w.mouthSmile -= grin; w.smileL += grin * 1.5; w.lipPress += gulp * 0.7;
    const smiling = Math.min(1, w.eyeSmile + w.eyeShut); w.eyeShut = Math.min(1, w.eyeShut + lid * (1 - smiling)); w.lipPress += shiver * 0.18 * (1 - open); w.browSad += Math.max(0, shiver) * 0.15; w.mouthSad += Math.max(0, -shiver) * 0.12;
    for (const k of ['a', 'i', 'u', 'e', 'o']) w[k] += this.talk[k]; for (const k of ['lipPress', 'mouthGasp']) w[k] *= 1 - 0.75 * open; for (const k of ['mouthLaugh', 'mouthAngry']) w[k] *= 1 - 0.4 * open - 0.4 * roar; /* 이를 드러낸 입은 턱이 덜 벌어진다. 외칠 때는 크게 벌린다 */ if (this.look.age) { const old = Math.min(1, this.look.age * 1.5); w.eyeAngry *= 1 - 0.6 * old; w.eyeSmile *= 1 - 0.45 * old; w.eyeFun *= 1 - 0.4 * old; w.eyeOpen += 0.35 * Math.min(1, w.browAngry); const a = this.look.age * (1 - w.eyeSmile) * (1 - w.eyeWide * 0.7); w.eyeSad += 0.2 * a; w.eyeShut += 0.03 * a; const up = Math.min(1, w.mouthSmile) * 0.35 * old; w.smileL += up; w.smileR += up; /* 나이 든 눈은 원래 가늘어서 더 감기면 자는 것 같고, 처진 입은 웃음이 약해 보인다 */ w.mouthSad += 0.12 * a * (1 - Math.min(1, w.mouthSmile + open)); } for (const k of ['mouthSmile', 'mouthSad', 'smileL', 'smileR', 'sadL', 'sadR']) w[k] *= 1 - 0.35 * open;
    this.lids = w; for (const m of this.skins) for (const k in SHAPES) { const i = m.morphTargetDictionary[`Fcl_${SHAPES[k]}`]; if (i !== undefined) m.morphTargetInfluences[i] = T.MathUtils.clamp(w[k] * (k.startsWith('brow') ? 1.7 : 1), 0, k.startsWith('brow') ? 1.9 : k === 'a' ? 2.5 : k === 'eyeWide' ? 1.3 : 1); }
    if (this.pool) { this.pool.material.opacity = n.wet * 0.85; this.pool.visible = n.wet > 0.02; this.sore.material.opacity = Math.min(1, this.damp * 1.1) * 0.75; this.sore.visible = this.damp > 0.02; }
    for (const m of this.blushes) m.material.opacity = n.blush * 0.62;
    this.fall = g.tear ? (this.fall || 0) + dt * 0.42 * g.tear : this.trails[0]?.material.opacity > 0.01 ? this.fall : 0; // 운 자국은 곧바로 마르지 않는다
    this.trails.forEach((m, i) => { m.userData.run.value = Math.max(0, this.fall - i * 0.3) ; m.visible = m.material.opacity > 0.01 || g.tear > 0; m.material.opacity = g.tear ? 0.9 : Math.max(0, m.material.opacity - dt * 0.07); });
  }
}
/** 같은 얼굴을 재질별로 나눠 그린 조각들은 모양 데이터를 함께 쓴다. 이름표만 맞춘다 */
function halveNames(mesh) { for (const name of HALVES) for (const s of ['L', 'R']) { mesh.morphTargetDictionary[`Fcl_${name}_${s}`] = mesh.morphTargetInfluences.length; mesh.morphTargetInfluences.push(0); } }
export { SHAPES };
