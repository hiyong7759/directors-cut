// 배우 목소리. 감독이 방금 쓴 대사도 그 자리에서 배우 목소리로 만든다.
//   await prepare((받은 바이트, 전체) => ...)      모델을 받아 둔다. 처음 한 번만 약 145MB를 받고 다음부터는 브라우저에 저장된 것을 쓴다
//   await voiceFor('boss', '나가.', { tone: 'swallow', signal, soon })   { audio: WAV ArrayBuffer, secs, words, loud } 또는 만들 수 없으면 null
//   await voiceParts('boss', '나가. 당장 나가라고.', { tone }, (part) => ...)   문장이 하나 될 때마다 차례대로 { audio, from, secs, words, loud, i, n }를 주고, 끝나면 voiceFor와 같은 값을 준다
// 대사는 문장마다 따로 만들어 두므로, 대사를 고치면 고친 문장만 새로 만든다. signal로 그만두고, soon은 먼저 만든다
// 소리는 틀지 않는다. 돌려준 값은 그대로 actor.say()에 넘길 수 있다
const NPM = 'https://cdn.jsdelivr.net/npm/', PACK = '@3sln/donki-lle-voice-multi', VER = '0.1.1', TOTAL = 145e6;
const c = (part, from, to) => Array.from({ length: to - from + 1 }, (_, i) => `${NPM}${PACK}${part}@${VER}/c/00${from + i}.js`);
const FILES = { 'duration_predictor.onnx': c('', 0, 0), 'text_encoder.onnx': c('', 1, 4), 'vector_estimator.onnx': [...c('', 5, 7), ...c('-2', 0, 5)], 'vocoder.onnx': [...c('-2', 6, 7), ...c('-3', 0, 0)], 'unicode_indexer.bin': c('-3', 2, 2), 'voice.bin': c('-3', 3, 3) };
const WASM = [new URL('./voice.wasm', import.meta.url).href, `${NPM}onnxruntime-web@1.22.0/dist/ort-wasm-simd-threaded.wasm`]; // 바깥 주소에서 파일을 못 받는 곳(아티팩트)에 올릴 때는 이 파일을 voice.wasm으로 함께 둔다

