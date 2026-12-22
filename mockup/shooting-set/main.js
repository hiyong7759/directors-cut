// 촬영 세트 시안의 조작. 연기 한 번을 여러 카메라로 보며 어느 순간에 어느 화면을 쓸지 고르고, 카메라와 조명을 언제든 바꾼다.
import { LINES, LENGTH } from './take.js';
import { CAMERAS, MORE, FIRST_CUT, TIPS, LIGHTS, COLORS, MOODS } from './presets.js';
import { pose, shoot, setLights, SEAT, AIM } from './set.js';

const $ = (id) => document.getElementById(id), KEY = 'directors-cut-set-mockup', copy = (x) => structuredClone(x);
function el(tag, props = {}, ...kids) {
  const { cls, ...rest } = props, n = document.createElement(tag);
  if (cls) n.className = cls;
  for (const [k, v] of Object.entries(rest)) k in n ? n[k] = v : n.setAttribute(k, v);
  n.append(...kids.filter(Boolean));
  return n;
}
const at = (i, d) => (i < 0 ? 0 : LINES[i].at + d);
const lightsOf = (mood) => LIGHTS.map((l) => ({ ...copy(l), power: mood.set[l.id][0], color: mood.set[l.id][1] }));
const fresh = () => ({ cams: CAMERAS.map((c, i) => ({ x: 0, y: 0, move: 0, ...copy(c), no: i + 1 })), cuts: FIRST_CUT.map(([i, d, k]) => ({ t: at(i, d), cam: k })), lights: lightsOf(MOODS[0]), mood: MOODS[0].name });
const MAX = 9; // 모니터가 두세 줄을 넘으면 한눈에 안 들어온다

let s = fresh(), t = 0, sel = 'all', tab = 'best', playing = false, dirty = true, own = false; // own: 완성본 대신 고른 카메라를 보고 있다
const past = [];
const camOf = (key) => s.cams.find((c) => c.key === key), cutAt = (x) => s.cuts.findLast((c) => c.t <= x + 0.001) || s.cuts[0];
function save() { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 저장이 막혀도 시안은 볼 수 있다 */ } }
function keep() { past.push(copy(s)); if (past.length > 60) past.shift(); $('undo').disabled = false; }
function change(f) { keep(); f(); draw(); }

// ── 화면 고르기 ──
function see(key) { if (playing) toggle(); sel = key; own = true; if (tab === 'light') tab = 'cam'; draw(); }
function cut(key) {
  change(() => {
    const now = cutAt(t), start = t - now.t < 0.35 ? now.t : t; // 컷 시작점 근처에서 누르면 그 컷의 화면을 바꾼 것으로 본다
    s.cuts = [...s.cuts.filter((c) => c.t !== start), { t: start, cam: key }].sort((a, b) => a.t - b.t).filter((c, i, all) => !i || all[i - 1].cam !== c.cam);
    sel = key; own = false;
  });
}
function seek(x) { t = Math.max(0, Math.min(LENGTH - 0.02, x)); own = false; sel = cutAt(t).cam; draw(); }
function toggle() { playing = !playing; if (playing) { own = false; if (t > LENGTH - 0.1) t = 0; } last = 0; $('go').textContent = playing ? '멈춤' : '재생'; dirty = true; }
function plant(c) {
  if (!camOf(c.key)) change(() => { s.cams.push({ x: 0, y: 0, move: 0, ...copy(c), no: Math.max(...s.cams.map((k) => k.no)) + 1 }); });
  see(c.key);
}
function remove(key) { change(() => { s.cams = s.cams.filter((c) => c.key !== key); const to = s.cams[0].key; s.cuts = s.cuts.map((c) => (c.cam === key ? { ...c, cam: to } : c)).filter((c, i, all) => !i || all[i - 1].cam !== c.cam); sel = to; own = false; }); }

// 두 사람을 잇는 선의 어느 쪽에 카메라가 있는가. 지은과 민호는 z=0에 마주 앉아 있다
const side = (c) => Math.sign(c.pos[2]), pairOnly = (c) => !['전화기', '식탁 위', '그림'].includes(c.aim);
const flips = (i) => { const a = camOf(s.cuts[i - 1]?.cam), b = camOf(s.cuts[i].cam); return !!a && pairOnly(a) && pairOnly(b) && side(a) !== side(b); };

