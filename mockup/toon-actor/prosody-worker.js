// 억양을 고치는 일꾼. 재생 중인 화면이 끊기지 않게 따로 한다
import { sing } from './prosody.js';
self.onmessage = ({ data: { id, args } }) => { try { const r = sing(...args), x = r.x.slice(); self.postMessage({ id, out: { x, words: r.words } }, [x.buffer]); } catch (e) { self.postMessage({ id, error: String(e?.message || e) }); } };
self.postMessage({ id: 0 });