/** 배우마다 견본 목소리 열 개(0~4 여자, 5~9 남자)를 섞는 비율, 몸집, 말 빠르기, 평소 말하는 높이(hz, 두 대사를 재서 정함). size가 크면 작은 몸의 높은 목소리, 작으면 큰 몸의 낮은 목소리다 */
export const VOICES = {
  man: { mix: { 8: 0.65, 5: 0.35 }, size: 1.06, pace: 1.02, hz: 134 }, woman: { mix: { 1: 0.75, 0: 0.25 }, size: 1.12, pace: 1.0, hz: 237 },
  clerk: { mix: { 3: 1 }, size: 1.03, pace: 1.04, hz: 201 }, barista: { mix: { 1: 1 }, size: 1.07, pace: 1.06, hz: 232 },
  nurse: { mix: { 2: 0.5, 1: 0.5 }, size: 0.99, pace: 1.0, hz: 191 }, schoolgirl: { mix: { 0: 1.2, 2: -0.2 }, size: 1.14, pace: 1.08, hz: 222 },
  detective: { mix: { 4: 1.1, 3: -0.1 }, size: 0.95, pace: 1.05, hz: 160 }, mother: { mix: { 2: 1.15, 0: -0.15 }, size: 0.97, pace: 0.95, hz: 172 },
  auntie: { mix: { 0: 0.6, 3: 0.6, 1: -0.2 }, size: 0.93, pace: 1.1, hz: 175 }, grandma: { mix: { 0: 0.75, 2: 0.35, 4: -0.1 }, size: 0.95, pace: 0.8, hz: 181 },
  passerby: { mix: { 3: 0.65, 0: 0.35 }, size: 1.09, pace: 1.04, hz: 206 }, child: { mix: { 1: 0.8, 3: 0.2 }, size: 1.24, pace: 1.06, hz: 280 },
  office: { mix: { 5: 1 }, size: 1.0, pace: 1.03, hz: 134 }, boss: { mix: { 6: 1 }, size: 0.95, pace: 0.92, hz: 86 },
  grandpa: { mix: { 9: 0.6, 5: 0.6, 7: -0.2 }, size: 0.95, pace: 0.8, hz: 103 }, police: { mix: { 7: 1 }, size: 1.03, pace: 1.05, hz: 110 },
  schoolboy: { mix: { 5: 0.7, 7: 0.5, 9: -0.2 }, size: 1.2, pace: 1.08, hz: 136 }, doctor: { mix: { 9: 1 }, size: 1.02, pace: 0.98, hz: 88 },
  courier: { mix: { 8: 1.3, 7: -0.3 }, size: 0.95, pace: 1.1, hz: 118 }, heavy: { mix: { 6: 0.4, 9: 0.6 }, size: 0.88, pace: 0.95, hz: 84 },
  guest: { mix: { 7: 0.35, 8: 0.25, 5: 0.4 }, size: 1.2, pace: 1.06, hz: 172 },
};
/** 말투를 모델에게 시키는 값. 빠르기, 세기, 숨, 문장 끝이다. 높낮이와 떨림은 prosody.js의 MELODY가 맡는다. size는 목이 조이거나 풀리는 만큼만 아주 조금 */
export const TONES = {
  plain: {}, low: { pace: 0.86, gain: 0.7, lead: '… ' }, bright: { pace: 1.05, gain: 1.1, size: 1.02, end: '!' }, truly: { pace: 0.94, gain: 0.82 }, happy: { pace: 1.1, gain: 1.08, size: 1.04, end: '!' }, mask: { pace: 0.96, gain: 0.85, size: 1.02 },
  hold: { pace: 0.82, gain: 0.55, lead: '<breath> ' }, cry: { pace: 0.8, gain: 0.75, size: 1.03, lead: '<breath> ' }, angry: { pace: 1.12, gain: 1.3, size: 1.03, end: '!!' }, swallow: { pace: 0.84, gain: 0.7, size: 0.98 },
  alive: { pace: 1.08, gain: 1.05, size: 1.04 }, lie: { pace: 1.08, gain: 0.95, size: 1.03 }, doubt: { pace: 0.88, gain: 0.8 }, flutter: { pace: 0.92, gain: 0.65, size: 1.02 },
};