// ── 그리기 ──
const monitors = new Map(), previews = [];
let last = 0, round = 0;
function size(c, w) { w = Math.round(w); const h = Math.round(w / 1.85); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } }
const nearOf = (cam, x) => { if (!cam.move) return 0; const i = s.cuts.indexOf(cutAt(x)), a = s.cuts[i].t, b = s.cuts[i + 1]?.t ?? LENGTH; return cam.move * 0.28 * Math.min(1, (x - a) / Math.max(1, b - a)); };
function frame(now) {
  requestAnimationFrame(frame);
  if (playing) {
    t += last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
    if (t >= LENGTH) { t = LENGTH - 0.02; toggle(); }
    dirty = true;
  }
  if (!dirty) return;
  dirty = false;
  const on = camOf(own ? sel : cutAt(t).cam);
  pose(t);
  const m = $('main'); size(m, Math.min(1600, m.clientWidth * Math.min(2, devicePixelRatio)));
  shoot(m, on, own ? 0 : nearOf(on, t), true);
  // 재생 중에는 작은 모니터를 두 대씩 번갈아 그려 느린 컴퓨터에서도 연기가 끊기지 않게 한다
  const all = [...monitors].filter(([k]) => camOf(k)), few = playing ? [0, 1].map((i) => all[(round + i) % all.length]) : all;
  round += 2;
  for (const [k, c] of few) { size(c, 320); shoot(c, camOf(k), 0); }
  if (!playing) for (const [p, c] of previews) { size(c, 300); shoot(c, p, 0); }
  moving(on);
}
// 시간이 흐를 때마다 바뀌는 글자와 표시만 고친다
let shown = '';
function moving(on) {
  const i = LINES.findLastIndex((l) => l.at <= t + 0.01), l = LINES[i], air = cutAt(t), name = `${on.no}번 ${on.name}`;
  $('on').textContent = own ? `${name} · 살펴보는 중` : name; $('on').className = own ? '' : 'air';
  $('sub').textContent = l && t < l.end ? l.text : '';
  $('clock').textContent = `${t.toFixed(1)} / ${LENGTH.toFixed(1)}초`;
  $('head').style.left = `${t / LENGTH * 100}%`;
  if (playing) { const box = $('line'), x = t / LENGTH * box.scrollWidth; if (box.scrollWidth > box.clientWidth && (x < box.scrollLeft + 20 || x > box.scrollLeft + box.clientWidth - 40)) box.scrollLeft = x - 40; }
  const state = [i, air.t, on.key, own].join();
  if (state === shown) return;
  shown = state;
  [...$('lines').children].forEach((n, k) => n.classList.toggle('now', k === i));
  [...$('cuts').children].forEach((n, k) => n.classList.toggle('now', s.cuts[k] === air));
  for (const [k, c] of monitors) { const box = c.closest('.mon'); box.classList.toggle('air', !own && k === on.key); box.classList.toggle('sel', own && k === on.key); }
  const [key, why] = TIPS[Math.max(0, i)], tip = [...CAMERAS, ...MORE].find((c) => c.key === key);
  $('tip').replaceChildren(el('span', {}, `이 대사 추천: ${why}`), el('button', { type: 'button', onclick: () => plant(tip) }, tip.name));
  drawPlan(); note();
}

function draw() {
  save(); shown = ''; dirty = true; setLights(s.lights);
  $('undo').disabled = !past.length;
  $('lines').replaceChildren(...LINES.map((l) => el('span', { style: `left:${l.at / LENGTH * 100}%;width:${(l.end - l.at) / LENGTH * 100}%`, title: `${l.who}: ${l.text}` }, `${l.who} ${l.text}`)));
  $('cuts').replaceChildren(...s.cuts.map((c, i) => { const cam = camOf(c.cam), end = s.cuts[i + 1]?.t ?? LENGTH; return el('button', { type: 'button', cls: flips(i) ? 'flip' : '', style: `left:${c.t / LENGTH * 100}%;width:${(end - c.t) / LENGTH * 100}%`, title: `${cam.no}번 ${cam.name}`, onclick: (e) => { e.stopPropagation(); seek(c.t); } }, `${cam.no} ${cam.name}`); }));
  if ([...monitors.keys()].join() !== s.cams.map((c) => c.key).join()) {
    monitors.clear();
    $('wall').replaceChildren(...s.cams.map((c) => {
      const pic = el('canvas'); monitors.set(c.key, pic);
      return el('div', { cls: 'mon' }, el('button', { type: 'button', cls: 'see', 'aria-label': `${c.no}번 ${c.name} 크게 보기`, onclick: () => see(c.key) }, pic), el('div', {}, el('b', {}, `${c.no} ${c.name}`), el('button', { type: 'button', cls: 'cut', 'aria-label': `여기서 ${c.name} 화면으로 컷`, onclick: () => cut(c.key) }, '컷')));
    }));
  }
  drawPanel(); drawPlan();
}

