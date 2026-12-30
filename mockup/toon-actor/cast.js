// 배우 명단. 샘플 배우 둘에 얼굴형, 머리, 옷, 체형, 나이를 다르게 입혀 만든다. 주연 둘은 원래 모습 그대로다.
// 쓰는 법: const actor = await load('barista'); scene.add(actor.root); actor.pose('stand'); 매 순간 actor.step(dt)
// face는 네 가지 얼굴형(f 단정한 여자, m 날렵한 남자, t 동그란 얼굴, b 눈이 큰 얼굴)을 섞는 비율이다. 1을 넘기거나 빼면 특징이 더 도드라진다
import { Actor, LOOKS } from './actor.js';
import { dress, trinkets } from './wardrobe.js';

const suit = (color, more = {}) => ({ jacket: { color, trim: 'suit', inner: '#f2f0ea', ...more }, lapel: { color }, collar: { color: more.inner || '#f2f0ea' } }), shirt = (color, more = {}) => ({ shirt: { color, trim: ['shirt', 'pocket'], ...more }, collar: { color } });
export const CAST = [
  { id: 'man', name: '주연 남자', sex: 'm', age: 25, roles: ['주연'], look: { base: 'm' } },
  { id: 'woman', name: '주연 여자', sex: 'f', age: 23, roles: ['주연'], look: { base: 'f' } },
  { id: 'clerk', name: '한유나', sex: 'f', age: 28, roles: ['회사원', '비서', '은행원'], look: { base: 'f', face: { f: 0.35, t: 0.65 }, eye: '#6b4a34', hair: { kind: 'bun', bangs: 'bangs', color: '#4a3024' }, wear: { ...shirt('#dfe8f2', { tuck: 1 }), skirt: { color: '#3a4158' }, loafers: { color: '#3a2520' } } } },
  { id: 'barista', name: '오하린', sex: 'f', age: 22, roles: ['카페 직원', '점원', '아르바이트생'], look: { base: 'f', tall: 1.02, face: { b: 0.7, f: 0.3 }, eye: '#4a5a48', hair: { kind: 'pony', bangs: 'bangs', color: '#7a4a2e' }, wear: { shirt: { color: '#f3efe6', trim: 'shirt', tuck: 1 }, collar: { color: '#f3efe6' }, cargo: { color: '#5a6b8a' }, apron: { color: '#46584a' }, strap: { color: '#3a493d' }, sneakers: { color: '#e8e4dc' } } } },
  { id: 'nurse', name: '정은채', sex: 'f', age: 31, roles: ['간호사', '의료진'], look: { base: 'f', tall: 1.03, face: { f: 0.9, m: 0.35, b: -0.25 }, eye: '#4a3a34', hair: { kind: 'bun', bangs: 'fringe', color: '#241c1e' }, wear: { shirt: { color: '#8fb8b4', trim: 'scrub', short: 1 }, slacks: { color: '#8fb8b4' }, sneakers: { color: '#f4f4f2' } } } },
  { id: 'schoolgirl', name: '최서아', sex: 'f', age: 17, roles: ['학생', '딸', '친구'], look: { base: 'f', tall: 0.97, face: { t: 1.15, f: -0.15 }, eye: '#5a3a28', hair: { kind: 'straight', color: '#2c2020' }, wear: { ...suit('#4a4f6a', { tie: '#8c3440' }), mini: { color: '#6a6f86', weave: 'check', accent: '#39405a', pleat: 1 }, loafers: { color: '#2a1c18' } } } },
  { id: 'detective', name: '강지수', sex: 'f', age: 36, roles: ['형사', '기자', '변호사'], look: { base: 'f', tall: 1.07, face: { m: 0.75, f: 0.45, t: -0.2 }, years: 0.18, eye: '#3f3a3a', hair: { kind: 'crop', color: '#33241f' }, wear: { ...suit('#b99c74', { inner: '#2f3036', buttons: 1 }), tail: { color: '#b99c74' }, slacks: { color: '#2f3036' }, loafers: { color: '#1f1816' } } } },
  { id: 'mother', name: '윤정아', sex: 'f', age: 47, roles: ['어머니', '사장', '교수'], look: { base: 'f', tall: 1.03, face: { f: 0.75, m: 0.65, t: -0.4 }, touch: { eye: 0.84, chin: 0.0095 }, years: 0.6, eye: '#4a3428', hair: { kind: 'bun', color: '#4b3a35' }, build: { belly: 0.07, wide: 1.08 }, wear: { knit: { color: '#a8606a', trim: 'cardigan', button: '#e8d9b0' }, slacks: { color: '#4a4650' }, loafers: { color: '#2e2024' } } } },
  { id: 'auntie', name: '박말순', sex: 'f', age: 58, roles: ['시장 상인', '이웃', '식당 주인'], look: { base: 'f', tall: 1.0, face: { t: 1.2, f: 0.2, b: -0.4 }, years: 0.75, eye: '#3a2a22', hair: { kind: 'perm', color: '#3a2824' }, build: { belly: 0.16, wide: 1.12 }, wear: { shirt: { color: '#7a4f86', weave: 'flower', accent: '#e0889a' }, collar: { color: '#7a4f86' }, slacks: { color: '#4a4452' }, waist: { color: '#c65a4a' }, sneakers: { color: '#b9b2c4' } } } },
  { id: 'grandma', name: '이순임', sex: 'f', age: 76, roles: ['할머니', '동네 어른'], look: { base: 'f', tall: 0.95, face: { f: 0.9, t: 0.7, b: -0.6 }, years: 1, eye: '#4a3c34', hair: { kind: 'bun', color: '#b9b4b0' }, build: { belly: 0.08, wide: 1.05 }, wear: { knit: { color: '#7e8a6a', trim: 'cardigan', inner: '#e6dccb', weave: 'knit' }, long: { color: '#5a4e4a' }, loafers: { color: '#4a3a38' } } } },
  { id: 'office', name: '김도윤', sex: 'm', age: 32, roles: ['회사원', '신입 사원', '남편'], look: { base: 'm', face: { m: 0.55, f: 0.45 }, eye: '#4a3a30', hair: { kind: 'crop', color: '#2e2522' }, wear: { ...suit('#434b5e', { tie: '#4a6a8c' }), slacks: { color: '#434b5e', crease: 1 }, loafers: { color: '#2a1c18' } } } },
  { id: 'boss', name: '장태식', sex: 'm', age: 56, roles: ['회장', '부장', '아버지'], look: { base: 'm', tall: 0.98, face: { m: 1.5, t: -0.2, b: -0.3 }, years: 0.8, beard: 0.35, eye: '#3a302c', hair: { kind: 'part', cut: [0.12, 0.075, 0.03], color: '#57534f' }, build: { belly: 0.17, wide: 1.09 }, wear: { ...suit('#3b3436', { tie: '#8a6a2f' }), slacks: { color: '#3b3436', crease: 1 }, loafers: { color: '#1c1412' } } } },
  { id: 'grandpa', name: '조만복', sex: 'm', age: 74, roles: ['할아버지', '경비원', '동네 어른'], look: { base: 'm', tall: 0.94, face: { m: 1.0, t: 0.35, b: -0.35 }, years: 1, beard: 0.2, eye: '#4a403a', glasses: '#4a3a30', hair: { kind: 'part', cut: [0.12, 0.075, 0.03], color: '#c4c0bb' }, build: { belly: 0.08 }, wear: { knit: { color: '#7d5a48', trim: 'cardigan', weave: 'knit' }, slacks: { color: '#6b6354' }, loafers: { color: '#3a2a20' } } } },
  { id: 'police', name: '서민재', sex: 'm', age: 29, roles: ['경찰', '경비원'], look: { base: 'm', tall: 1.01, face: { m: 0.9, f: 0.35, b: -0.25 }, eye: '#3c3430', hair: { kind: 'crop', cut: [0.1, 0.06, 0.02], color: '#1e1a1a' }, cap: { kind: 'police', color: '#26304a' }, wear: { shirt: { color: '#8aa3c4', trim: 'uniform', tie: '#26304a', tuck: 1 }, collar: { color: '#8aa3c4' }, slacks: { color: '#26304a', belt: '#14161e' }, boots: { color: '#1e1c1e' } } } },
  { id: 'schoolboy', name: '이준호', sex: 'm', age: 17, roles: ['학생', '아들', '동생'], look: { base: 'm', tall: 0.96, face: { f: 0.6, t: 0.5, b: -0.1 }, eye: '#4a3226', hair: { kind: 'crop', cut: [0.09, 0.045, -0.005], color: '#3a2a22' }, wear: { ...suit('#4a4f6a', { tie: '#8c3440' }), slacks: { color: '#6a6f86' }, sneakers: { color: '#e8e4dc' } } } },
  { id: 'doctor', name: '백승현', sex: 'm', age: 41, roles: ['의사', '연구원', '교수'], look: { base: 'm', tall: 1.0, face: { m: 1.25, f: 0.1, t: -0.35 }, years: 0.3, eye: '#46505e', glasses: '#26262c', hair: { kind: 'part', cut: [0.12, 0.065, 0.015], color: '#241e1e' }, wear: { ...suit('#f1f2f0', { inner: '#9db4cc', tie: '#33415e', buttons: 3 }), tail: { color: '#f1f2f0' }, slacks: { color: '#4b4e58', crease: 1 }, loafers: { color: '#221a18' } } } },
  { id: 'courier', name: '황기태', sex: 'm', age: 34, roles: ['택배 기사', '배달원', '행인'], look: { base: 'm', face: { m: 0.7, t: 0.65, f: -0.35 }, years: 0.12, beard: 0.5, eye: '#3e2e26', hair: { kind: 'crop', cut: [0.1, 0.06, 0.02], color: '#2a211f' }, cap: { color: '#c0593a', brim: '#8c3f2a' }, wear: { jacket: { color: '#c0593a', trim: 'zip', cuff: '#3a3a42' }, turtle: { color: '#3a3a42' }, cargo: { color: '#4a4c54' }, sneakers: { color: '#8a8a8e' } } } },
  { id: 'heavy', name: '마동수', sex: 'm', age: 44, roles: ['형사', '악당', '건달'], look: { base: 'm', tall: 1.05, face: { m: 1.45, f: -0.25, t: 0.1, b: -0.3 }, years: 0.45, beard: 1, eye: '#2e2826', hair: { kind: 'crop', cut: [0.125, 0.075, 0.03], color: '#1c1818' }, build: { belly: 0.05, wide: 1.15 }, wear: { jacket: { color: '#2e2a2c', trim: 'suit', inner: '#5e2328', buttons: 1 }, lapel: { color: '#2e2a2c' }, stand: { color: '#5e2328' }, slacks: { color: '#38363c' }, boots: { color: '#1a1616' } } } },
  { id: 'passerby', name: '문소라', sex: 'f', age: 26, roles: ['행인', '손님', '친구'], look: { base: 'f', tall: 1.04, face: { f: 0.5, b: 0.8, t: -0.3 }, eye: '#6a5030', hair: { kind: 'straight', color: '#8a5a3a' }, wear: { knit: { color: '#d8b25a', trim: 'crew' }, skirt: { color: '#e8e0d2', weave: 'flower', accent: '#b0604a' }, sneakers: { color: '#eee' } } } },
  { id: 'guest', name: '노은우', sex: 'm', age: 24, roles: ['행인', '손님', '친구'], look: { base: 'm', tall: 0.99, face: { t: 0.5, m: 0.25, b: 0.25 }, eye: '#5a4a3a', glasses: '#8a6a45', hair: { kind: 'crop', color: '#6b4a36' }, wear: { knit: { color: '#7f9a86', trim: 'hood' }, cargo: { color: '#8a7a60' }, sneakers: { color: '#ddd' } } } },
  { id: 'child', name: '한봄', sex: 'f', age: 8, roles: ['아이', '딸', '동생'], look: { base: 'f', tall: 0.77, head: 1.17, face: { t: 1.35, b: 0.2, f: -0.55 }, eye: '#4a3022', hair: { kind: 'bob', color: '#3a2620' }, wear: { tee: { color: '#f2d060' }, shorts: { color: '#4a6a9a' }, sneakers: { color: '#e06a5a' } } } },
];
/** 갈아입는 옷. load(id, null, { outfit: '우주복' })로 배우에게 입힌다. words는 대본의 장소나 직업에서 옷을 고를 때 쓰는 낱말이다 */
export const OUTFITS = {
  우주복: { words: /우주(선|인|정거장|비행)|조종실.*우주|선장.*우주/, wear: { jacket: { color: '#e4e6e8', trim: ['space'], cuff: '#d9702f' }, turtle: { color: '#aab1ba' }, slacks: { color: '#e4e6e8', belt: '#6b727d' }, boots: { color: '#7d848f' } } },
  '편의점 조끼': { words: /편의점|마트|슈퍼/, wear: { jacket: { color: '#2f7d5b', trim: ['vest'], inner: '#eeece4', cuff: '#dedbd0' }, collar: { color: '#eeece4' }, slacks: { color: '#3b3e48' }, sneakers: { color: '#e8e4dc' } } },
  '형사 점퍼': { words: /형사|강력|수사/, wear: { jacket: { color: '#3b4238', trim: ['zip', 'card'], cuff: '#2a2e28' }, turtle: { color: '#23252a' }, slacks: { color: '#2f3036' }, sneakers: { color: '#4a4a50' } } },
  '작업 조끼': { words: /공사|건설|현장 ?소장|인부|작업반/, wear: { jacket: { color: '#e08a2c', trim: ['vest'], inner: '#5b6470', cuff: '#4a525d', bright: '#f4f0c8', tag: 0 }, turtle: { color: '#5b6470' }, cargo: { color: '#4a4c54' }, boots: { color: '#6a5038' } } },
  환자복: { words: /환자|입원/, wear: { shirt: { color: '#e6eef2', weave: 'stripe', accent: '#b9d0dc', trim: ['shirt'] }, collar: { color: '#e6eef2' }, slacks: { color: '#e6eef2', weave: 'stripe', accent: '#b9d0dc' }, sneakers: { color: '#f2f2f0' } } },
  요리사복: { words: /요리사|셰프|주방장/, wear: { shirt: { color: '#f6f5f0', trim: ['shirt'] }, collar: { color: '#f6f5f0' }, slacks: { color: '#33343a' }, waist: { color: '#f0eee6' }, loafers: { color: '#1f1c1c' } } },
};
/** 주연 둘이 대본마다 갈아입는 평소 옷. 같은 배우가 여러 배역을 맡아도 다른 사람으로 보이게 한다 */
const DAILY = {
  m: { '정장 차림': { ...suit('#39435c', { tie: '#7a3440' }), slacks: { color: '#39435c', crease: 1 }, loafers: { color: '#241a18' } }, '셔츠 차림': { ...shirt('#b9cbe0', { tuck: 1 }), slacks: { color: '#4b4a52' }, sneakers: { color: '#e9e6df' } }, '니트 차림': { knit: { color: '#cfc3ae', trim: 'crew', weave: 'knit' }, cargo: { color: '#4a5568' }, sneakers: { color: '#eceae4' } }, '재킷 차림': { ...suit('#7b6a55', { inner: '#e9e4da', buttons: 1 }), slacks: { color: '#33363f' }, loafers: { color: '#3a2a20' } } },
  f: { '정장 차림': { ...suit('#454a5e', { inner: '#f3efe8', buttons: 1 }), skirt: { color: '#454a5e' }, loafers: { color: '#241a1c' } }, '블라우스 차림': { ...shirt('#f0dcd6', { tuck: 1 }), skirt: { color: '#6a5a70' }, loafers: { color: '#4a2f2c' } }, '니트 차림': { knit: { color: '#8fa7bd', trim: 'crew', weave: 'knit' }, skirt: { color: '#ece6da' }, sneakers: { color: '#f2f0ea' } }, '재킷 차림': { ...suit('#a98f78', { inner: '#fbf7f0', buttons: 1 }), slacks: { color: '#3d3c45' }, loafers: { color: '#33231f' } } },
};
/** 주연이 이 대본에서 입을 평소 옷 이름. 주연이 아니면 null(원래 옷). text는 제목, 장소, 대본 글, name은 배역 이름 */
export function daily(id, name = '', text = '') {
  const sex = { man: 'm', woman: 'f' }[id]; if (!sex) return ['guest', 'passerby', 'courier'].includes(id) && /면접|장례|재판|법정/.test(text) ? '정장 차림' : null; if (/면접|상견례|장례|재판|법정|회사원|변호사|비서|검사/.test(`${name} ${text}`)) return '정장 차림';
  const list = Object.keys(DAILY[sex]).slice(1), n = [...`${name}${text.slice(0, 40)}`].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7); return list[(n ^ (n >>> 9)) % list.length];
}
/** 직업과 장소를 적은 글에서 맞는 옷 이름을 찾는다. 없으면 null이고, 그때는 배우의 원래 옷을 입힌다 */
export const outfitFor = (text = '') => Object.keys(OUTFITS).find((k) => OUTFITS[k].words.test(text)) || null;

