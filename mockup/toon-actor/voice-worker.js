// voice-engine.js를 화면과 따로 돌리는 일꾼
import { open, speak } from './voice-engine.js';

let line = Promise.resolve();
onmessage = ({ data: { id, kind, args } }) => { line = line.then(async () => { try { const out = await (kind === 'open' ? open : speak)(...args); postMessage({ id, out }, out?.sound ? [out.sound.buffer] : []); } catch (e) { postMessage({ id, error: String(e?.message || e) }); } }); };
postMessage({ id: 0 });