// ── 평면도 ──
const tag = (name, props, ...kids) => { const n = document.createElementNS('http://www.w3.org/2000/svg', name); for (const [k, v] of Object.entries(props)) typeof v === 'function' ? n[k] = v : n.setAttribute(k, v); n.append(...kids); return n; };
const PX = 100; // 1미터를 평면도 100칸으로 그린다
function drawPlan() {
  const now = camOf(own ? sel : cutAt(t).cam), kids = [
    tag('rect', { x: -300, y: -240, width: 600, height: 240, fill: side(now) < 0 ? '#f6dcd7' : '#e2e8ea' }),
    tag('rect', { x: -285, y: -240, width: 570, height: 615, fill: 'none', stroke: '#87929a', 'stroke-width': 4 }),
    tag('rect', { x: -220, y: -244, width: 170, height: 9, fill: '#7fa3d8' }),
    tag('rect', { x: -68, y: -43, width: 136, height: 86, fill: '#a17a57', rx: 3 }),
    tag('line', { x1: -285, x2: 285, y1: 0, y2: 0, stroke: '#b3261a', 'stroke-width': 3, 'stroke-dasharray': '10 8' }),
  ];
  for (const [n, [x, z]] of Object.entries(SEAT)) kids.push(tag('circle', { cx: x * PX, cy: z * PX, r: 25, fill: '#1b2226' }), Object.assign(tag('text', { x: x * PX, y: z * PX + 7, style: 'fill:#fff;font-size:19px' }), { textContent: n }));
  if (tab === 'light') for (const l of s.lights) kids.push(grab(l.pos, `${l.name} 자리`, tag('circle', { r: 27, fill: l.power ? l.color : '#fff', 'fill-opacity': 0.25 + l.power / 135, stroke: '#1b2226', 'stroke-width': 2.5 }), Object.assign(tag('text', { y: 48, style: 'font-size:17px' }), { textContent: l.name.split(' ')[0].replace('얼굴을', '얼굴').replace('그늘을', '그늘').replace('뒤에서', '뒤').replace('창밖', '창밖') })));
  const order = [...s.cams].sort((a, b) => (a === now) - (b === now));
  if (tab !== 'light') for (const c of order) {
    const a = AIM[c.aim], turn = Math.atan2(a.z - c.pos[2], a.x - c.pos[0]) * 180 / Math.PI, half = Math.tan(c.fov / 2 * Math.PI / 180) * 1.85, mine = c === now, far = Math.hypot(a.x - c.pos[0], a.z - c.pos[2]) * PX;
    kids.push(grab(c.pos, `${c.no}번 카메라 ${c.name}`, tag('g', { transform: `rotate(${turn})` }, ...(mine ? [tag('polygon', { points: `0,0 ${far},${-far * half} ${far},${far * half}`, fill: '#b3261a', 'fill-opacity': 0.16, 'pointer-events': 'none' })] : []), tag('polygon', { points: '18,-9 34,-17 34,17 18,9', fill: mine ? '#b3261a' : '#56616a' })), tag('circle', { r: 20, fill: mine ? '#b3261a' : '#56616a', stroke: '#fff', 'stroke-width': 2.5 }), Object.assign(tag('text', { y: 8, style: 'fill:#fff' }), { textContent: c.no }), () => { if (playing) toggle(); sel = c.key; own = true; }));
  }
  // 다시 그려도 화살표 키로 옮기던 것을 놓치지 않게 고른 것을 되살린다
  const chosen = $('plan').contains(document.activeElement) && document.activeElement.getAttribute('aria-label');
  if (!held) { $('plan').replaceChildren(...kids); if (chosen) kids.find((k) => k.getAttribute('aria-label') === chosen)?.focus({ preventScroll: true }); } else { const old = $('plan').querySelector('[data-held]'), fresh2 = kids.find((k) => k.held); old.setAttribute('transform', fresh2?.getAttribute('transform') || old.getAttribute('transform')); }
}
let held = null;
// 끌어서 옮기는 것. 화살표 키로도 옮긴다
function grab(pos, label, ...kids) {
  const pick = typeof kids.at(-1) === 'function' ? kids.pop() : () => {};
  const g = tag('g', { class: 'grab', tabindex: 0, role: 'button', 'aria-label': `${label}. 화살표 키로 옮깁니다`, transform: `translate(${pos[0] * PX} ${pos[2] * PX})` }, ...kids);
  g.held = held === pos;
  const put = (x, z) => { pos[0] = Math.max(-2.7, Math.min(2.7, x)); pos[2] = Math.max(-2.2, Math.min(3.55, z)); s.mood = tab === 'light' ? '' : s.mood; setLights(s.lights); g.setAttribute('transform', `translate(${pos[0] * PX} ${pos[2] * PX})`); dirty = true; };
  g.onpointerdown = (e) => {
    e.preventDefault(); keep(); pick(); held = pos; g.setAttribute('data-held', ''); g.setPointerCapture(e.pointerId); dirty = true;
    const m = $('plan').getScreenCTM().inverse();
    g.onpointermove = (v) => { const p = new DOMPoint(v.clientX, v.clientY).matrixTransform(m); put(p.x / PX, p.y / PX); };
    g.onpointerup = g.onpointercancel = () => { held = null; g.onpointermove = null; draw(); };
  };
  g.onkeydown = (e) => { const d = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key]; if (!d) return; e.preventDefault(); keep(); pick(); put(pos[0] + d[0], pos[2] + d[1]); draw(); };
  return g;
}
function note() {
  const i = s.cuts.indexOf(cutAt(t)), n = $('note');
  n.className = !own && flips(i) ? 'warn' : '';
  n.textContent = tab === 'light' ? '조명을 끌어 옮길 수 있습니다. 조명 기구는 화면에 나오지 않습니다.'
    : !own && flips(i) ? '카메라가 빨간 선을 건너왔습니다. 앞 화면과 지은, 민호의 왼쪽·오른쪽이 바뀝니다. 그대로 써도 됩니다.'
      : '번호가 카메라입니다. 끌어 옮길 수 있습니다. 빨간 점선은 마주 본 두 사람을 이은 선입니다.';
}

