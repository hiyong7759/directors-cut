// 게임 안의 AI(작가, 배우)를 부르는 유일한 통로. 보는 사람의 Claude 계정으로 부르므로 API 키가 필요 없다.
// 나중에 따로 서버를 두게 되면 이 파일만 바꾼다.
import { costOf } from './budget.js';
import { charge } from './state.js';

const MODEL = 'claude-haiku-5-5'; // 사용자 결정

const ready = window.claude?.use ? window.claude.use('sample') : Promise.resolve(null);

// Claude에게 닿기 전에 막힌 것은 돈이 들지 않는다
const FREE = ['not_granted', 'unavailable', 'rate_limited', 'session_expired', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed', 'invalid_request', 'prompt_too_large'];

// kind는 이 돈을 예산의 어디에 적을지다(budget.js의 KINDS)
export async function ask(kind, prompt, signal, onText) {
  const sample = await ready;
  if (!sample) throw { code: 'unavailable' };
  // 같은 것을 다시 시키면 새 답이 나와야 하므로 답을 저장해 두고 되풀이하지 않는다
  let r;
  try {
    r = await sample(prompt, { model: MODEL, modelTier: 'quick', cache: false, signal, ...(onText && { onText: ({ text }) => onText(text) }) });
  } catch (e) {
    // 감독이 중간에 끊어도 그때까지 쓴 돈은 나간다
    if (!FREE.includes(e?.code)) charge(kind, costOf(prompt, e?.text));
    throw e;
  }
  charge(kind, costOf(prompt, r.text));
  return { text: r.text, otherModel: r.modelApplied !== MODEL };
}

// AI가 앞뒤에 덧붙인 말은 빼고 내용만 꺼낸다
export function readJson(text) {
  try { return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { throw { code: 'invalid_json' }; }
}
export const str = (v) => (typeof v === 'string' ? v.trim() : '');

// 답을 받지 못한 까닭을 감독이 할 일로 바꿔 말한다. who는 부르던 사람(작가, 배우)
export function whyFailed(code, who) {
  if (code === 'not_granted') return `이 화면이 Claude를 쓰도록 허용해야 ${who}를 부를 수 있습니다. 새로고침한 뒤 다시 눌러 허용해 주세요.`;
  if (code === 'unavailable') return `${who}를 부를 수 없습니다. claude.ai에 로그인한 화면에서 열어 주세요.`;
  if (code === 'rate_limited') return '지금은 Claude 사용 한도에 걸렸습니다. 잠시 뒤에 다시 불러 주세요.';
  if (code === 'session_expired') return 'Claude 로그인이 풀렸습니다. 다시 로그인해 주세요.';
  if (code === 'refused') return `${who}가 이 내용은 못 하겠다고 합니다. 앞부분을 다르게 바꿔 보세요.`;
  if (code === 'invalid_json') return `${who}의 답을 알아볼 수 없습니다. 다시 불러 주세요.`;
  if (['sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(code)) return `이 계정에서는 ${who}를 부를 수 없습니다.`;
  return `${who}와 연결이 끊겼습니다. 다시 불러 주세요.`;
}
