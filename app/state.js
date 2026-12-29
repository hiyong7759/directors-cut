// 지금 만들고 있는 작품 하나의 모든 것. 대본 화면과 촬영 화면이 같은 것을 보고, 창을 닫아도 이어서 만들 수 있게 저장한다.
import { DINNER } from './story.js';
import { START, noSpend } from './budget.js';

const KEY = 'directors-cut-take';
export const s = {
  screen: 'script', idea: '', end: '', story: null, writing: false, writeError: '',
  rev: 0, takeRev: 0,             // 대본을 고친 횟수와, 지금 테이크가 찍고 있는 대본. 다르면 새로 찍어야 한다
  cast: {}, preps: {}, notes: {}, // 배역|배우마다 배우의 생각과 감독의 한마디
  budget: START, spent: noSpend(),  // 이 영화의 예산과, 지금까지 AI에 쓴 돈(원)
  prepError: '', take: 1, shot: [], ngs: {}, mode: 'idle', cut: null, word: '', cover: false, error: '', otherModel: false,
};
export const actorOf = (who) => s.cast[who];
export const keyOf = (who) => `${who}|${s.cast[who]}`;

let draw = () => {}, drawMoney = () => {};
export const onMoney = (f) => { drawMoney = f; };
// 글을 쓰는 중에도 돈은 나가므로 화면 전체를 다시 그리지 않고 돈만 바꿔 적는다
export function charge(kind, won) { s.spent = { ...s.spent, [kind]: (s.spent[kind] || 0) + won }; save(); drawMoney(); }
export const onChange = (f) => { draw = f; };
export function save() { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 저장을 막아 둔 브라우저에서도 만들 수는 있다 */ } }
export function setBudget(budget) { s.budget = budget; save(); drawMoney(); }
export function up(patch) { Object.assign(s, patch); save(); draw(); }

const newTake = () => ({ take: 1, shot: [], ngs: {}, mode: 'idle', cut: null, word: '', cover: false, error: '', prepError: '' });
export function setStory({ story, cast, preps = {}, notes = {} }) {
  const rev = s.rev + 1;
  up({ ...newTake(), story: structuredClone(story), cast: { ...cast }, preps: { ...preps }, notes: { ...notes }, rev, takeRev: rev, writing: false, writeError: '' });
}
// 대본이 달라졌으면 배우들이 다시 읽고, 찍던 테이크는 버린다
export function toShoot() { up({ screen: 'shoot', ...(s.rev !== s.takeRev && { ...newTake(), takeRev: s.rev, preps: {} }) }); }

export function restore(kept) {
  if (!kept) { try { kept = JSON.parse(localStorage.getItem(KEY)); } catch { /* 저장된 것이 없으면 새로 시작한다 */ } }
  if (!kept?.shot) return;
  if (!('story' in kept)) { // 대본 화면이 없던 때에 저장된 저녁 식탁 테이크
    const minho = kept.minho || DINNER.cast.민호, notes = { ...DINNER.notes };
    for (const k of Object.keys(notes)) notes[k] = kept.notes?.[k.split('|')[1]] ?? notes[k];
    kept = { ...kept, ...structuredClone(DINNER), cast: { ...DINNER.cast, 민호: minho }, notes, screen: 'shoot' };
  }
  for (const k of Object.keys(s)) if (k in kept) s[k] = kept[k];
  s.writing = false;
  if (['run', 'fail'].includes(s.mode)) s.mode = s.shot.length ? 'check' : 'idle';
}