const BASE = { f: 'woman', m: 'man' }, here = (f) => new URL(`actors/${f}.glb`, import.meta.url).href;

/** 배우 한 명을 부른다. light면 멀리 서는 엑스트라용으로 가볍게 만든다 */
export async function load(id, onBytes, { light = false, outfit = null } = {}) {
  const who = CAST.find((c) => c.id === id); if (!who) throw new Error(`명단에 없는 배우입니다: ${id}`); const wear = OUTFITS[outfit]?.wear || DAILY[who.look.base][outfit], look = wear ? { ...who.look, wear } : who.look, face = { ...LOOKS[BASE[look.base]], ...look.touch };
  if (look.wear && look.base === 'm') face.bulky = look.wear.jacket || look.wear.knit ? 1 : 0, face.coat = 0.15; if (look.hair) face.back = null;
  const actor = await Actor.load(here(BASE[look.base]), onBytes, face, look.wear && ((vrm) => dress(vrm, look, look.base)));
  trinkets(actor, look); if (look.head) actor.vrm.humanoid.getRawBoneNode('head').scale.setScalar(look.head); actor.root.scale.setScalar(look.tall || 1); actor.who = who; actor.tempo = [...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 97; if (light) actor.lighten(); return actor;
}

/** 녹음된 목소리가 없는 대사에 맞춰 입을 움직일 시간표. 소리 없이 자막만 띄울 때 say()에 넘긴다 */
export function mime(line, pace = 6.2) {
  const words = [], loud = []; let t = 0.12; for (const w of line.split(/\s+/).filter(Boolean)) { const n = Math.max(1, w.replace(/[^가-힣]/g, '').length); words.push({ text: w, from: t, to: t + n / pace }); t += n / pace + (/[.?!…]$/.test(w) ? 0.34 : /,$/.test(w) ? 0.2 : 0.05); }
  const secs = t + 0.1; for (let i = 0; i < secs * 30; i++) { const w = words.find((x) => i / 30 >= x.from && i / 30 < x.to); loud.push(w ? 0.45 + 0.35 * Math.abs(Math.sin(i * 0.9)) : 0.03); } return { secs, heard: 0, words, loud };
}