/* ---- 모델 받기와 저장 ---- */
const shelf = () => new Promise((ok, no) => { const r = indexedDB.open('directors-cut-voice', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const kept = async (mode, run) => { try { const db = await shelf(); return await new Promise((ok, no) => { const t = db.transaction('files', mode), r = run(t.objectStore('files')); t.oncomplete = () => { db.close(); ok(r.result); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; }); } catch { return undefined; } }; // 저장을 막아 둔 브라우저에서는 매번 새로 받는다
const bytes = (b64) => { const s = atob(b64), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
/** 모델은 글자로 바꿔 자바스크립트 파일에 담겨 있다. 바로 받을 수 없는 화면에서는 스크립트로 불러온다 */
let direct = true; // 바로 받기가 한 번 막히면 그다음부터는 시도하지 않는다
async function piece(url) {
  if (direct) { try { const r = await fetch(url); if (r.ok) { const s = await r.text(); return bytes(s.slice(s.indexOf('"') + 1, s.lastIndexOf('"'))); } } catch { direct = false; } }
  try { return bytes((await import(url)).default); } catch { return bytes((await import(url.replace(NPM, 'https://unpkg.com/'))).default); }
}
async function collect(onBytes) {
  const out = {}; let got = 0; const more = (n) => { got += n; onBytes?.(Math.min(got, TOTAL), TOTAL); };
  for (const [name, parts] of Object.entries(FILES)) {
    const key = `${VER}/${name}`, had = await kept('readonly', (s) => s.get(key)); if (had) { out[name] = had; more(had.byteLength); continue; }
    const list = []; for (const u of parts) { const b = await piece(u); list.push(b); more(b.length); } const all = new Uint8Array(list.reduce((a, b) => a + b.length, 0)); let at = 0; for (const b of list) { all.set(b, at); at += b.length; } out[name] = all.buffer; await kept('readwrite', (s) => s.put(all.buffer, key));
  }
  for (const u of WASM) { try { const r = await fetch(u); if (r.ok && !/html/.test(r.headers.get('content-type') || '')) { out.wasm = await r.arrayBuffer(); break; } } catch { /* 다음 주소 */ } } if (!out.wasm) throw new Error('목소리 실행 파일을 받지 못했습니다'); return out;
}

/* ---- 일꾼. 여유 있는 컴퓨터에서는 둘이 서로 다른 문장을 동시에 만든다 ---- */
let ready = null; const lanes = [], jobs = [], heard = new Set();
function worker(file = './voice-worker.js') {
  return new Promise((ok, no) => {
    const w = new Worker(new URL(file, import.meta.url), { type: 'module' }), wait = new Map(); let n = 0; const late = setTimeout(() => { w.terminate(); no(new Error('일꾼이 대답하지 않습니다')); }, 15000);
    w.onerror = (e) => { clearTimeout(late); const err = new Error(e.message || '일꾼을 부르지 못했습니다'); no(err); for (const p of wait.values()) p.no(err); wait.clear(); };
    w.onmessage = ({ data: { id, out, error } }) => { if (!id) { clearTimeout(late); return ok((kind, args) => new Promise((yes, not) => { wait.set(++n, { ok: yes, no: not }); w.postMessage({ id: n, kind, args }); })); } const p = wait.get(id); wait.delete(id); if (error) p.no(new Error(error)); else p.ok(out); };
  });
}
/** 기다리는 일 가운데 급한 것부터 노는 일꾼에게 준다 */
function pump() {
  for (const lane of lanes) { if (lane.busy || !jobs.length) continue; const at = Math.max(0, jobs.findIndex((j) => j.soon)), job = jobs.splice(at, 1)[0]; lane.busy = true; job.started = true; lane.go('speak', job.args).then(job.ok, job.no).finally(() => { lane.busy = false; pump(); }); }
}
/** 목소리를 낼 준비를 한다. 여러 번 불러도 한 번만 받는다. onBytes(받은 바이트, 전체) */
export function prepare(onBytes) {
  if (onBytes) heard.add(onBytes);
  return (ready ||= (async () => {
    const files = await collect((a, b) => heard.forEach((f) => f(a, b)));
    try {
      const go = await worker(); await go('open', [files]); lanes.push({ go }); const roomy = (navigator.hardwareConcurrency || 2) >= 6 && (navigator.deviceMemory || 8) >= 8 && !/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
      if (roomy) worker().then(async (two) => { await two('open', [files]); lanes.push({ go: two }); pump(); }).catch((e) => console.warn('목소리 일꾼을 하나만 씁니다:', e.message));
    } catch (e) { console.warn('목소리를 화면 안에서 만듭니다:', e.message); const eng = await import('./voice-engine.js'); await eng.open(files); lanes.push({ go: (_, args) => eng.speak(...args) }); }
  })().catch((e) => { ready = null; throw e; }).finally(() => heard.clear()));
}
/** 모델이 이미 이 브라우저에 있는지. 없으면 prepare가 약 145MB를 받는다 */
export const saved = async () => !!(await kept('readonly', (s) => s.getKey(`${VER}/voice.bin`)));

/* ---- 숫자 읽기: 모델은 숫자를 자주 틀리게 읽어서 한글로 바꿔 준다 ---- */
const DIGIT = [...'영일이삼사오육칠팔구'], ONES = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉'], TENS = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'];
function sino(n) { if (!n) return '영'; let out = ''; [[1e8, '억'], [1e4, '만'], [1, '']].forEach(([u, name]) => { const q = Math.floor(n / u) % 1e4; if (!q) return; let s = ''; [[1000, '천'], [100, '백'], [10, '십'], [1, '']].forEach(([v, m]) => { const d = Math.floor(q / v) % 10; if (d) s += (d === 1 && v > 1 ? '' : DIGIT[d]) + m; }); out += (s === '일' && u === 1e4 ? '' : s) + name; }); return out; }
const native = (n) => (n === 20 ? '스무' : TENS[Math.floor(n / 10)] + ONES[n % 10]);
export const readable = (s) => s.replace(/(\d),(?=\d{3})/g, '$1').replace(/\b0\d+(?:-\d+)*/g, (m) => [...m].map((d) => (d === '-' ? ' ' : d === '0' ? '공' : DIGIT[d])).join(''))
  .replace(/(\d+)(\s*)(시간|시(?!즌|리)|살|명|개(?!월|년)|번째|잔|병|마리|그릇|사람|달(?!러)|장|권|대)/g, (m, d, gap, u) => (+d > 0 && +d < 100 ? native(+d) + gap + u : sino(+d) + gap + u)).replace(/(\d+)\.(\d+)/g, (_, a, b) => `${sino(+a)} 점 ${[...b].map((d) => DIGIT[d]).join('')}`).replace(/\d+/g, (d) => (d.length > 12 ? [...d].map((x) => DIGIT[x]).join('') : sino(+d))).replace(/%/g, ' 퍼센트');

/* ---- 소리 다듬기와 입 모양 시간표 ---- */
const size = (w) => Math.max(1, readable(w).replace(/[^가-힣a-z]/gi, '').length);
const level = (x, hop) => Array.from({ length: Math.ceil(x.length / hop) }, (_, i) => { let s = 0, n = 0; for (let k = i * hop; k < Math.min(x.length, (i + 1) * hop); k++) { s += x[k] * x[k]; n++; } return Math.sqrt(s / n); });
/** 소리가 끊긴 곳으로 나눈 덩어리에 낱말을 차례로 담는다. 글자 수와 길이가 가장 잘 맞고 쉼표나 마침표에서 끊기는 것을 고른다 (voices.py의 spans와 같다) */
function spans(x, rate, line) {
  const e = level(x, Math.floor(rate / 100)), top = Math.max(...e), loud = e.map((_, i) => ((e[i - 1] || 0) + e[i] + (e[i + 1] || 0)) / 3 > 0.07 * top), runs = []; let start = null; [...loud, false].forEach((on, i) => { if (on && start === null) start = i; if (!on && start !== null) { const p = runs[runs.length - 1]; if (p && start - p[1] < 6) p[1] = i; else runs.push([start, i]); start = null; } });
  const list = runs.filter(([a, b]) => b - a > 4), words = line.split(/\s+/).filter((w) => /[가-힣a-z0-9]/i.test(w)); if (!list.length || !words.length) return []; const n = words.map(size), one = list.reduce((a, [p, q]) => a + q - p, 0) / n.reduce((a, b) => a + b, 0);
  let best = new Map([[0, { cost: 0, cut: [] }]]);
  for (const [a, b] of list) { const next = new Map(); for (const [i, { cost, cut }] of best) for (let j = i, sum = 0; j <= words.length; sum += n[j++] || 0) { const v = cost + Math.abs(b - a - sum * one) / one + (j > i && j < words.length && !/[.,?!…]$/.test(words[j - 1]) ? 1.5 : 0); if (!next.has(j) || v < next.get(j).cost) next.set(j, { cost: v, cut: [...cut, j] }); } best = next; }
  const out = []; let i = 0; best.get(words.length).cut.forEach((j, r) => { const [a, b] = list[r]; if (j > i) { let t = a / 100; const each = (b - a) / 100 / n.slice(i, j).reduce((p, q) => p + q, 0); for (; i < j; i++) { const to = t + n[i] * each; out.push({ text: words[i], from: +t.toFixed(3), to: +to.toFixed(3) }); t = to; } } else if (out.length && a / 100 - out[out.length - 1].to < 0.25) out[out.length - 1].to = b / 100; }); return out;
}
function wav(x, rate) { const b = new ArrayBuffer(44 + x.length * 2), v = new DataView(b), s = (at, t) => [...t].forEach((ch, i) => v.setUint8(at + i, ch.charCodeAt(0))); s(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, x.length * 2, true); new Int16Array(b, 44).set(x); return b; }
/** 꼭대기만 둥글게 눌러 담는다. 전체를 줄이면 외침이 다른 대사와 같은 크기가 된다 */
const squash = (v) => { const a = Math.abs(v); return a < 0.55 ? v : Math.sign(v) * (0.55 + 0.37 * Math.tanh((a - 0.55) / 0.37)); };
/** 앞뒤 빈 곳을 자르고 크기를 고르게 맞춘다 */
function trim(x, rate, gain) {
  const hop = Math.floor(rate / 100), e = level(x, hop), top = Math.max(...e), a = Math.max(0, e.findIndex((v) => v > 0.04 * top) - 6) * hop, b = Math.min(x.length, (e.findLastIndex((v) => v > 0.04 * top) + 13) * hop), y = x.slice(a, b), k = Math.floor(rate * 0.02); for (let i = 0; i < k; i++) { y[i] *= i / k; y[y.length - 1 - i] *= i / k; }
  let peak = 0, s = 0, n = 0; for (const v of y) peak = Math.max(peak, Math.abs(v)); for (const v of y) if (Math.abs(v) > 0.02 * peak) { s += v * v; n++; } const g = (0.078 * gain) / Math.sqrt(s / n); return y.map((v) => squash(v * g));
}

const made = new Map(), stop = () => new DOMException('그만둠', 'AbortError');
/** 문장마다 나눈다. 너무 짧은 문장은 앞 문장에 붙이고, 긴 문장은 쉼표에서 한 번 더 나눈다. gap은 뒤에 쉬는 시간(초) */
export function split(line) {
  const count = (t) => size(t), out = []; for (const s of line.match(/[^.!?…~]+[.!?…~"'”’]*\s*|[.!?…~]+\s*/g) || [line]) { const long = count(s) > 18 && s.includes(',') ? s.match(/[^,]+,?\s*/g) : [s]; let hold = ''; for (const t of long) { hold += t; if (count(hold) >= 7) { out.push(hold); hold = ''; } } if (hold) { if (long.length > 1 && out.length) out[out.length - 1] += hold; else out.push(hold); } }
  const list = []; for (const t of out) { const last = list[list.length - 1]; if (last !== undefined && (!/[가-힣a-z0-9]/i.test(t) || count(last) < 4 || (count(t) < 3 && count(last) < 12))) list[list.length - 1] = last + t; else list.push(t); }
  return list.map((t) => t.trim()).filter((t) => /[가-힣a-z0-9]/i.test(t)).map((text) => ({ text, gap: /(…|\.\.\.)["'”’]?$/.test(text) ? 0.42 : /,$/.test(text) ? 0.12 : 0.26 }));
}
/** 한 번 만든 문장은 브라우저에 남겨 두고 다시 만들지 않는다. 배우나 말투의 값을 고치면 TAKE를 올린다 */
const TAKE = 5;
function block(who, text, tone, loudness, first, seed, { signal, soon }) {
  const key = [who, tone, loudness, first && (TONES[tone]?.lead || '') ? 1 : 0, seed, text].join('|'); let e = made.get(key);
  if (!e) { e = { need: 0 }; made.set(key, e); e.done = (async () => { const at = `take${TAKE}/${key}`, had = await kept('readonly', (s) => s.get(at)); if (had) return had; await prepare(); if (e.dead) throw stop(); const out = await make(who, text, tone, loudness, first, seed, e); kept('readwrite', (s) => s.put(out, at)); return out; })(); e.done.catch(() => { if (made.get(key) === e) made.delete(key); }); }
  if (soon) { e.soon = true; if (e.job) e.job.soon = true; } e.need++; if (!signal) return e.done;
  return new Promise((ok, no) => { const quit = () => { no(stop()); if (--e.need < 1 && !e.job?.started) { e.dead = true; made.delete(key); const i = jobs.indexOf(e.job); if (i >= 0) { jobs.splice(i, 1); e.job.no(stop()); } } }; if (signal.aborted) return quit(); signal.addEventListener('abort', quit, { once: true }); e.done.then(ok, no).finally(() => signal.removeEventListener('abort', quit)); });
}
/** 힘주는 낱말. 뜻이 센 낱말이 있으면 그것, 없으면 가장 크게 말한 낱말 */
const WEIGHT = /^(다|전부|모두|절대|당장|진짜|정말|제발|왜|뭐|뭘|누가|누구|언제|어디|어떻게|얼마나|너무|아주|훨씬|한번도|단|또|바로|오직|그만|결코|도대체|대체|더는|이제|못|안|아무도|아무것도|아무렇지도)(?=[,.?!…]|$)/;
function stressed(words, e) { if (words.length < 2) return -1; const hit = words.findIndex((w) => WEIGHT.test(w.text)); if (hit >= 0) return hit; let best = 0, top = -1; words.forEach((w, i) => { let s = 0, n = 0; for (let k = Math.floor(w.from * 30); k < w.to * 30 && k < e.length; k++) { s += e[k]; n++; } const v = (s / (n || 1)) * (i === words.length - 1 ? 0.85 : 1); if (v > top) { top = v; best = i; } }); return best; }
let singer = null; const tune = (...args) => (singer ||= worker('./prosody-worker.js').catch(async () => { const { sing } = await import('./prosody.js'); return async (_, a) => sing(...a); })).then((go) => go('sing', args));
async function make(who, text, tone, loudness, first, seed, e) {
  const v = VOICES[who], m = TONES[tone] || TONES.plain, words = ((first && m.lead) || '') + readable(text).replace(/[.!]+$/, (x) => (m.end && x.length < 3 ? m.end : x)), hash = [...`${who}${text}`].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) + seed, high = v.size * (m.size || 1); // 모델에게 너무 느리게 시키면 낱말을 되풀이해서 바닥을 둔다
  const { sound, rate } = await new Promise((ok, no) => { e.job = { args: [words, { mix: v.mix, size: high, pace: Math.max(0.74 * high, v.pace * (m.pace || 1)) }, { seed: hash }], soon: e.soon, ok, no }; jobs.push(e.job); pump(); }), x = trim(sound, rate, (m.gain || 1) * loudness);
  const said = spans(x, rate, text), push = stressed(said, level(x, rate / 30)), sung = await tune(x, rate, { tone, base: v.hz, words: said, stress: push, ask: /\?/.test(text), last: !/,$/.test(text), seed: (hash % 1000) + 1 }); for (let i = 0; i < sung.x.length; i++) sung.x[i] = squash(sung.x[i]);
  return { x: Int16Array.from(sung.x, (a) => a * 32767), rate, words: sung.words.map((w, i) => (i === push ? { ...w, push: 1 } : w)), level: level(sung.x, rate / 30) };
}
/** 배우가 대사를 말한다. before는 대사 앞 지문이다. 같은 배우, 대사, 말투면 늘 같은 소리가 나온다. 그만두면 AbortError를 낸다 */
export const voiceFor = (who, line, opt) => voiceParts(who, line, opt);
/** 맥에서 미리 녹음해 둔 대사(films.py). 배우와 대사가 똑같을 때만 쓴다. 대사를 고치면 이 화면 안에서 만든 목소리로 바뀐다 */
let films; const shelfOf = () => (films ||= fetch(new URL('./voices/films.json', import.meta.url)).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
/** 이 대사가 미리 녹음되어 있는지. 모두 그렇다면 모델을 받지 않고도 목소리를 틀 수 있다 */
export const recorded = async (who, line) => !!(await shelfOf())[`${who}|${line.trim()}`];
async function fromFilm(who, line) {
  const f = (await shelfOf())[`${who}|${line.trim()}`]; if (!f) return null; try { const r = await fetch(new URL(`./voices/films/${f.file}`, import.meta.url)); if (!r.ok) return null; const said = line.replace(/\([^)]*\)/g, ' ').trim(); return { audio: await r.arrayBuffer(), secs: f.secs, heard: 0, loud: f.loud, words: f.words || spread(said, f) }; } catch { return null; }
}
/** 녹음의 크기 변화로 말한 때를 찾아 낱말을 글자 수대로 나눈다 */
function spread(line, { loud }) {
  const words = line.split(/\s+/).filter((w) => /[가-힣a-z0-9]/i.test(w)), on = loud.map((v) => v > 0.1), all = words.reduce((a, w) => a + size(w), 0), talk = on.filter(Boolean).length, out = []; let k = 0, spent = 0, sum = 0;
  for (const w of words) { while (k < on.length && !on[k]) k++; const from = k; sum += size(w); while (k < on.length && (spent < (talk * sum) / all || !on[k - 1])) { if (on[k]) spent++; k++; if (spent >= (talk * sum) / all) break; } out.push({ text: w, from: +(from / 30).toFixed(3), to: +(Math.max(k, from + 1) / 30).toFixed(3) }); } return out;
}
export async function voiceParts(who, line, { tone = 'plain', before = '', seed = 0, signal, soon } = {}, onPart) {
  if (signal?.aborted) throw stop(); if (!seed && (await shelfOf())[`${who}|${line.trim()}`]?.skip) return null; /* 녹음이 같은 사람으로 들리지 않은 대사. 다른 목소리로 때우지 않고 자막만 낸다 */ const film = seed ? null : await fromFilm(who, line); if (film) { onPart?.({ ...film, from: 0, i: 0, n: 1 }); return film; } const said = line.replace(/\([^)]*\)/g, ' ').trim(); if (!VOICES[who] || !/[가-힣a-z0-9]/i.test(said)) return null; const loudness = /속삭|작게|조용히|나직/.test(before) ? 0.55 : /소리(친|치|쳐|를 지)|크게|고함|외치|외친|버럭|악을/.test(before) ? 1.75 : 1;
  try {
    const list = split(said), wait = list.map((p, i) => block(who, p.text, tone, loudness, i === 0, seed, { signal, soon })); wait.forEach((w) => w.catch(() => {})); const done = []; let from = 0; const quick = { angry: 0.45, happy: 0.6, lie: 0.7, alive: 0.6, hold: 1.3, low: 1.3, cry: 1.3 }[tone] || 1;
    for (let i = 0; i < list.length; i++) { const b = await wait[i], secs = b.x.length / b.rate, top = Math.max(...b.level), part = { audio: wav(b.x, b.rate), from: +from.toFixed(3), secs: +secs.toFixed(3), words: b.words, loud: b.level.map((e) => +(e / top).toFixed(2)), i, n: list.length }; done.push({ ...part, b }); onPart?.(part); from += secs + list[i].gap * quick; }
    if (done.length === 1) return { audio: done[0].audio, secs: +done[0].secs.toFixed(2), heard: 0, words: done[0].words, loud: done[0].loud };
    const rate = done[0].b.rate, end = done[done.length - 1], all = new Int16Array(Math.ceil((end.from + end.secs) * rate) + 1); for (const p of done) all.set(p.b.x.subarray(0, all.length - Math.round(p.from * rate)), Math.round(p.from * rate));
    const top = Math.max(...done.flatMap((p) => p.b.level)), loud = new Array(Math.ceil((end.from + end.secs) * 30)).fill(0); for (const p of done) p.b.level.forEach((v, k) => { const at = Math.round(p.from * 30) + k; if (at < loud.length) loud[at] = +(v / top).toFixed(2); });
    return { audio: wav(all, rate), secs: +(end.from + end.secs).toFixed(2), heard: 0, words: done.flatMap((p) => p.words.map((w) => ({ ...w, from: +(w.from + p.from).toFixed(3), to: +(w.to + p.from).toFixed(3) }))), loud };
  } catch (e) { if (e.name === 'AbortError') throw e; console.error('목소리를 만들지 못했습니다:', e); return null; }
}
