import * as T from 'three';
import { Actor } from './actor.js';
import { SCENES, Player } from './scenes.js';

const $ = (id) => document.getElementById(id), canvas = $('view');
const BYTES = { man: 7690632, woman: 7923964 };
// 카메라 거리마다 화면에 담는 세로 길이(m)와 바라보는 높이(머리 뼈 기준)
const SHOTS = { close: { tall: 0.36, up: 0.055, fov: 18 }, bust: { tall: 0.72, up: -0.06, fov: 22 }, full: { tall: 1.85, up: -0.68, fov: 26 } };
const renderer = new T.WebGLRenderer({ canvas, antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const world = new T.Scene(); world.background = new T.Color('#79828a');
const sun = new T.DirectionalLight(0xffffff, 1.9); sun.position.set(1, 1.2, 1.6); world.add(sun, new T.AmbientLight(0xffffff, 0.65));
const camera = new T.PerspectiveCamera(20, 1, 0.05, 20), cast = {};
let who = 'man', shot = 'close', scene = SCENES[0], player = null, headY = 1.4, last = 0;

function frame() {
  const s = SHOTS[shot], w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
  if (renderer.domElement.width !== Math.round(w * renderer.getPixelRatio()) || renderer.domElement.height !== Math.round(h * renderer.getPixelRatio())) renderer.setSize(w, h, false);
  // 세로로 긴 화면에서는 얼굴 옆이 잘리므로 더 물러난다
  const tall = Math.max(s.tall, (s.tall * 0.8) / (w / h)); camera.fov = s.fov; camera.aspect = w / h; camera.updateProjectionMatrix();
  const y = headY + s.up; camera.position.set(0, y + 0.01, tall / 2 / Math.tan((s.fov * Math.PI) / 360)); camera.lookAt(0, y, 0);
}
function tick(now) {
  requestAnimationFrame(tick); let dt = Math.min(0.1, (now - last) / 1000); last = now; if (!player) return;
  // 화면이 느린 기기에서도 연기의 박자는 같아야 하므로 잘게 나눠 돌린다
  while (dt > 0) { player.step(Math.min(dt, 1 / 60)); dt -= 1 / 60; }
  $('subtitle').textContent = player.talking ? scene.line : ''; frame(); renderer.render(world, camera);
}
function play(next) {
  scene = next; for (const b of document.querySelectorAll('li button')) b.setAttribute('aria-current', b.dataset.scene === scene.id);
  if (cast[who]) player = new Player(cast[who], scene);
}
async function call(name) {
  who = name; for (const b of $('actors').children) b.setAttribute('aria-pressed', b.dataset.actor === name);
  const wait = $('loading'); player = null;
  if (!cast[name]) {
    wait.hidden = false; wait.textContent = '배우를 부르는 중';
    try { cast[name] = await Actor.load(`actors/${name}.glb`, (n) => { if (who === name) wait.textContent = `배우를 부르는 중 ${Math.min(99, Math.round((n / BYTES[name]) * 100))}%`; }); }
    catch (e) { console.error(e); if (who === name) wait.textContent = '배우를 부르지 못했습니다. 새로고침해 주세요.'; return; }
  }
  if (who !== name) return; // 기다리는 사이 다른 배우를 골랐다
  for (const k in cast) world.remove(cast[k].root); world.add(cast[name].root); cast[name].reset(); cast[name].step(0); cast[name].root.updateMatrixWorld(true);
  headY = cast[name].vrm.humanoid.getRawBoneNode('head').getWorldPosition(new T.Vector3()).y; wait.hidden = true; play(scene);
}

for (const s of SCENES) {
  const li = document.createElement('li'), b = document.createElement('button'), name = document.createElement('strong'), note = document.createElement('span');
  name.textContent = s.line === '괜찮아.' ? `“괜찮아.” ${s.name}` : s.name; note.textContent = s.note; b.dataset.scene = s.id; b.append(name, note); b.onclick = () => play(s); li.append(b); $(s.line === '괜찮아.' ? 'same' : 'more').append(li);
}
$('actors').onclick = (e) => e.target.dataset.actor && call(e.target.dataset.actor);
$('shots').onclick = (e) => { if (!e.target.dataset.shot) return; shot = e.target.dataset.shot; for (const b of $('shots').children) b.setAttribute('aria-pressed', b === e.target); };
$('again').onclick = () => play(scene);
requestAnimationFrame(tick); call('man');
window.stage = { get player() { return player; } }; // 시험에서 연기가 어디까지 갔는지 본다
