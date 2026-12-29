import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

// 연기 지시에 쓰는 짧은 이름 → 캐릭터 파일 속 얼굴 모양
const SHAPES = {
  browAngry: 'BRW_Angry', browSad: 'BRW_Sorrow', browUp: 'BRW_Surprised', browSoft: 'BRW_Joy', browFun: 'BRW_Fun', browUpL: 'BRW_Surprised_L', browUpR: 'BRW_Surprised_R', browAngryL: 'BRW_Angry_L', browAngryR: 'BRW_Angry_R',
  eyeShut: 'EYE_Close', eyeAngry: 'EYE_Angry', eyeSad: 'EYE_Sorrow', eyeWide: 'EYE_Surprised', eyeSmile: 'EYE_Joy', eyeFun: 'EYE_Fun', eyeOpen: 'EYE_Spread', dull: 'EYE_Highlight_Hide',
  lipPress: 'MTH_Close', lipUp: 'MTH_Up', lipDown: 'MTH_Down', lipSmall: 'MTH_Small', lipWide: 'MTH_Large', mouthAngry: 'MTH_Angry', mouthSmile: 'MTH_Fun', mouthLaugh: 'MTH_Joy', mouthSad: 'MTH_Sorrow', mouthGasp: 'MTH_Surprised', smileL: 'MTH_Fun_L', smileR: 'MTH_Fun_R', sadL: 'MTH_Sorrow_L', sadR: 'MTH_Sorrow_R',
  a: 'MTH_A', i: 'MTH_I', u: 'MTH_U', e: 'MTH_E', o: 'MTH_O',
};
// 원래 파일의 모양은 좌우가 늘 같이 움직인다. 사람은 한쪽만 올리거나 웃을 때 속마음이 보이므로 반쪽 모양을 따로 만든다
const HALVES = ['BRW_Surprised', 'BRW_Angry', 'MTH_Fun', 'MTH_Sorrow'];
// 부위마다 움직이는 빠르기. 눈이 먼저, 눈썹이 다음, 입과 고개가 늦게 따라와야 한 번에 바뀌는 가면처럼 보이지 않는다
const SPEED = { eye: 13, brow: 8, lip: 7, talk: 22, head: 4.5, gaze: 20, slow: 1.2 };
const REST = { yaw: 0, pitch: 0, roll: 0, lean: 0, shoulder: 0, lookX: 0, lookY: 0, blush: 0, tear: 0, shake: 0, wet: 0, fist: 0, hand: 0, breath: 1, blink: 1, dart: 1 };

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
function grow(skins, irises, { chin }) {
  const seen = new Set(), at = irises.map((e) => e.y)[0];
  for (const m of skins) {
    const p = m.geometry.attributes.position; if (seen.has(p)) continue; seen.add(p);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      p.setXYZ(i, x, y - chin * T.MathUtils.smoothstep(at - y, 0.012, 0.075) * (1 - T.MathUtils.smoothstep(at - y, 0.1, 0.13)), z);
    }
    p.needsUpdate = true;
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
  const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, 'rgba(226,104,92,.6)'); r.addColorStop(0.5, 'rgba(232,120,106,.36)'); r.addColorStop(1, 'rgba(240,120,110,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
});
const TRAIL = () => paint(64, 512, (g) => {
  const s = g.createLinearGradient(20, 0, 44, 0); s.addColorStop(0, 'rgba(120,160,200,0)'); s.addColorStop(0.3, 'rgba(128,158,196,.8)'); s.addColorStop(0.5, 'rgba(255,255,255,.9)'); s.addColorStop(0.72, 'rgba(160,190,222,.65)'); s.addColorStop(1, 'rgba(120,160,200,0)'); g.fillStyle = s; g.fillRect(20, 0, 24, 512);
});

