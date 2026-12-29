import * as T from 'three';
import { Actor, LOOKS } from './actor.js';
import { SCENES, Player, selfDirected } from './scenes.js';
import { studio } from './studio.js';

const $ = (id) => document.getElementById(id), canvas = $('view');
const BYTES = { man: 7690632, woman: 7923964 };
// 카메라 거리마다 화면에 담는 세로 길이(m)와 바라보는 높이(머리 뼈 기준)
const SHOTS = { close: { tall: 0.36, up: 0.055, fov: 18 }, bust: { tall: 0.72, up: -0.06, fov: 22 }, full: { tall: 1.85, up: -0.68, fov: 26 } };
const renderer = new T.WebGLRenderer({ canvas, antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const world = new T.Scene(), aim = studio(renderer, world);
const camera = new T.PerspectiveCamera(20, 1, 0.05, 20), cast = {}, lines = {}, clips = {};
let who = 'man', shot = 'close', scene = SCENES[0], player = null, begun = false, muted = false, audio = null, playing = [], headY = 1.4, last = 0;

function frame() {
  const s = SHOTS[shot], w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
  if (renderer.domElement.width !== Math.round(w * renderer.getPixelRatio()) || renderer.domElement.height !== Math.round(h * renderer.getPixelRatio())) renderer.setSize(w, h, false);
  // 세로로 긴 화면에서는 얼굴 옆이 잘리므로 더 물러난다
  const tall = Math.max(s.tall, (s.tall * 0.8) / (w / h)); camera.fov = s.fov; camera.aspect = w / h; camera.updateProjectionMatrix();
  const y = headY + s.up; camera.position.set(0, y + 0.01, tall / 2 / Math.tan((s.fov * Math.PI) / 360)); camera.lookAt(0, y, 0);
}
function tick(now) {
  requestAnimationFrame(tick); let dt = Math.min(0.5, (now - last) / 1000); last = now; if (!player) return; if (!begun) dt = 0;
  // 화면이 느린 기기에서도 연기의 박자는 같아야 하므로 잘게 나눠 돌린다
  while (dt > 0) { player.step(Math.min(dt, 1 / 60)); dt -= 1 / 60; }
  const c = begun ? player.caption : null; $('subtitle').textContent = c?.text || ''; $('subtitle').className = c?.who || ''; frame(); renderer.render(world, camera);
}
function play(next) {
  scene = next; for (const b of document.querySelectorAll('li button')) b.setAttribute('aria-current', b.dataset.scene === scene.id);
  hush(); if (!cast[who]) return; const now = { who, id: scene.id };
  player = new Player(cast[who], scene, lines[who][scene.id], (kind) => sound(now, kind)); if (begun) { clip(now, 'heard'); clip(now, 'line'); }
}
function hush() { for (const s of playing) s.stop(); playing = []; }
/** 목소리 파일은 고른 장면 것만 받는다. 한 번 받은 것은 다시 받지 않는다 */
function clip({ who: w, id }, kind) {
  const url = `voices/${w}-${id}${kind === 'heard' ? '-heard' : ''}.mp3`;
  return (clips[url] ||= fetch(url).then((x) => { if (!x.ok) throw new Error(`목소리를 읽지 못했습니다 (${x.status})`); return x.arrayBuffer(); }).then((b) => audio.decodeAudioData(b)).catch((e) => { delete clips[url]; console.error(e); return null; }));
}
async function sound(now, kind) {
  if (muted || !audio) return; const mine = player, at = mine?.t ?? 0, buffer = await clip(now, kind); if (!buffer || muted || (mine && player !== mine)) return;
  const s = audio.createBufferSource(), g = audio.createGain(); g.gain.value = 1.7; s.buffer = buffer; s.connect(g).connect(audio.destination); s.start(0, Math.max(0, (mine?.t ?? 0) - at)); playing.push(s); // 늦게 받아졌으면 그만큼 건너뛰어 입과 맞춘다
}
/** 브라우저는 사람이 누르기 전에는 소리를 못 내게 막는다. 그래서 처음 한 번은 버튼을 누르게 한다 */
async function begin() {
  if (!begun) { begun = true; $('start').hidden = true; audio = new (window.AudioContext || window.webkitAudioContext)(); await audio.resume(); }
}
async function call(name) {
  who = name; for (const b of $('actors').children) b.setAttribute('aria-pressed', b.dataset.actor === name);
  const wait = $('loading'); player = null;
  if (!cast[name]) {
    wait.hidden = false; wait.textContent = '배우를 부르는 중';
    try { lines[name] = await (await fetch(`voices/${name}.json`)).json(); cast[name] = await Actor.load(`actors/${name}.glb`, (n) => { if (who === name) wait.textContent = `배우를 부르는 중 ${Math.min(99, Math.round((n / BYTES[name]) * 100))}%`; }, LOOKS[name]); }
    catch (e) { console.error(e); if (who === name) wait.textContent = '배우를 부르지 못했습니다. 새로고침해 주세요.'; return; }
  }
  if (who !== name) return; // 기다리는 사이 다른 배우를 골랐다
  for (const k in cast) world.remove(cast[k].root); world.add(cast[name].root); cast[name].root.updateMatrixWorld(true); cast[name].reset(); cast[name].step(0); cast[name].root.updateMatrixWorld(true);
  headY = cast[name].vrm.humanoid.getRawBoneNode('head').getWorldPosition(new T.Vector3()).y; aim(headY); wait.hidden = true; $('start').hidden = begun; play(scene);
}

function list(s, to) {
  const li = document.createElement('li'), b = document.createElement('button'), name = document.createElement('strong'), note = document.createElement('span');
  name.textContent = s.same ? `“괜찮아.” ${s.name}` : s.name; note.textContent = s.note; b.dataset.scene = s.id; b.append(name, note); $(to).append(li); li.append(b);
  b.onclick = async () => { await begin(); if (s.who && s.who !== who) { scene = s; await call(s.who); } else play(s); }; // 배우 AI의 장면은 배역이 정해져 있어 그 배우로 바꾼다
}
for (const s of SCENES) list(s, s.same ? 'same' : 'more');
selfDirected().then((all) => all.forEach((s) => list(s, 'self'))).catch((e) => { console.error(e); $('self').textContent = '연기 지시를 읽지 못했습니다. 새로고침해 주세요.'; });
$('actors').onclick = (e) => { const a = e.target.dataset.actor; if (!a) return; if (scene.who && scene.who !== a) scene = SCENES[0]; call(a); };
$('shots').onclick = (e) => { if (!e.target.dataset.shot) return; shot = e.target.dataset.shot; for (const b of $('shots').children) b.setAttribute('aria-pressed', b === e.target); };
$('again').onclick = $('start').onclick = async () => { await begin(); play(scene); };
$('sound').onclick = () => { muted = !muted; if (muted) hush(); $('sound').setAttribute('aria-pressed', !muted); $('sound').textContent = muted ? '소리 꺼짐' : '소리 켜짐'; };
requestAnimationFrame(tick); call('man');
window.stage = { get player() { return player; } }; // 시험에서 연기가 어디까지 갔는지 본다
