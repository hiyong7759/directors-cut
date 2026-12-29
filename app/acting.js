// 배우 AI에게 말을 시키는 곳. 촬영 전에는 배역에 대한 생각을 묻고, 카메라가 돌면 한 대사씩 연기시킨다.
// 화면은 여기 있는 prepare와 perform만 부르므로 나중에 졸라맨이 연기하게 되어도 화면은 그대로 둘 수 있다.
import { ask, readJson, str } from './ai.js';
import { ACTORS } from './story.js';

const scriptOf = (lines) => lines.map((l) => `${l.who}: ${l.line}`).join('\n');
// 받침이 있으면 '으로'. ㄹ 받침(8)과 한글이 아닌 글자는 '로'
const as = (who) => { const end = (who.charCodeAt(who.length - 1) - 0xac00) % 28; return who + (end > 0 && end !== 8 ? '으로' : '로'); };
const shown = (d) => `"${d.대사}" — ${d.행동}`;

// 배우는 자기 비밀만 안다. 남의 비밀을 주면 모르는 척을 못 한다
const roleOf = (p) => [`${p.name} (${p.intro})`, p.past, p.secret && `[상대가 모르는 것] ${p.secret}`, p.unknown && `[네가 모르는 것] ${p.unknown}`].filter(Boolean).join('\n');

export function preparePrompt(story, who, actor) {
  return `너는 배우 ${actor}다.
${ACTORS[actor].persona}

이번에 맡은 역은 이렇다.
${roleOf(story.people.find((p) => p.name === who))}

찍을 장면은 '${story.title}'이다.
${scriptOf(story.lines)}

감독이 묻는다. "이 사람, 이 장면에서 어떤 마음인 것 같아요?" 편하게 네 생각을 서너 문장으로 말해 줘. 감독에게 하는 말만 적는다.`;
}
export async function prepare(story, who, actor) {
  const said = (await ask('배우의 생각', preparePrompt(story, who, actor))).text.trim().replace(/^["“](.*)["”]$/s, '$1');
  if (!said) throw { code: 'invalid_json' };
  return said;
}

// 이 배우가 지금까지 보고 들은 것. 다른 배우의 속마음은 실제 촬영장처럼 알 수 없으므로 넣지 않는다
function soFar(lines, shot, me) {
  const out = [];
  lines.slice(0, shot.length + 1).forEach((l, i) => {
    if (l.before) out.push(l.before);
    if (shot[i]) out.push(`${l.who}${l.who === me ? '(나)' : ''}: ${shown(shot[i])}`);
  });
  return out.join('\n');
}

// 배우에게 건네는 말. 연기 규칙을 늘어놓지 않고 감독의 말로만 이끈다(사용자 결정)
export function performPrompt({ story, actor, prep, note, shot, ng }) {
  const n = shot.length, { who, line } = story.lines[n];
  // 뒷장을 덮으면 배우가 아직 오지 않은 일을 미리 말할 수 없다
  const script = ng?.cover ? `${scriptOf(story.lines.slice(0, n + 1))}\n(뒷장은 덮어 두었다)` : scriptOf(story.lines);
  const past = soFar(story.lines, shot, who), inner = shot.filter((_, i) => story.lines[i].who === who).map((d) => d.속마음);
  return [
    `너는 배우 ${actor}, 지금 ${as(who)} 카메라 앞에 있다.\n${ACTORS[actor].persona}`,
    roleOf(story.people.find((p) => p.name === who)),
    `대본은 이렇다.\n${script}`,
    `촬영 전에 너는 이렇게 말했다.\n"${prep}"`,
    note && `감독이 네게 말했다.\n"${note}"`,
    past ? `카메라가 돈다. 지금까지 이렇게 흘러왔다.\n${past}` : '카메라가 돈다.',
    inner.length && `그동안 네 속은 이랬다.\n${inner.join('\n')}`,
    ng && `방금 이렇게 했다.\n${shown(ng)}\n\n감독이 컷을 하고 말했다.\n"${ng.word}"`,
    `이제 ${ng ? '다시 ' : ''}네 차례다. 대본의 "${line}" 대목이다. ${as(who)}서 살아 보라.`,
    `답은 JSON 하나로만 한다(문장 안에서는 작은따옴표를 쓴다): {"속마음": "...", "대사": "...", "행동": "..."}`,
  ].filter(Boolean).join('\n\n');
}
export async function perform(turn, signal) {
  const { text, otherModel } = await ask(turn.ng ? '다시 찍기' : '연기', performPrompt(turn), signal), d = readJson(text), out = { otherModel };
  for (const k of ['속마음', '대사', '행동']) {
    // 배우가 대사를 따옴표로 한 번 더 감싸 오는 일이 있다. 셋 중 하나라도 비면 연기로 치지 않는다
    out[k] = str(d[k]).replace(/^["“](.*)["”]$/s, '$1');
    if (!out[k]) throw { code: 'invalid_json' };
  }
  return out;
}