export class Actor {
  static async load(url, onBytes) {
    const loader = new GLTFLoader(); loader.register((p) => new VRMLoaderPlugin(p));
    const res = await fetch(url); if (!res.ok) throw new Error(`배우 파일을 읽지 못했습니다 (${res.status})`);
    const parts = []; let got = 0; const reader = res.body.getReader();
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onBytes?.(got); }
    const gltf = await loader.parseAsync(await new Blob(parts).arrayBuffer(), ''); return new Actor(gltf.userData.vrm);
  }

  constructor(vrm, look = { chin: 0.009 }) {
    this.vrm = vrm; this.root = vrm.scene; this.now = { ...REST }; this.goal = { ...REST }; this.face = {}; this.want = {}; this.talk = {}; this.t = 0; this.nextBlink = 1.4; this.blinkAt = -9; this.dart = [0, 0]; this.nextDart = 0.8; this.seed = 7;
    for (const k in SHAPES) this.face[k] = 0;
    VRMUtils.rotateVRM0(vrm); this.root.updateMatrixWorld(true); this.skins = [];
    vrm.scene.traverse((o) => { o.frustumCulled = false; if (!o.morphTargetDictionary) return; o.userData.front = vrm.meta.metaVersion === '0' ? -1 : 1; this.skins.push(o); });
    const part = this.skins.find((m) => moved(m, 'EYE_Iris_Hide').some(Boolean)), on = moved(part, 'EYE_Iris_Hide'), p = part.geometry.attributes.position, box = [new T.Box3(), new T.Box3()], v = new T.Vector3();
    for (let i = 0; i < p.count; i++) if (on[i]) box[p.getX(i) > 0 ? 0 : 1].expandByPoint(v.fromBufferAttribute(p, i)); this.irises = box.map((b) => b.getCenter(new T.Vector3()));
    grow(this.skins, this.irises, look);
    const seen = new Set(); for (const m of this.skins) { if (seen.has(m.geometry)) { m.geometry.morphAttributes.position.length !== m.morphTargetInfluences.length && halveNames(m); continue; } seen.add(m.geometry); halve(m); }
    this.brows(); this.decals(); this.stance();
    // 파일에 적힌 눈 움직임 폭이 좁아 곁눈질이 안 보인다. 감독이 정한 각도만큼 눈동자가 가게 한다
    const a = vrm.lookAt.applier; for (const k of ['rangeMapHorizontalInner', 'rangeMapHorizontalOuter']) { a[k].inputMaxValue = 40; a[k].outputScale = 13; } for (const k of ['rangeMapVerticalDown', 'rangeMapVerticalUp']) { a[k].inputMaxValue = 30; a[k].outputScale = 11; }
  }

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
    const blush = BLUSH(); this.blushes = eyes.map((e) => stick(e.x * 1.12, e.y - wide * 0.46, wide * 0.85, wide * 0.46, blush)).filter(Boolean);
    this.trails = eyes.map((e) => { const m = stick(e.x * 1.1, e.y - wide * 0.57, 0.011, wide * 0.94, TRAIL()); if (m) { m.material.map = TRAIL(); m.userData.run = { value: 0 }; m.material.onBeforeCompile = (s) => { s.uniforms.run = m.userData.run; s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vDown; void main() { vDown = 1.0 - uv.y;'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float run; varying float vDown; void main() {').replace('#include <opaque_fragment>', 'float bead = exp( - pow( ( vDown - run ) * 22.0, 2.0 ) ); diffuseColor.a *= ( 0.62 + 0.9 * bead ) * smoothstep( run + 0.03, run, vDown ) * smoothstep( 0.0, 0.05, vDown ); outgoingLight = mix( outgoingLight, vec3( 1.0 ), bead * 0.4 );\n#include <opaque_fragment>'); }; } return m; }).filter(Boolean);
  }

  /** 아래 눈꺼풀에 고인 눈물. 눈꺼풀 선을 따라 그려서 눈을 움직이면 같이 움직인다 */
  well(skin, ray) {
    const g = skin.geometry, p = g.attributes.position, uv = new Float32Array(p.count * 2), pick = [], all = g.index, start = g.drawRange.start, end = g.drawRange.count === Infinity ? all.count : start + g.drawRange.count, front = Math.sign(this.irises[0].z) || 1, half = 0.022, lids = [];
    for (const e of this.irises) { const line = []; for (let i = -8; i <= 8; i++) { const x = e.x + (i / 8) * half; let y = e.y; for (; y > e.y - 0.03; y -= 0.0006) { ray.set(skin.localToWorld(new T.Vector3(x, y, front)), new T.Vector3(0, 0, -front).transformDirection(skin.matrixWorld)); if (ray.intersectObject(skin)[0]) break; } line.push(y); } lids.push(line); }
    for (let i = 0; i < p.count; i++) { const k = p.getX(i) * this.irises[0].x > 0 ? 0 : 1, e = this.irises[k], u = ((p.getX(i) - e.x) / half) * 8 + 8, c = T.MathUtils.clamp(u, 0, 16), a = Math.min(15, Math.floor(c)), y = lids[k][a] + (lids[k][a + 1] - lids[k][a]) * (c - a); uv[i * 2] = u / 16; uv[i * 2 + 1] = (p.getY(i) - y) / 0.012 + 0.75; if (p.getZ(i) * front < 0) uv[i * 2] = 9; }
    for (let i = start; i < end; i += 3) { const f = [all.getX(i), all.getX(i + 1), all.getX(i + 2)]; if (f.some((k) => uv[k * 2] > -0.1 && uv[k * 2] < 1.1 && uv[k * 2 + 1] > -0.2 && uv[k * 2 + 1] < 1.6)) pick.push(...f); }
    const map = paint(256, 64, (c) => { c.filter = 'blur(1.5px)'; c.lineCap = 'round'; for (const [w, s] of [[11, 'rgba(150,185,220,.55)'], [4, 'rgba(255,255,255,.95)']]) { c.lineWidth = w; c.strokeStyle = s; c.beginPath(); c.moveTo(52, 20); c.lineTo(204, 20); c.stroke(); } });
    this.lay(skin, pick, { map, opacity: 0 }, 5, { uv: new T.BufferAttribute(uv, 2) }, 0.002); this.pool = this.overlays.pop();
  }

  /** 원래 얼굴은 코가 거의 안 보인다. 가까이 찍으면 비어 보여서 콧대 한쪽 그늘, 코끝 아래 그늘, 콧방울을 옅게 그려 넣는다 */
  nose(skin) {
    const g = skin.geometry, p = g.attributes.position, front = Math.sign(this.irises[0].z) || 1, eyeY = this.irises[0].y, all = g.index, start = g.drawRange.start, end = g.drawRange.count === Infinity ? all.count : start + g.drawRange.count; let tip = null;
    for (let i = 0; i < p.count; i++) { const dy = eyeY - p.getY(i); if (Math.abs(p.getX(i)) < 0.006 && dy > 0.012 && dy < 0.05 && (!tip || p.getZ(i) * front > tip.z)) tip = { y: p.getY(i), z: p.getZ(i) * front }; }
    if (!tip) return; const w = 0.05, h = 0.06, uv = new Float32Array(p.count * 2), pick = [], in1 = (k) => Math.abs(uv[k * 2] - 0.5) < 0.6 && Math.abs(uv[k * 2 + 1] - 0.5) < 0.6;
    for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getZ(i) * front > 0 ? (p.getX(i) * front) / w + 0.5 : 9; uv[i * 2 + 1] = (p.getY(i) - tip.y) / h + 0.3; }
    for (let i = start; i < end; i += 3) { const f = [all.getX(i), all.getX(i + 1), all.getX(i + 2)]; if (f.some(in1)) pick.push(...f); }
    const map = paint(400, 480, (c) => {
      const Y = 480 * 0.7, soft = (blur, color, draw) => { c.save(); c.filter = `blur(${blur}px)`; c.fillStyle = c.strokeStyle = color; c.lineCap = 'round'; c.beginPath(); draw(); c.restore(); };
      soft(9, 'rgba(176,104,84,.30)', () => { c.moveTo(188, Y - 215); c.quadraticCurveTo(176, Y - 90, 168, Y - 14); c.lineTo(186, Y + 2); c.quadraticCurveTo(190, Y - 100, 196, Y - 215); c.fill(); }); // 콧대 한쪽 그늘
      soft(6, 'rgba(170,92,74,.42)', () => { c.moveTo(166, Y + 12); c.quadraticCurveTo(200, Y + 44, 234, Y + 12); c.quadraticCurveTo(200, Y + 24, 166, Y + 12); c.fill(); }); // 코끝 아래
      soft(1.6, 'rgba(120,58,46,.62)', () => { c.lineWidth = 4; c.moveTo(177, Y + 20); c.quadraticCurveTo(184, Y + 15, 190, Y + 21); c.moveTo(210, Y + 21); c.quadraticCurveTo(216, Y + 15, 223, Y + 20); c.stroke(); }); // 콧구멍 선
      soft(5, 'rgba(255,255,255,.42)', () => { c.ellipse(204, Y - 14, 7, 9, 0, 0, 7); c.fill(); });
    });
    this.lay(skin, pick, { map }, 4, { uv: new T.BufferAttribute(uv, 2) }, 0.0015);
  }

  stance(fist = 0) {
    const f = this.vrm.meta.metaVersion === '0' ? 1 : -1;
    for (const [s, d] of [['left', 1], ['right', -1]]) {
      this.bone(`${s}UpperArm`).rotation.set(0.05, 0, d * f * 1.24); this.bone(`${s}LowerArm`).rotation.set(0, -d * f * 0.22, d * f * 0.05); this.bone(`${s}Hand`).rotation.set(0, 0, d * f * 0.06);
      for (const k of ['Index', 'Middle', 'Ring', 'Little']) for (const [j, a] of [['Proximal', 0.3], ['Intermediate', 0.4], ['Distal', 0.25]]) { const b = this.bone(`${s}${k}${j}`); if (b) b.rotation.z = d * f * (a + fist * (j === 'Distal' ? 0.6 : 1.1)); }
    }
  }

  /** 손을 얼굴이나 몸에 댄다. 불안하면 제 몸을 만지고 북받치면 입을 막는다. 손목 자리를 정하면 팔꿈치는 거꾸로 셈한다 */
  reach(amount, place) {
    const V = (x, y, z) => new T.Vector3(x, y, z), up = this.bone('rightUpperArm'), low = this.bone('rightLowerArm'), hand = this.bone('rightHand'), head = this.bone('head'), chest = this.bone('chest');
    const P = { mouth: { from: head, at: V(-0.08, -0.06, 0.128), finger: V(0.88, 0.48, -0.12), palm: V(0.15, 0, -1), pole: V(-0.55, -1, 0.25) }, neck: { from: head, at: V(-0.125, -0.03, 0.035), finger: V(0.3, 0.12, -1), palm: V(1, 0.1, 0.25), pole: V(-1, -0.35, 0.35) }, chest: { from: chest, at: V(-0.1, 0.03, 0.135), finger: V(1, 0.3, 0.05), palm: V(0.05, 0, -1), pole: V(-1, -0.8, 0.1) } }[place]; if (!P) return;
    const rest = [up, low, hand].map((b) => b.quaternion.clone()), Q = () => new T.Quaternion(), wq = (b) => b.getWorldQuaternion(Q()), wp = (b) => b.getWorldPosition(V()); [up, low, hand].forEach((b) => b.quaternion.identity()); this.vrm.humanoid.normalizedHumanBonesRoot.updateWorldMatrix(true, true);
    const flip = wq(this.vrm.humanoid.normalizedHumanBonesRoot), side = flip.clone().multiply(wq(P.from).premultiply(flip.clone().invert())).multiply(flip.clone().invert()), turn = (v) => v.clone().applyQuaternion(side);
    const s = wp(up), a = s.distanceTo(wp(low)), b = wp(low).distanceTo(wp(hand)), goal = wp(P.from).add(turn(P.at)), d = goal.clone().sub(s), len = Math.min(d.length(), (a + b) * 0.995); d.normalize();
    const x = (a * a - b * b + len * len) / (2 * len), pole = P.pole.clone().addScaledVector(d, -P.pole.dot(d)).normalize(), elbow = s.clone().addScaledVector(d, x).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - x * x)));
    const aim = (bone, child, to) => { const parent = wq(bone.parent), from = child.position.clone().normalize().applyQuaternion(parent), r = Q().setFromUnitVectors(from, to.normalize()); bone.quaternion.copy(parent.clone().invert().multiply(r).multiply(parent)); bone.updateWorldMatrix(false, true); };
    aim(up, low, elbow.clone().sub(s)); aim(low, hand, s.clone().addScaledVector(d, len).sub(elbow));
    const basis = (f, p) => { const z = p.clone().addScaledVector(f, -p.dot(f)).normalize(); return new T.Matrix4().makeBasis(f, z, f.clone().cross(z)); }, parent = wq(hand.parent), f0 = V(-1, 0, 0), p0 = V(0, -1, 0);
    const want = Q().setFromRotationMatrix(basis(turn(P.finger).normalize(), turn(P.palm)).multiply(basis(f0, p0).invert())); hand.quaternion.copy(parent.clone().invert().multiply(want).multiply(flip));
    // 손목만 비틀면 소매가 꼬이므로 비트는 몫의 절반은 아래팔이 맡는다
    const ax = hand.position.clone().normalize(), q = hand.quaternion, twist = 2 * Math.atan2(V(q.x, q.y, q.z).dot(ax), q.w), half = Q().setFromAxisAngle(ax, Math.atan2(Math.sin(twist), Math.cos(twist)) * 0.5); low.quaternion.multiply(half); hand.quaternion.premultiply(half.invert());
    const e = amount * amount * (3 - 2 * amount); [up, low, hand].forEach((bone, i) => bone.quaternion.copy(rest[i].slerp(bone.quaternion, e)));
  }

  /** 지시 하나. 적지 않은 부위는 편한 상태로 돌아간다 */
  cue(c = {}) { this.goal = { ...REST, ...c.body }; this.want = { ...c.face }; this.quick = c.quick || 1; if (c.hand) this.place = c.hand; if (c.flash) this.flash = { face: c.flash, at: this.t }; if (c.gulp) this.gulpAt = this.t;
    // 사람은 눈길을 크게 옮기거나 생각이 바뀔 때 눈을 깜빡인다. 아무 때나 깜빡이면 인형처럼 보인다
    if (c.blink || (!c.quiet && Math.abs(this.goal.lookX - this.now.lookX) + Math.abs(this.goal.yaw - this.now.yaw) > 16)) { this.blinkAt = this.t + 0.03; this.nextBlink = Math.max(this.nextBlink, this.t + 1.5); } }
  /** 녹음된 목소리에 입을 맞춘다. 언제 어느 말을 하는지와 그때그때의 소리 크기는 목소리를 만들 때 적어 두었다 */
  say(voice) {
    this.voice = voice; this.spoke = this.t; this.words = [];
    for (const w of voice.words) { const list = mouths(w.text).filter((x) => x.v), one = (w.to - w.from) / list.length; list.forEach((x, i) => this.words.push({ ...x, from: this.t + w.from + i * one, to: this.t + w.from + (i + 1) * one })); }
  }
  reset() { this.now = { ...REST }; this.cue(); for (const k in this.face) this.face[k] = 0; this.talk = {}; this.words = null; this.voice = null; this.flash = null; this.gulpAt = -9; this.place = null; this.t = 0; this.seed = 7; this.nextBlink = 1.4; this.blinkAt = -9; this.dart = [0, 0]; this.nextDart = 0.8; this.fall = 0; }

  step(dt) {
    const t = (this.t += dt), n = this.now, g = this.goal, go = (from, to, speed) => from + (to - from) * (1 - Math.exp(-dt * speed * (this.quick || 1)));
    for (const k in g) n[k] = go(n[k], g[k], k.startsWith('look') ? SPEED.gaze : k === 'blush' || k === 'wet' ? SPEED.slow : k === 'shake' || k === 'breath' ? 3 : SPEED.head);
    // 말하는 동안에도 입꼬리의 감정은 남아야 해서, 소리 모양은 감정 모양 위에 얹는다
    const said = t - (this.spoke || 0), v = this.voice, loud = v && said < v.secs ? v.loud[Math.floor(said * 30)] || 0 : 0;
    const word = this.words?.find((w) => t >= w.from && t < w.to), sound = {}; if (word) { const p = (t - word.from) / (word.to - word.from); sound[word.v] = word.lips && p < 0.3 ? 0 : 0.95 * Math.min(1, 0.18 + loud * 0.95) * Math.sin(Math.PI * Math.min(1, 0.25 + p * 0.75)); }
    // 말하기 직전에 숨을 들이쉰다. 가슴과 어깨가 먼저 오르고 입술이 살짝 떨어져야 말이 나올 것 같다
    const nextWord = v?.words.find((w) => said < w.to), inhale = v && nextWord && said < nextWord.from && nextWord.from - said < 0.6 ? 1 : 0; this.gasp = go(this.gasp || 0, inhale, inhale ? 9 : 3); if (inhale) sound.a = 0.1;
    for (const k of ['a', 'i', 'u', 'e', 'o']) this.talk[k] = go(this.talk[k] || 0, sound[k] || 0, SPEED.talk);
    const open = Math.max(...Object.values(this.talk)); this.open = open;
    for (const k in this.face) { const s = k.startsWith('brow') ? SPEED.brow : k.startsWith('eye') || k === 'dull' ? SPEED.eye : SPEED.lip; this.face[k] = go(this.face[k], this.want[k] || 0, s); }

    if (t > this.nextBlink) { this.blinkAt = t; this.nextBlink = t + (1.6 + this.random() * 3) / Math.max(0.15, n.blink); }
    const b = t - this.blinkAt, lid = b < 0.07 ? b / 0.07 : b < 0.11 ? 1 : Math.max(0, 1 - (b - 0.11) / 0.13);
    // 가까이 선 상대를 볼 때는 두 눈을 번갈아 보고 가끔 입을 본다
    if (t > this.nextDart) { this.dart = [(this.dart[0] > 0 ? -1 : 1) * (0.6 + this.random()) * 1.3 * n.dart, (this.random() < 0.22 ? 3 : (this.random() - 0.5) * 1.2) * n.dart]; this.nextDart = t + 0.5 + this.random() * 1.6; }
    this.sx = go(this.sx || 0, this.dart[0], 26); this.sy = go(this.sy || 0, this.dart[1], 26);
    const wave = (a, b2) => Math.sin(t * a) * 0.6 + Math.sin(t * b2 + 1.7) * 0.4, shiver = n.shake * (Math.sin(t * 47) * 0.5 + Math.sin(t * 31 + 1) * 0.5), breath = Math.sin(t * 1.7 * n.breath), D = Math.PI / 180;

    const deep = 0.012 * (0.6 + 0.4 * n.breath), g1 = (t - this.gulpAt) / 0.55, gulp = g1 > 0 && g1 < 1 ? Math.sin(Math.PI * g1) : 0; // 울음이나 화를 삼킬 때 목이 한 번 움직인다
    this.bone('spine').rotation.set((n.lean * 0.5) * D, 0, wave(0.5, 0.83) * 0.006); this.bone('chest').rotation.set((n.lean * 0.4) * D - breath * deep - this.gasp * 0.035, n.yaw * 0.12 * D, 0);
    this.bone('neck').rotation.set((n.pitch * 0.45) * D + breath * deep * 0.5, n.yaw * 0.4 * D, n.roll * 0.4 * D); this.bone('head').rotation.set((n.pitch * 0.55 + wave(0.7, 1.13) * 0.5 + open * -1.4 + gulp * 3.2 - this.gasp * 1.2) * D, (n.yaw * 0.48 + wave(0.43, 0.9) * 0.7) * D + shiver * 0.004, (n.roll * 0.6 + wave(0.37, 0.71) * 0.4) * D);
    for (const [s, d] of [['left', 1], ['right', -1]]) { const m = this.bone(`${s}Shoulder`); if (m) m.rotation.z = d * (this.vrm.meta.metaVersion === '0' ? -1 : 1) * (n.shoulder * 0.12 + (breath * 0.5 + 0.5) * 0.02 + shiver * 0.01 + this.gasp * 0.05); }
    this.stance(n.fist); if (n.hand > 0.01) this.reach(n.hand, this.place);
    this.vrm.lookAt.autoUpdate = false; this.vrm.lookAt.yaw = n.lookX + this.sx; this.vrm.lookAt.pitch = n.lookY + this.sy;
    this.vrm.update(dt);

    const w = {}; for (const k in SHAPES) w[k] = this.face[k];
    // 감추려는 표정은 반 초도 안 되게 번쩍 지나간다
    if (this.flash) { const s = t - this.flash.at, on = T.MathUtils.smoothstep(s, 0, 0.07) * (1 - T.MathUtils.smoothstep(s, 0.22, 0.42)); for (const k in SHAPES) w[k] = w[k] * (1 - on) + (this.flash.face[k] || 0) * on; }
    w.lipPress += gulp * 0.7;
    const smiling = Math.min(1, w.eyeSmile + w.eyeShut); w.eyeShut = Math.min(1, w.eyeShut + lid * (1 - smiling)); w.lipPress += shiver * 0.18 * (1 - open); w.browSad += Math.max(0, shiver) * 0.15; w.mouthSad += Math.max(0, -shiver) * 0.12;
    for (const k of ['a', 'i', 'u', 'e', 'o']) w[k] += this.talk[k]; for (const k of ['lipPress', 'mouthGasp', 'mouthLaugh', 'mouthAngry']) w[k] *= 1 - 0.75 * open; for (const k of ['mouthSmile', 'mouthSad', 'smileL', 'smileR', 'sadL', 'sadR']) w[k] *= 1 - 0.35 * open;
    for (const m of this.skins) for (const k in SHAPES) { const i = m.morphTargetDictionary[`Fcl_${SHAPES[k]}`]; if (i !== undefined) m.morphTargetInfluences[i] = T.MathUtils.clamp(w[k] * (k.startsWith('brow') ? 1.7 : 1), 0, k.startsWith('brow') ? 1.9 : 1); }
    if (this.pool) { this.pool.material.opacity = n.wet; this.pool.visible = n.wet > 0.02; }
    for (const m of this.blushes) m.material.opacity = n.blush * 0.75;
    this.fall = g.tear ? (this.fall || 0) + dt * 0.42 * g.tear : 0; this.trails.forEach((m, i) => { m.userData.run.value = Math.max(0, this.fall - i * 0.3) ; m.visible = m.material.opacity > 0.01 || g.tear > 0; m.material.opacity = g.tear ? 0.95 : Math.max(0, m.material.opacity - dt); });
  }
}
/** 같은 얼굴을 재질별로 나눠 그린 조각들은 모양 데이터를 함께 쓴다. 이름표만 맞춘다 */
function halveNames(mesh) { for (const name of HALVES) for (const s of ['L', 'R']) { mesh.morphTargetDictionary[`Fcl_${name}_${s}`] = mesh.morphTargetInfluences.length; mesh.morphTargetInfluences.push(0); } }
export { SHAPES };