// ── 설정 ──
let sliding = false;
function slider(label, id, value, min, max, set, step = 1) {
  return [el('label', { htmlFor: id }, label), el('input', { id, type: 'range', min, max, step, value, oninput: (e) => { if (!sliding) { keep(); sliding = true; } set(+e.target.value); setLights(s.lights); shown = ''; dirty = true; }, onchange: () => { sliding = false; save(); } })];
}
function drawPanel() {
  for (const k of ['best', 'cam', 'light']) $(`tab-${k}`).setAttribute('aria-selected', tab === k);
  previews.length = 0;
  if (tab === 'best') {
    const shots = MORE.filter((m) => !camOf(m.key)).map((m) => { const pic = el('canvas'); previews.push([m, pic]); return el('button', { type: 'button', onclick: () => plant(m), disabled: s.cams.length >= MAX }, pic, m.name, el('span', {}, m.why)); });
    $('panel').replaceChildren(el('p', {}, s.cams.length >= MAX ? `카메라는 ${MAX}대까지 놓을 수 있습니다. 하나를 치우면 더 놓을 수 있습니다.` : '누르면 그 자리에 카메라가 하나 더 생깁니다.'), el('div', { cls: 'shots' }, ...shots));
  } else if (tab === 'cam') {
    const c = camOf(sel);
    $('panel').replaceChildren(el('h3', {}, `${c.no}번 ${c.name}`),
      el('div', { cls: 'set' }, el('label', { htmlFor: 'aim' }, '보는 곳'), el('select', { id: 'aim', onchange: (e) => change(() => { c.aim = e.target.value; own = true; }) }, ...Object.keys(AIM).map((k) => el('option', { value: k, selected: k === c.aim }, k))),
        ...slider('크게', 'fov', 72 - c.fov, 10, 60, (v) => { c.fov = 72 - v; }), ...slider('높이', 'high', c.pos[1], 0.3, 2.6, (v) => { c.pos[1] = v; }, 0.02),
        ...slider('왼쪽·오른쪽', 'px', c.x, -40, 40, (v) => { c.x = v; }), ...slider('아래·위', 'py', c.y, -40, 40, (v) => { c.y = v; }),
        el('label', { htmlFor: 'move' }, '움직임'), el('select', { id: 'move', onchange: (e) => change(() => { c.move = +e.target.value; own = false; }) }, ...[[0, '가만히'], [1, '천천히 다가가기'], [-1, '천천히 물러나기']].map(([v, n]) => el('option', { value: v, selected: v === c.move }, n)))),
      el('div', { cls: 'btns' }, el('button', { type: 'button', onclick: () => change(() => { const d = [...CAMERAS, ...MORE].find((k) => k.key === c.key); Object.assign(c, { x: 0, y: 0, move: 0 }, copy(d)); }) }, '이 카메라만 처음 자리로'), el('button', { type: 'button', disabled: s.cams.length < 2, onclick: () => remove(c.key) }, '치우기')));
  } else {
    $('panel').replaceChildren(el('h3', {}, '분위기'), el('div', { cls: 'moods' }, ...MOODS.map((m) => el('button', { type: 'button', 'aria-pressed': s.mood === m.name, onclick: () => change(() => { s.lights = lightsOf(m); s.mood = m.name; }) }, m.name))),
      ...s.lights.map((l) => {
        const dot = el('i', { style: `background:${l.color}` }), paint = (v) => { l.color = v; s.mood = ''; };
        return el('div', { cls: 'lamp' }, el('h3', {}, dot, l.name), el('div', { cls: 'set' }, ...slider('밝기', `p-${l.id}`, l.power, 0, 100, (v) => { l.power = v; s.mood = ''; }), ...slider('높이', `h-${l.id}`, l.pos[1], 0.3, 2.65, (v) => { l.pos[1] = v; s.mood = ''; }, 0.05)),
          el('div', { cls: 'colors', role: 'group', 'aria-label': `${l.name} 색` }, ...COLORS.map(([n, v]) => el('button', { type: 'button', 'aria-pressed': l.color === v, onclick: () => change(() => paint(v)) }, el('i', { style: `background:${v}` }), n)), el('label', {}, '직접', el('input', { id: `c-${l.id}`, type: 'color', value: l.color, onchange: (e) => change(() => paint(e.target.value)) }))));
      }));
  }
}

