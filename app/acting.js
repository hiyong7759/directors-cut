// 배우 AI에게 한 대사를 연기시키는 곳. 화면은 여기 있는 perform만 부르므로,
// 나중에 따로 서버를 두거나 졸라맨이 연기하게 되어도 화면은 그대로 둘 수 있다.
import { LINES, ROLES, ACTORS } from './story.js';

const MODEL = 'claude-haiku-5-5'; // 사용자 결정

const scriptOf = (lines) => lines.map((l) => `${l.who}: ${l.line}`).join('\n');
// 받침이 있으면 '으로'. ㄹ 받침(8)은 '로'
const as = (who) => { const end = (who.charCodeAt(who.length - 1) - 0xac00) % 28; return who + (end && end !== 8 ? '으로' : '로'); };
const shown = (d) => `"${d.대사}" — ${d.행동}`;

// 이 배우가 지금까지 보고 들은 것. 다른 배우의 속마음은 실제 촬영장처럼 알 수 없으므로 넣지 않는다
function soFar(shot, me) {
  const out = [];
  LINES.slice(0, shot.length + 1).forEach((l, i) => {
    if (l.before) out.push(l.before);
    if (shot[i]) out.push(`${l.who}${l.who === me ? '(나)' : ''}: ${shown(shot[i])}`);
  });
  return out.join('\n');
}

// 배우에게 건네는 말. 연기 규칙을 늘어놓지 않고 감독의 말로만 이끈다(사용자 결정)
export function promptFor({ actor, note, shot, ng }) {
  const n = shot.length, { who, line } = LINES[n], a = ACTORS[actor];
  // 뒷장을 덮으면 배우가 아직 오지 않은 일을 미리 말할 수 없다
  const script = ng?.cover ? `${scriptOf(LINES.slice(0, n + 1))}\n(뒷장은 덮어 두었다)` : scriptOf(LINES);
  const inner = shot.filter((_, i) => LINES[i].who === who).map((d) => d.속마음);
  return [
    `너는 배우 ${actor}, 지금 ${as(who)} 카메라 앞에 있다.\n${a.persona}`,
    ROLES[who],
    `대본은 이렇다.\n${script}`,
    `촬영 전에 너는 이렇게 말했다.\n"${a.prep}"`,
    note.trim() && `감독이 네게 말했다.\n"${note.trim()}"`,
    `카메라가 돈다. 지금까지 이렇게 흘러왔다.\n${soFar(shot, who)}`,
    inner.length && `그동안 네 속은 이랬다.\n${inner.join('\n')}`,
    ng && `방금 이렇게 했다.\n${shown(ng)}\n\n감독이 컷을 하고 말했다.\n"${ng.word}"`,
    `이제 ${ng ? '다시 ' : ''}네 차례다. 대본의 "${line}" 대목이다. ${as(who)}서 살아 보라.`,
    `답은 JSON 하나로만 한다(문장 안에서는 작은따옴표를 쓴다): {"속마음": "...", "대사": "...", "행동": "..."}`,
  ].filter(Boolean).join('\n\n');
}

// 배우의 답에서 연기만 꺼낸다. 셋 중 하나라도 비면 연기로 치지 않는다
export function read(text) {
  let d;
  try { d = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { throw { code: 'invalid_json' }; }
  const out = {};
  for (const k of ['속마음', '대사', '행동']) {
    // 배우가 대사를 따옴표로 한 번 더 감싸 오는 일이 있다
    out[k] = typeof d[k] === 'string' ? d[k].trim().replace(/^["“](.*)["”]$/s, '$1') : '';
    if (!out[k]) throw { code: 'invalid_json' };
  }
  return out;
}

const ready = window.claude?.use ? window.claude.use('sample') : Promise.resolve(null);

// 한 대사를 연기시킨다. 보는 사람의 Claude 계정으로 부르므로 API 키가 필요 없다
export async function perform(turn, signal) {
  const sample = await ready;
  if (!sample) throw { code: 'unavailable' };
  // 같은 대목을 다시 찍으면 새 연기가 나와야 하므로 답을 저장해 두고 되풀이하지 않는다
  const r = await sample(promptFor(turn), { model: MODEL, modelTier: 'quick', cache: false, signal });
  return { ...read(r.text), otherModel: r.modelApplied !== MODEL };
}

// 배우가 연기하지 못한 까닭을 감독이 할 일로 바꿔 말한다
export function whyFailed(code) {
  if (code === 'not_granted') return '이 화면이 Claude를 쓰도록 허용해야 배우가 연기합니다. 새로고침한 뒤 다시 눌러 허용해 주세요.';
  if (code === 'unavailable') return '배우를 부를 수 없습니다. claude.ai에 로그인한 화면에서 열어 주세요.';
  if (code === 'rate_limited') return '지금은 Claude 사용 한도에 걸렸습니다. 잠시 뒤에 다시 불러 주세요.';
  if (code === 'session_expired') return 'Claude 로그인이 풀렸습니다. 다시 로그인해 주세요.';
  if (code === 'refused') return '배우가 이 대목을 연기하지 못하겠다고 합니다. 앞 대사부터 다르게 찍어 보세요.';
  if (code === 'invalid_json') return '배우의 연기를 알아볼 수 없습니다. 다시 불러 주세요.';
  if (['sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(code)) return '이 계정에서는 배우를 부를 수 없습니다.';
  return '배우와 연결이 끊겼습니다. 다시 불러 주세요.';
}
