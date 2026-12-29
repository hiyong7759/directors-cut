// 만화풍 배경 시안. 촬영 세트 시안과 같은 카메라 자리에서 배우 뒤에 배경이 어떻게 걸리는지 본다
import * as T from 'three';
import { Actor, LOOKS } from 'toon-actor/actor.js';
import { room, TIMES, SEATS } from './room.js';
import { FAR, NEAR } from './kit.js';

const $ = (id) => document.getElementById(id), canvas = $('view');
// pos 카메라 자리(미터), at 보는 곳, fov 담는 넓이, blur 배우 뒤를 흐리는 정도
const SHOTS = [
  { id: 'all', name: '모두 보이게', pos: [0, 1.5, 3.05], at: [0, 1.02, -0.1], fov: 36, blur: 0 },
  { id: 'je', name: '지은 얼굴', note: '뒤로 부엌', pos: [0.1, 1.24, 0.76], at: '지은', fov: 27, blur: 1 },
  { id: 'mh', name: '민호 얼굴', note: '뒤로 책장', pos: [-0.1, 1.28, 0.78], at: '민호', fov: 27, blur: 1 },
  { id: 'over', name: '지은 어깨 너머 민호', pos: [-1.66, 1.45, 0.56], at: '민호', fov: 30, blur: 0.7 },
  { id: 'door', name: '문밖에서 엿보기', pos: [1.95, 1.42, 2.95], at: [0.15, 1.02, -0.1], fov: 38, blur: 0 },
  { id: 'table', name: '식탁 위', pos: [0.35, 1.55, 0.95], at: [0, 0.76, 0.04], fov: 34, blur: 0.4 },
  { id: 'window', name: '창가', pos: [0.2, 1.45, 0.1], at: [-0.75, 1.42, -2.3], fov: 48, blur: 0, empty: true },
  { id: 'kitchen', name: '부엌', pos: [0.9, 1.5, 0.35], at: [-2.8, 1.2, 0], fov: 46, blur: 0, empty: true },
  { id: 'shelf', name: '책장', pos: [-0.9, 1.5, 0.75], at: [2.8, 1.12, 0.05], fov: 42, blur: 0, empty: true },
];
const renderer = new T.WebGLRenderer({ canvas, antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.autoClear = false;
const world = new T.Scene(), light = room(world), camera = new T.PerspectiveCamera(36, 1.85, 0.05, 20), cast = {}, heads = {};
let shot = SHOTS[0], time = 'evening', actors = true, turn = [0, 0], last = 0, seen = 0;

// ── 배우 뒤 흐리기: 배경만 작게 그려 번지게 한 뒤 그 위에 식탁과 배우를 그린다 ──
const target = () => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 0 }), soft = [target(), target()], tiny = new T.WebGLRenderTarget(1, 1);
const lens = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), sheet = new T.Mesh(new T.PlaneGeometry(2, 2)), page = new T.Scene().add(sheet); sheet.frustumCulled = false;
const V2 = `varying vec2 v; void main() { v = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;
const smear = new T.ShaderMaterial({ uniforms: { map: { value: null }, step: { value: new T.Vector2() } }, vertexShader: V2, depthTest: false, depthWrite: false, fragmentShader: `uniform sampler2D map; uniform vec2 step; varying vec2 v; void main() { vec4 c = vec4( 0.0 ); float n = 0.0; for ( float i = -8.0; i <= 8.0; i++ ) { float w = exp( - i * i / 26.0 ); c += texture2D( map, v + step * i ) * w; n += w; } gl_FragColor = c / n; }` });
const lay = new T.ShaderMaterial({ uniforms: { map: { value: null } }, vertexShader: V2, depthTest: false, depthWrite: false, fragmentShader: `uniform sampler2D map; varying vec2 v; void main() { gl_FragColor = vec4( texture2D( map, v ).rgb, 1.0 );\n#include <colorspace_fragment>\n}` });
function render() {
  const w = canvas.width, h = canvas.height, on = actors && !shot.empty; for (const a of Object.values(cast)) a.seat.visible = on;
  // 그림자는 모든 것을 보고 만들어야 한다. 따로 그리면 배우 그림자가 벽에서 빠진다
  camera.layers.enableAll(); if (renderer.shadowMap.needsUpdate) { renderer.setRenderTarget(tiny); renderer.clear(); renderer.render(world, camera); }
  const blur = shot.blur;
  if (!blur) { renderer.setRenderTarget(null); renderer.clear(); renderer.render(world, camera); return; }
  const sw = Math.round(w / 2), sh = Math.round(h / 2); if (soft[0].width !== sw || soft[0].height !== sh) soft.forEach((s) => s.setSize(sw, sh));
  camera.layers.set(FAR); renderer.setRenderTarget(soft[0]); renderer.clear(); renderer.render(world, camera);
  sheet.material = smear; const r = blur * 0.0021;
  for (const [a, b, x, y] of [[0, 1, r * sh / sw, 0], [1, 0, 0, r]]) { smear.uniforms.map.value = soft[a].texture; smear.uniforms.step.value.set(x, y); renderer.setRenderTarget(soft[b]); renderer.render(page, lens); }
  sheet.material = lay; lay.uniforms.map.value = soft[0].texture; renderer.setRenderTarget(null); renderer.clear(); renderer.render(page, lens);
  camera.layers.set(NEAR); camera.layers.enable(0); renderer.render(world, camera);
}
function frame() {
  const w = canvas.clientWidth, h = canvas.clientHeight, p = renderer.getPixelRatio(); if (!w || !h) return false;
  if (canvas.width !== Math.round(w * p) || canvas.height !== Math.round(h * p)) renderer.setSize(w, h, false);
  const at = new T.Vector3(...(typeof shot.at === 'string' ? heads[shot.at] || [SEATS[shot.at][0], 1.2, 0] : shot.at)), from = new T.Vector3(...shot.pos).sub(at), s = new T.Spherical().setFromVector3(from);
  s.theta += turn[0]; s.phi = T.MathUtils.clamp(s.phi + turn[1], 0.35, 1.75); camera.position.setFromSpherical(s).add(at); camera.position.clamp(new T.Vector3(-2.2, 0.2, -1.8), new T.Vector3(2.4, 2.55, 3.5));
  camera.fov = shot.fov; camera.aspect = w / h; if (camera.aspect < 1.4) camera.fov = Math.min(75, 2 * Math.atan(Math.tan(shot.fov * Math.PI / 360) * 1.4 / camera.aspect) * 180 / Math.PI); // 세로 화면에서도 옆이 잘리지 않게 넓힌다
  camera.lookAt(at); camera.updateProjectionMatrix(); return true;
}
function tick(now) {
  requestAnimationFrame(tick); const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (actors && !shot.empty) for (const a of Object.values(cast)) { a.step(Math.min(dt, 1 / 30)); }
  if (seen++ % 3 === 0) renderer.shadowMap.needsUpdate = true; if (frame()) render();
}

/** 의자에 앉힌다. 다리만 접고 엉덩이를 방석 높이에 맞춘다 */
async function sit(name, file, mood) {
  const url = import.meta.resolve(`toon-actor/actors/${file}.glb`), a = await Actor.load(url, (n) => { got[file] = n; tell(); }, LOOKS[file]), [x, z, ry] = SEATS[name];
  const f = a.vrm.meta.metaVersion === '0' ? 1 : -1; for (const s of ['left', 'right']) { const d = s === 'left' ? 1 : -1; a.bone(`${s}UpperLeg`).rotation.set(f * 1.5, 0, d * f * 0.05); a.bone(`${s}LowerLeg`).rotation.set(-f * 1.5, 0, 0); }
  const stance = a.stance.bind(a); a.stance = (fist) => { stance(fist); for (const [s, d] of [['left', 1], ['right', -1]]) { a.bone(`${s}UpperArm`).rotation.set(f * 0.42, 0, d * f * 1.2); a.bone(`${s}LowerArm`).rotation.set(0, -d * f * 1.0, 0); } };
  a.cue(mood); a.step(0.01); a.root.updateMatrixWorld(true); const hip = a.vrm.humanoid.getRawBoneNode('hips').getWorldPosition(new T.Vector3());
  a.seat = new T.Group(); a.seat.add(a.root); a.root.position.y += 0.565 - hip.y; a.seat.position.set(x, 0, z); a.seat.rotation.y = ry; a.seat.translateZ(-0.05); world.add(a.seat); a.vrm.springBoneManager?.reset(); for (let i = 0; i < 60; i++) a.step(1 / 60);
  a.seat.updateMatrixWorld(true); heads[name] = a.vrm.humanoid.getRawBoneNode('head').getWorldPosition(new T.Vector3()).toArray(); heads[name][1] += 0.03; cast[name] = a;
}
const got = {}, SIZE = 7690632 + 7923964, tell = () => { $('loading').textContent = `배우를 부르는 중 ${Math.min(99, Math.round((got.man || 0) + (got.woman || 0)) / SIZE * 100 | 0)}%`; };

function press(box, key, value) { for (const b of $(box).querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset[key] === value); }
const pick = (s) => { shot = s; turn = [0, 0]; press('shots', 'shot', s.id); }, clock = (t) => { time = t; light(TIMES[t]); renderer.shadowMap.needsUpdate = true; press('times', 'time', t); };
for (const s of SHOTS) { const b = document.createElement('button'), n = document.createElement('strong'); n.textContent = s.name; b.dataset.shot = s.id; b.append(n); if (s.note) { const e = document.createElement('span'); e.textContent = s.note; b.append(e); } b.onclick = () => pick(s); $('shots').append(b); }
for (const [id, t] of Object.entries(TIMES)) { const b = document.createElement('button'); b.textContent = t.name; b.dataset.time = id; b.onclick = () => clock(id); $('times').append(b); }
$('people').onclick = () => { actors = !actors; $('people').setAttribute('aria-pressed', actors); $('people').textContent = actors ? '배우 있음' : '배우 없음'; };
canvas.onpointerdown = (e) => { let x = e.clientX, y = e.clientY; canvas.setPointerCapture(e.pointerId); canvas.onpointermove = (v) => { turn[0] -= (v.clientX - x) * 0.005; turn[1] -= (v.clientY - y) * 0.004; x = v.clientX; y = v.clientY; }; canvas.onpointerup = canvas.onpointercancel = () => { canvas.onpointermove = null; }; };
canvas.ondblclick = () => { turn = [0, 0]; };

clock(time); pick(shot); requestAnimationFrame(tick);
Promise.all([sit('지은', 'woman', { face: { mouthSmile: 0.25, browSoft: 0.2 }, body: { lookY: 2 } }), sit('민호', 'man', { face: { mouthSmile: 0.15 }, body: { pitch: 2 } })]).then(() => { $('loading').hidden = true; document.body.dataset.ready = '1'; }).catch((e) => { console.error(e); $('loading').textContent = '배우를 부르지 못했습니다. 새로고침해 주세요.'; });
window.stage = { pick: (id) => pick(SHOTS.find((s) => s.id === id)), clock, renderer };
