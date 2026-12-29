// 글을 소리로 바꾸는 부분. 한국어를 하는 Supertonic 3 모델(99M, OpenRAIL-M)을 브라우저 안에서 돌린다. 서버로 보내는 것은 없다.
// 화면이 멈추지 않게 voice-worker.js 안에서 돌린다. 일꾼을 못 쓰는 곳에서는 voice.js가 이 파일을 바로 부른다
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/', RATE = 44100, STEP = 3072;
let ort = null, run = null, styles = null, index = null;

/** files: { 이름: ArrayBuffer }. 모델 네 개, 글자표, 목소리 견본 열 개가 들어 있다 */
export async function open(files) {
  ort = await import(`${ORT}ort.wasm.bundle.min.mjs`); ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1; ort.env.wasm.wasmBinary = files.wasm; ort.env.logLevel = 'error';
  run = {}; for (const [k, f] of [['length', 'duration_predictor.onnx'], ['read', 'text_encoder.onnx'], ['shape', 'vector_estimator.onnx'], ['sound', 'vocoder.onnx']]) { run[k] = await ort.InferenceSession.create(new Uint8Array(files[f]), { executionProviders: ['wasm'] }); files[f] = null; }
  index = new Int32Array(files['unicode_indexer.bin']); const all = new Float32Array(files['voice.bin'], 48); styles = { tone: all.subarray(0, 10 * 12800), beat: all.subarray(10 * 12800, 10 * 12928) };
}
/** 견본 목소리를 비율대로 섞어 새 사람을 만든다 */
function blend(all, size, mix) { const out = new Float32Array(size); for (const [n, w] of Object.entries(mix)) for (let i = 0; i < size; i++) out[i] += all[n * size + i] * w; return out; }
/** 씨앗이 같으면 늘 같은 소리가 나온다 */
function noise(n, seed) { let s = seed >>> 0 || 1; const r = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return Float32Array.from({ length: n }, () => Math.sqrt(-2 * Math.log(Math.max(1e-7, r()))) * Math.cos(2 * Math.PI * r())); }

/** voice: { mix, size, pace }. size가 1보다 크면 몸집이 작고 높은 목소리가 된다 */
export async function speak(text, { mix, size, pace }, { seed = 1, steps = 6 } = {}) {
  const T = (d, dims, type = 'float32') => new ort.Tensor(type, d, dims), clean = text.normalize('NFKD').replace(/…/g, '...').replace(/\s+/g, ' ').trim(), full = `<ko>${/[.!?;:,]$/.test(clean) ? clean : `${clean}.`}</ko>`;
  const ids = [...full].map((c) => index[c.codePointAt(0)] ?? -1).filter((x) => x >= 0), text_ids = T(BigInt64Array.from(ids, BigInt), [1, ids.length], 'int64'), text_mask = T(new Float32Array(ids.length).fill(1), [1, 1, ids.length]);
  const style_ttl = T(blend(styles.tone, 12800, mix), [1, 50, 256]), style_dp = T(blend(styles.beat, 128, mix), [1, 8, 16]);
  const secs = (await run.length.run({ text_ids, style_dp, text_mask })).duration.data[0] / ((1.02 * pace) / size), { text_emb } = await run.read.run({ text_ids, style_ttl, text_mask });
  const n = Math.ceil((secs * RATE) / STEP), latent_mask = T(new Float32Array(n).fill(1), [1, 1, n]), total_step = T(new Float32Array([steps]), [1]); let x = T(noise(144 * n, seed), [1, 144, n]);
  for (let i = 0; i < steps; i++) x = (await run.shape.run({ noisy_latent: x, text_emb, style_ttl, latent_mask, text_mask, current_step: T(new Float32Array([i]), [1]), total_step })).denoised_latent;
  const wav = (await run.sound.run({ latent: x })).wav_tts.data, len = Math.min(wav.length, Math.floor(secs * RATE)), out = new Float32Array(Math.floor((len - 1) / size)); for (let i = 0; i < out.length; i++) { const p = i * size, k = Math.floor(p); out[i] = wav[k] + (wav[k + 1] - wav[k]) * (p - k); }
  return { sound: out, rate: RATE };
}
