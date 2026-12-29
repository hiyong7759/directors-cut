// 배우 명단 화면. 한 명을 골라 자세와 연기를 시켜 보고, 화면을 끌어 돌려 본다
import * as T from 'three';
import { CAST, load, mime } from './cast.js';
import { SCENES, Player } from './scenes.js';
import { TONES, prepare, saved, voiceFor } from './voice.js';
import { studio } from './studio.js';

const $ = (id) => document.getElementById(id), canvas = $('view');
const SHOTS = { close: { tall: 0.4, up: 0.05, fov: 18 }, bust: { tall: 0.85, up: -0.1, fov: 22 }, full: { tall: 2.0, up: null, fov: 26 } }, POSES = { stand: '서기', sit: '앉기', walk: '걷기', listen: '듣기', phone: '전화', hold: '물건 들기', reach: '손 뻗기', table: '탁자 앞', folded: '팔짱' };
const renderer = new T.WebGLRenderer({ canvas, antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const world = new T.Scene(), aim = studio(renderer, world), camera = new T.PerspectiveCamera(20, 1, 0.05, 20), ready = {}, eye = new T.Vector3();
const floor = new T.Mesh(new T.CircleGeometry(3, 48), new T.ShadowMaterial({ opacity: 0.25 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; world.add(floor);
const stool = new T.Mesh(new T.CylinderGeometry(0.19, 0.17, 0.47, 32), new T.MeshStandardMaterial({ color: '#6d5a48', roughness: 0.8 })); stool.position.y = 0.235; stool.visible = false; stool.castShadow = stool.receiveShadow = true; world.add(stool);
const NAMES = { plain: '담담하게', low: '망설이며', bright: '힘 있게', truly: '다정하게', happy: '신나서', mask: '억지로 웃으며', hold: '울음을 참으며', cry: '울면서', angry: '화내며', swallow: '화를 누르며', alive: '놀라서', lie: '둘러대며', doubt: '떠보며', flutter: '설레며' };
// 말투에 어울리는 얼굴. scenes.js의 장면에서 대사하는 순간의 얼굴을 빌려 쓴다
const FACE = { truly: 'truly', happy: 'truly', mask: 'mask', hold: 'hold', cry: 'hold', swallow: 'swallow', angry: 'swallow', flutter: 'flutter', lie: 'lie', doubt: 'doubt', alive: 'alive' };
let hello = null, audio = null, sound = null, voiced = false, turnAt = 0, words = null; // turnAt: 마지막에 누른 것만 소리를 낸다
let actor = null, wanted = '', player = null, shot = 'full', pose = 'stand', turn = 0, last = 0;

function frame() {
  const s = SHOTS[shot], w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; const d = renderer.getPixelRatio();
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) renderer.setSize(w, h, false);
  actor.vrm.humanoid.getRawBoneNode('head').getWorldPosition(eye); const tall = Math.max(s.tall, (s.tall * 0.6) / (w / h)), y = s.up === null ? 0.88 : eye.y + s.up, far = tall / 2 / Math.tan((s.fov * Math.PI) / 360), z = s.up === null ? 0 : eye.z;
  camera.fov = s.fov; camera.aspect = w / h; camera.position.set(Math.sin(turn) * far, y + 0.02, z + Math.cos(turn) * far); camera.lookAt(0, y, z); camera.updateProjectionMatrix();
}
function tick(now) {
  requestAnimationFrame(tick); let dt = Math.min(0.2, (now - last) / 1000); last = now; if (!actor) return;
  while (dt > 0) { const d = Math.min(dt, 1 / 60); if (player) { player.step(d); if (player.t > player.secs) player = null; } else actor.step(d); dt -= 1 / 60; }
  const c = player?.caption || (words && actor.t < words.until ? { who: 'me', text: words.text } : null); $('subtitle').textContent = c?.text || ''; $('subtitle').className = c?.who || ''; stool.visible = actor.body.sit > 0.5; frame(); renderer.render(world, camera);
}
const press = (box, on) => { for (const b of $(box).querySelectorAll('button')) b.setAttribute('aria-pressed', b === on); };
function stand(name) { pose = name; actor?.pose(name); press('poses', $('poses').querySelector(`[data-pose=${name}]`)); }
/** 버튼을 누른 순간에 불러야 브라우저가 소리를 내게 해 준다 */
function wake() { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); hush(); player = null; words = null; return ++turnAt; }
function hush() { try { sound?.stop(); } catch { /* 이미 끝났다 */ } sound = null; }
async function play(data, wait = 0) { const b = await audio.decodeAudioData(data.slice(0)); return () => { hush(); sound = audio.createBufferSource(); const g = audio.createGain(); g.gain.value = 1.7; sound.buffer = b; sound.connect(g).connect(audio.destination); sound.start(audio.currentTime + wait); }; }
const tell = (text) => { $('voicing').textContent = text; };
/** 표정과 함께 한마디 한다 */
function speakNow(v, start, line, tone) { const from = SCENES.find((s) => s.id === FACE[tone]), cue = from?.cues.find(([on]) => on === 'line')?.[2]; player = null; if (cue) actor.cue(cue); else actor.cue({ face: { browUp: 0.25 }, body: { pitch: 1 } }); actor.say(v); words = { text: line, until: actor.t + v.secs + 0.6 }; start(); }
async function greet() { const now = wake(), id = wanted; try { hello ||= await (await fetch('voices/hello.json')).json(); const start = await play(await (await fetch(`voices/hello-${id}.mp3`)).arrayBuffer()); if (now === turnAt && actor === ready[id]) speakNow(hello[id], start, hello[id].line, hello[id].tone); } catch (e) { console.error(e); tell('목소리를 읽지 못했습니다. 다시 눌러 주세요.'); } }
async function voiceOn() { $('voice').disabled = true; try { await prepare((got, all) => tell(`목소리를 받는 중 ${Math.round((got / all) * 100)}%`)); voiced = true; tell(''); $('voice').hidden = true; $('write').hidden = false; } catch (e) { console.error(e); tell('목소리를 받지 못했습니다. 다시 눌러 주세요.'); } $('voice').disabled = false; }
async function sayThis() { const line = $('line').value.trim(), tone = $('tone').value, id = wanted, now = wake(); if (!line || !actor) return; tell('목소리를 만드는 중'); const v = await voiceFor(id, line, { tone }); if (now !== turnAt) return; tell(v ? '' : '이 대사는 소리로 만들지 못했습니다.'); if (v && actor === ready[id]) speakNow(v, await play(v.audio), line, tone); }
async function act(scene) {
  if (!actor) return; const now = wake(), id = wanted; let v = null, start = null; if (voiced) { tell('목소리를 만드는 중'); v = await voiceFor(id, scene.line, { tone: scene.id }); if (now !== turnAt || actor !== ready[id]) return; tell(''); if (v) start = await play(v.audio); }
  v ||= mime(scene.line); const body = { ...actor.body }; player = new Player(actor, scene, { ...v, heard: mime(scene.heard).secs }, (kind) => { if (kind === 'line') start?.(); }); actor.pose(pose); for (const k of ['sit', 'walk', 'left', 'right', 'stride']) actor.body[k] = body[k];
}
async function call(id) {
  wanted = id; turnAt++; hush(); words = null; tell(''); const who = CAST.find((c) => c.id === id); player = null; $('who').textContent = who.name; $('about').textContent = `${who.age}세 · ${who.roles.join(', ')}`; for (const b of $('cast').querySelectorAll('button')) b.setAttribute('aria-current', b.dataset.id === id);
  const wait = $('loading'); wait.hidden = !!ready[id]; wait.textContent = '배우를 부르는 중';
  try { ready[id] ||= await load(id); } catch (e) { console.error(e); if (wanted === id) wait.textContent = '배우를 부르지 못했습니다. 새로고침해 주세요.'; return; }
  if (wanted !== id) return; wait.hidden = true; if (actor) world.remove(actor.root); actor = ready[id]; world.add(actor.root); actor.reset(); stand(pose); actor.step(0); actor.root.updateMatrixWorld(true); aim(actor.sizes.hips * actor.root.scale.x + 0.1);
}
const tag = (box, text, data, run) => { const b = document.createElement('button'); b.textContent = text; Object.assign(b.dataset, data); b.setAttribute('aria-pressed', false); b.onclick = run; $(box).append(b); };
for (const k in POSES) tag('poses', POSES[k], { pose: k }, () => stand(k)); for (const s of SCENES) tag('acts', s.name, {}, () => act(s));
for (const c of CAST) { const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('strong'), t = document.createElement('span'); n.textContent = c.name; t.textContent = `${c.age}세 · ${c.roles.join(', ')}`; b.dataset.id = c.id; b.append(n, t); b.onclick = () => call(c.id); li.append(b); $('cast').append(li); }
for (const k in TONES) { const o = document.createElement('option'); o.value = k; o.textContent = NAMES[k]; $('tone').append(o); }
$('hello').onclick = greet; $('voice').onclick = () => { wake(); voiceOn(); }; $('write').onsubmit = (e) => { e.preventDefault(); sayThis(); }; saved().then((yes) => { if (yes) voiceOn(); });
$('shots').onclick = (e) => { if (!e.target.dataset.shot) return; shot = e.target.dataset.shot; press('shots', e.target); };
let drag = null; canvas.style.touchAction = 'pan-y'; canvas.onpointerdown = (e) => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); }; canvas.onpointermove = (e) => { if (drag === null) return; turn -= (e.clientX - drag) * 0.008; drag = e.clientX; }; canvas.onpointerup = canvas.onpointercancel = () => { drag = null; };
{ const s = world.children.find((o) => o.isDirectionalLight).shadow.camera; Object.assign(s, { left: -1.1, right: 1.1, top: 1.25, bottom: -1.25 }); s.updateProjectionMatrix(); }
requestAnimationFrame(tick); call(new URLSearchParams(location.search).get('who') || 'clerk');
window.stage = { get actor() { return actor; }, get player() { return player; } };
