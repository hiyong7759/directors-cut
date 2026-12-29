// 촬영을 돕는 AI. 작가는 아이디어로 대본을 쓰고, 조감독은 대본을 읽어 촬영 준비를 하고, 배우는 대사마다 연기를 정한다.
// 보는 사람의 Claude 계정으로 부른다. 부를 수 없으면 null이고, 그때는 script.js의 짐작만으로 찍는다
import { PLACES } from './place.js';
import { PROPS } from './props.js';
import { TONE } from './acting.js';
import { SHOTS, MOVES } from './shots.js';
import { SEASONS } from './set.js';
import { costOf, noSpend } from './budget.js';

const MODEL = 'claude-haiku-5-5'; // 사용자 결정 (docs/decisions.md)
let ready = null; const sampler = () => (ready ||= window.claude?.use ? window.claude.use('sample').catch(() => null) : Promise.resolve(null));
export const hasAI = async () => !!(await sampler());
// 부를 때마다 든 돈을 어림해 장부에 적는다. Claude에 닿기 전에 막힌 것은 돈이 들지 않는다
export const spent = { ...noSpend(), '장면 준비': 0 }; const FREE = ['not_granted', 'unavailable', 'rate_limited', 'session_expired', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed', 'invalid_request', 'prompt_too_large']; let told = () => {}; export const onSpend = (f) => { told = f; };
async function ask(kind, prompt, signal) { const s = await sampler(); if (!s) throw { code: 'unavailable' }; const pay = (text) => { spent[kind] += costOf(prompt, text); told(); }; try { const { text } = await s(prompt, { model: MODEL, modelTier: 'quick', cache: false, signal }); pay(text); return text; } catch (e) { if (!FREE.includes(e?.code)) pay(e?.text); throw e; } }
const readJson = (t) => { try { return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch { throw { code: 'invalid_json' }; } };
export const whyFailed = (e, who) => ({ not_granted: `Claude를 쓰도록 허용해야 ${who}를 부를 수 있습니다.`, unavailable: `claude.ai에 로그인한 화면에서만 ${who}를 부를 수 있습니다.`, rate_limited: 'Claude 사용 한도에 걸렸습니다. 잠시 뒤에 다시 눌러 주세요.', refused: `${who}가 이 내용은 못 하겠다고 합니다. 내용을 바꿔 보세요.`, invalid_json: `${who}의 답을 알아볼 수 없습니다. 다시 눌러 주세요.` }[e?.code] || `${who}와 연결이 끊겼습니다. 다시 눌러 주세요.`);

export async function writeScript(idea, scenes = 1, signal) {
  return (await ask('대본', `너는 한국 영화의 시나리오 작가다. 아래 아이디어로 ${scenes > 1 ? `장면 ${scenes}개로 이어지는 짧은 영화를 쓴다` : '영화 한 컷에 담을 짧은 장면 하나를 쓴다'}.

${scenes > 1 ? '- 장면마다 "장소:" 줄로 새로 시작한다. 장소나 시간이 앞 장면과 달라야 한다. 등장인물은 모두 합쳐 2~4명이고 이름은 장면이 바뀌어도 똑같이 적는다. 대사는 장면마다 5~8줄이다' : '- 한 장소에서 이어지는 장면이다. 등장인물은 1~3명, 대사는 8~11줄이다'}
- 대사는 한국 사람이 실제로 하는 짧은 말이다. 속마음을 그대로 설명하지 않는다. 한 줄은 25자를 넘기지 않는다
- 처음과 끝에서 두 사람의 사이가 달라져 있어야 한다
- 지문은 괄호로 쓰고 눈에 보이는 동작만 적는다. (들어온다, 나간다, 앉는다, 일어선다, 돌아선다, 편지를 건넨다, 전화가 울린다, 고개를 숙인다 같은 것)
- 대사의 말투가 꼭 필요할 때만 이름 뒤 콜론 다음에 괄호로 짧게 적는다

아래 모양 그대로, 다른 말 없이 대본만 적는다.
제목: 짧은 제목
장소: 시간과 날씨, 장소. 눈에 띄는 물건.
(누구가 무엇을 한다.)
이름: 대사
이름: (말투) 대사

아이디어: ${idea}`, signal)).replace(/\*\*/g, '').trim();
}

const COLORS = '#rrggbb', keys = (o, f) => Object.entries(o).map(([k, v]) => `${k}(${f(v)})`).join(', ');
/** 세트를 정한다. 장소, 시간, 날씨, 물건, 인물 */
export async function stage(script, signal) {
  const inside = Object.entries(PROPS).filter(([, p]) => !p.out && !p.on && p.words.length), outside = Object.entries(PROPS).filter(([, p]) => p.out || p.floor), small = Object.entries(PROPS).filter(([, p]) => p.on), names = (l) => l.map(([k, p]) => `${k}(${p.name})`).join(', ');
  const plan = readJson(await ask('장면 준비', `너는 영화 조감독이다. 대본을 읽고 세트를 준비한다. 감독이 원하는 분위기가 화면에 보이게 고른다.

## 고를 수 있는 것
- 준비된 장소 place: ${keys(PLACES, (p) => p.name)}
- 시간 time: dawn(새벽), day(낮), evening(저녁노을), night(밤) / 날씨 weather: clear, cloudy, rain, snow, fog / 계절 season: auto(드러나지 않음), spring, summer, autumn, winter
- 가구와 큰 물건: ${names(inside)}
- 바깥 물건: ${names(outside)}
- 작은 물건: ${names(small)}

## 규칙
- place에 대본과 맞는 곳이 있으면 그것을 고르고 custom은 null로 둔다. 맞는 곳이 없을 때만 place를 null로 두고 custom을 만든다
- custom: {"name": "장소 이름", "inside": true/false, "size": "small|medium|large", "wall": "${COLORS}", "floor": "wood|tile|carpet|concrete|metal", "view": "창밖 city|high 높은 곳|street|sky|space|forest|runway|none 창 없음", "light": "lamp 매단 등|panel 형광등", "ground": "paving|asphalt|grass|sand|platform", "backdrop": "city|trees|sea|river|low 낮은 동네|peaks 높은 산", "seats": "table 마주 앉음|side 나란히 앉음|stand 서 있음", "back": [뒷벽 물건 3~4개], "left": [왼쪽 2개], "right": [오른쪽 2개], "around": [바깥일 때 둘레 물건 5~8개], "table": [탁자 위 작은 물건 2~4개]}. 물건은 위 목록의 영어 이름만 쓴다
- set은 place를 고른 때에 벽이나 바닥이 대본과 달라야 할 때만 적고 아니면 null로 둔다: {"wall": "${COLORS}", "floor": "..."}
- props에는 대본에 나오는 물건만 넣는다
- mood.bright는 0.7(어둡게)~1.2(밝게), mood.warm은 -1(차갑게)~1(따뜻하게)
- people에는 인물마다 성별(여/남)과 나이를 짐작해 적는다

## 답 (다른 말 없이 JSON 하나만)
{"title": "", "place": "", "custom": null, "set": null, "time": "", "weather": "", "season": "auto", "lamps": true, "props": [], "mood": {"bright": 1, "warm": 0}, "people": {"이름": {"sex": "여", "age": 30}}}

## 대본
${script}`, signal));
  const n = (v, a, b, d) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d), who = plan.people && typeof plan.people === 'object' ? plan.people : {};
  if (plan.custom && typeof plan.custom === 'object' && !PLACES[plan.place]) { for (const k of ['back', 'left', 'right', 'around', 'table']) plan.custom[k] = Array.isArray(plan.custom[k]) ? plan.custom[k].filter((x) => typeof x === 'string') : []; plan.custom.name = String(plan.custom.name || '새 장소').slice(0, 20); } else plan.custom = null;
  return { title: typeof plan.title === 'string' ? plan.title.slice(0, 30) : '', place: plan.place, custom: plan.custom, season: SEASONS[plan.season] ? plan.season : null, set: plan.set && !plan.custom ? { ...(/^#[0-9a-f]{6}$/i.test(plan.set.wall) && { wall: plan.set.wall }), ...(typeof plan.set.floor === 'string' && { floor: plan.set.floor }) } : {}, time: plan.time, weather: plan.weather, lamps: plan.lamps !== false, props: plan.props, mood: { bright: n(plan.mood?.bright, 0.6, 1.3, 1), warm: n(plan.mood?.warm, -1, 1, 0) }, sexes: Object.fromEntries(Object.entries(who).map(([k, v]) => [k, v?.sex])), ages: Object.fromEntries(Object.entries(who).map(([k, v]) => [k, v?.age])) };
}
/** 고른 대사만 화면과 동작을 정한다. 대본 전체는 앞뒤를 알려고 함께 보낸다 */
export async function shotsFor(plan, list, signal) {
  const hand = Object.entries(PROPS).filter(([, p]) => p.hand).map(([k, p]) => `${k}(${p.name})`).join(', '), r = readJson(await ask('장면 준비', `너는 영화 조감독이다. 대본에서 아래 번호의 대사만 어떻게 찍을지 정한다.

- 말투 tone: ${keys(TONE, (t) => t.name)}
- 화면 shot: ${keys(SHOTS, (s) => `${s.name}, ${s.why}`)}
- 카메라 움직임 move: ${keys(MOVES, (m) => m)}
- 동작 acts.kind: enter 들어온다, exit 나간다, sitdown 앉는다, standup 일어선다, turn 돌아선다, ring 전화가 울린다, phone 전화를 한다, give 건넨다, hold 물건을 든다, drop 내려놓는다, down 고개를 숙인다, pause 잠시 말이 없다
- 손에 드는 물건 prop: ${hand}

규칙
- acts는 그 대사 바로 앞이나 하면서 일어나는 동작이고, 대본 지문에 있는 것만 적는다. 없으면 []. prop은 손에 드는 물건일 때만 적는다
- shot은 이야기의 흐름을 따른다. 처음에는 둘의 자리가 보이게, 속마음이 드러날수록 가까이. 같은 화면이 세 번 이어지지 않게 한다. 아무 일 없는 대사에서는 카메라를 가만히 둔다

답은 다른 말 없이 JSON 하나만. 번호를 열쇠로 쓴다
{"${list[0] + 1}": {"tone": "", "shot": "", "move": "", "acts": [{"kind": "", "who": "이름", "prop": null}]}}

## 대본 (대사에 번호를 붙였다)
${plan.beats.map((b, i) => `${b.before ? `(${b.before})\n` : ''}${i + 1}. ${b.who}: ${b.note ? `(${b.note}) ` : ''}${b.line}`).join('\n')}

## 정할 대사 번호
${list.map((i) => i + 1).join(', ')}`, signal));
  return list.map((i) => { const a = r[i + 1] || r[String(i + 1)]; return a && typeof a === 'object' ? { ...a, tone: TONE[a.tone] ? a.tone : null, shot: SHOTS[a.shot] ? a.shot : null, move: MOVES[a.move] ? a.move : null } : null; });
}
/** 대사 한 줄만 고쳐 쓴다 */
export async function rewrite(plan, i, wish, signal) {
  const b = plan.beats[i], t = await ask('대본', `너는 한국 영화의 시나리오 작가다. 아래 장면에서 ${i + 1}번 대사 한 줄만 고쳐 쓴다. 앞뒤 대사는 그대로 두므로 이어져야 한다.
- 한국 사람이 실제로 하는 짧은 말로, 25자를 넘기지 않는다. 속마음을 그대로 설명하지 않는다
- 감독의 주문: ${wish || '지금 대사와 뜻은 같고 더 살아 있는 말로'}
답은 고친 대사만 한 줄로 적는다. 이름, 번호, 따옴표는 쓰지 않는다. 말투가 꼭 필요하면 맨 앞에 괄호로 짧게 적는다.

${plan.beats.map((x, n) => `${x.before ? `(${x.before})\n` : ''}${n + 1}. ${x.who}: ${x.note ? `(${x.note}) ` : ''}${x.line}`).join('\n')}`, signal); const line = t.trim().split('\n')[0].replace(/^\d+[.)]\s*/, '').replace(new RegExp(`^${b.who.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[:：]\\s*`), '').replace(/^["“'‘]|["”'’]$/g, '').trim(); if (!line) throw { code: 'invalid_json' }; return line;
}

const FACE = ['browUp', 'browSad', 'browAngry', 'browSoft', 'browUpL', 'browUpR', 'browAngryL', 'browAngryR', 'eyeOpen', 'eyeWide', 'eyeSad', 'eyeAngry', 'eyeFun', 'eyeSmile', 'eyeShut', 'dull', 'mouthSmile', 'smileL', 'smileR', 'mouthLaugh', 'mouthSad', 'sadL', 'sadR', 'mouthAngry', 'mouthGasp', 'lipPress', 'lipDown', 'lipSmall'];
const BODY = { yaw: [-25, 25], pitch: [-10, 20], roll: [-10, 10], lean: [0, 8], shoulder: [-1, 1], lookX: [-25, 25], lookY: [-18, 18], blush: [0, 1], wet: [0, 1], tear: [0, 1], shake: [0, 1], breath: [0, 2.5], blink: [0, 3], dart: [0, 2], fist: [0, 1] };
const clean = (c) => { const pick = (o, k, a, b) => (Number.isFinite(+o?.[k]) ? { [k]: Math.min(b, Math.max(a, +o[k])) } : {}), face = (o) => Object.assign({}, ...FACE.map((k) => pick(o, k, 0, 1))); return { face: face(c?.face), body: Object.assign({}, ...Object.entries(BODY).map(([k, [a, b]]) => pick(c?.body, k, a, b))), ...(c?.flash ? { flash: face(c.flash) } : {}), ...(c?.gulp ? { gulp: 1 } : {}), ...pick(c, 'quick', 0.6, 2) }; };
/** 대사 하나의 연기. 배우마다, 대사마다 따로 부른다 (사용자 결정). 말은 mockup/toon-actor/acting/brief.md와 같다 */
export async function act(plan, i, signal) {
  const b = plan.beats[i], before = plan.beats.slice(Math.max(0, i - 5), i).map((x) => `${x.before ? `(${x.before})\n` : ''}${x.who}: ${x.line}`).join('\n');
  const r = readJson(await ask('연기', `너는 영화배우이고 지금 '${b.who}'를 연기한다. 대사는 이미 정해져 있고, 어떻게 연기할지는 네가 정한다.
이 사람이 지금 정말 원하는 것과 상대에게 숨기는 것을 먼저 생각하고, 그것이 얼굴과 몸에 어떻게 새어 나오는지 적어라. 감정 이름을 연기하지 말고 사람처럼 행동해라.

say는 말하는 동안, after는 말이 끝난 뒤의 모습 전체다. 적지 않은 부위는 편한 상태다. 만화 그림이라 0.3 아래는 거의 안 보인다. 참는 표정은 0.5쯤, 터져 나오는 표정은 0.8~1이다.
- face (0~1): browUp 올림, browSad 안쪽이 올라감, browAngry 찌푸림, browSoft 풀림, browUpL browUpR browAngryL browAngryR 한쪽만, eyeOpen 조금 크게, eyeWide 놀라 크게, eyeSad 처짐, eyeAngry 날카롭게, eyeFun 웃음기, eyeSmile 눈웃음, eyeShut 감음, dull 눈빛이 죽음, mouthSmile 미소, smileL smileR 한쪽 미소, mouthLaugh 크게 웃음, mouthSad 입꼬리 내려감, mouthAngry 이를 문 듯, mouthGasp 놀라 벌어짐, lipPress 꾹 다뭄
- body: yaw 상대에게서 고개를 돌림(-25~25도), pitch 숙임(+) 듦(-)(-10~20), roll 갸웃(-10~10), lean 기울임(0~8), shoulder(-1~1), lookX lookY 눈길(상대가 0, 0. lookX -25~25, lookY 아래가 + -18~18), blush, wet 눈물 고임, tear 눈물 흐름, shake 떨림(0~1), breath 숨(평소 1, 0~2.5), blink 깜빡임(평소 1, 0~3), dart 눈동자 흔들림(평소 1), fist 주먹
- flash: 감추기 전에 순간 새는 표정(face와 같은 말, 꼭 필요할 때만). gulp: 1이면 침을 삼킴. quick: 빠르기(평소 1)

다른 말 없이 JSON 하나만: {"think": "속마음 한 문장", "say": {"face": {}, "body": {}, "quick": 1}, "after": {"face": {}, "body": {}, "gulp": 0}}

## 지금까지
${before || '(장면의 첫 대사다)'}
${b.before ? `(${b.before})` : ''}
## 네 대사
${b.who}: ${b.note ? `(${b.note}) ` : ''}${b.line}`, signal)); return { think: typeof r.think === 'string' ? r.think.slice(0, 120) : '', say: clean(r.say), after: clean(r.after) };
}
