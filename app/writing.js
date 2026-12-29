// AI 작가. 감독이 떠올린 한두 줄을 찍을 수 있는 한 장면으로 늘린다.
// 자기 이야기여야 감독이 배우에게 할 말이 생기므로, 감독이 말한 것은 바꾸지 않고 빈 곳만 채우게 한다.
import { ask, readJson, str } from './ai.js';
import { ACTORS } from './story.js';

const actors = Object.entries(ACTORS).map(([n, a]) => `${n}(${a.kind})`).join(', ');

export const writePrompt = (idea, end) => `너는 영화 시나리오 작가다. 감독이 떠올린 이야기를 한 장면의 대본으로 써 줘.

감독의 이야기
"${idea}"

마지막에 관객이 느꼈으면 하는 것
${end ? `"${end}"` : '아직 정하지 않았다. 이야기에 맞게 네가 정해 줘.'}

감독이 말한 것은 그대로 살리고 빈 곳만 채운다. 한 자리에서 끊기지 않고 이어지는 장면이고, 나오는 사람은 둘에서 넷, 대사는 열 줄에서 열네 줄이다. 사람마다 아직 말하지 못한 것이 하나씩 있다. 대사는 진짜 그 사람들이 할 법한 짧고 평범한 말로 쓰고, 속은 배우가 채우게 남겨 둔다.

배우는 ${actors}이 있다. 인물마다 어울리는 배우를 한 명씩, 겹치지 않게 고르고, 인물 이름은 배우 이름과 다르게 짓는다.

답은 JSON 하나로만 한다(문장 안에서는 작은따옴표를 쓴다).
{"제목": "장면 이름", "줄거리": "이 장면까지 무슨 일이 있었는지 두세 문장", "관객이 느낄 것": "한 문장", "인물": [{"이름": "대본에서 부를 짧은 이름", "소개": "관계나 하는 일, 나이", "사연": "이 사람이 살아온 이야기와 지금 바라는 것", "비밀": "다른 사람에게 말하지 못한 것", "모르는 것": "이 사람이 속으로 궁금해하는 것 하나. 예: 아내가 이 일을 아는지", "배우": "배우 이름"}], "대본": [{"지문": "이 대사 앞에 벌어지는 일. 없으면 빈칸", "누가": "인물 이름", "대사": "..."}]}`;

// 작가의 답을 촬영할 수 있는 이야기로 바꾼다. 배우는 한 명이 한 배역만 맡게 맞춘다
export function readStory(text) {
  const d = readJson(text), list = (v) => (Array.isArray(v) ? v : []);
  const people = list(d.인물).map((p) => ({ name: str(p.이름), intro: str(p.소개), past: str(p.사연), secret: str(p.비밀), unknown: str(p['모르는 것']), actor: str(p.배우) })).filter((p) => p.name);
  const names = people.map((p) => p.name), lines = [];
  let before = '';
  for (const l of list(d.대본)) {
    before = [before, str(l.지문)].filter(Boolean).join(' ');
    if (!str(l.대사) || !names.includes(str(l.누가))) continue;
    lines.push({ who: str(l.누가), line: str(l.대사), before });
    before = '';
  }
  // 말없이 끝나는 장면이면 마지막 지문을 마지막 대사에 붙여 잃지 않는다
  if (before && lines.length) lines.at(-1).line += ` (${before.replace(/^\(|\)$/g, '')})`;
  const all = Object.keys(ACTORS);
  if (!lines.length || new Set(names).size !== names.length || names.length > all.length) throw { code: 'invalid_json' };
  const cast = {};
  for (const p of people) if (all.includes(p.actor) && !Object.values(cast).includes(p.actor)) cast[p.name] = p.actor;
  for (const p of people) { cast[p.name] ??= all.find((a) => !Object.values(cast).includes(a)); delete p.actor; }
  return { story: { title: str(d.제목) || '새 장면', plot: str(d.줄거리), end: str(d['관객이 느낄 것']), people, lines }, cast };
}

export async function write(idea, end, signal, onLine) {
  // 기다리는 동안 대사가 몇 줄째인지 알려 준다
  const r = await ask('대본', writePrompt(idea, end), signal, (text) => onLine((text.match(/"대사"/g) || []).length));
  return readStory(r.text);
}