// ── 큰 화면을 끌어 구도 잡기 ──
$('main').onpointerdown = (e) => {
  const key = own ? sel : cutAt(t).cam, c = camOf(key), a = AIM[c.aim];
  let x = e.clientX, y = e.clientY, began = false;
  $('main').setPointerCapture(e.pointerId);
  $('main').onpointermove = (v) => {
    if (!began) { if (Math.hypot(v.clientX - x, v.clientY - y) < 4) return; began = true; keep(); if (playing) toggle(); sel = key; own = true; tab = 'cam'; }
    const d = [c.pos[0] - a.x, c.pos[1] - a.y, c.pos[2] - a.z], r = Math.hypot(...d), turn = Math.atan2(d[0], d[2]) - (v.clientX - x) * 0.005, tilt = Math.max(-0.7, Math.min(1.35, Math.asin(d[1] / r) + (v.clientY - y) * 0.004));
    x = v.clientX; y = v.clientY;
    c.pos = [a.x + r * Math.cos(tilt) * Math.sin(turn), Math.max(0.15, Math.min(2.65, a.y + r * Math.sin(tilt))), a.z + r * Math.cos(tilt) * Math.cos(turn)].map((n, i) => (i === 1 ? n : Math.max(i ? -2.25 : -2.75, Math.min(i ? 3.65 : 2.75, n))));
    shown = ''; dirty = true;
  };
  $('main').onpointerup = $('main').onpointercancel = () => { $('main').onpointermove = null; if (began) draw(); };
};
$('go').onclick = toggle;
$('undo').onclick = () => { if (!past.length) return; s = past.pop(); if (!camOf(sel)) { sel = s.cams[0].key; own = false; } draw(); };
$('reset').onclick = () => change(() => { s = fresh(); sel = cutAt(t).cam; own = false; });
for (const k of ['best', 'cam', 'light']) $(`tab-${k}`).onclick = () => { tab = k; draw(); };
$('lane').onclick = (e) => { const r = $('lane').getBoundingClientRect(); seek((e.clientX - r.left) / r.width * LENGTH); };
addEventListener('keydown', (e) => { if (e.key === ' ' && e.target === document.body) { e.preventDefault(); toggle(); } });
addEventListener('resize', () => { dirty = true; });

function start(kept) {
  if (!kept?.cams) try { kept = JSON.parse(localStorage.getItem(KEY)); } catch { /* 저장된 것이 없으면 처음 상태로 연다 */ }
  if (kept?.cams?.length && kept.cuts?.length && kept.lights?.length === LIGHTS.length) s = kept;
  sel = s.cuts[0].cam; t = LINES[2].at + 2.6; sel = cutAt(t).cam;
  $('wait').hidden = true; draw(); requestAnimationFrame(frame);
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => s);
if (hot?.ready) hot.ready(start); else start(hot?.data);
