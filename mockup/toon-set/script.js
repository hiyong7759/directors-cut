// 대본을 읽어 촬영 계획으로 바꾼다. AI 없이도 낱말을 보고 장소, 시간, 날씨, 소품, 동작, 말투를 짐작한다.
// AI가 있으면 같은 모양의 계획을 더 꼼꼼히 만들어 준다(director.js). 이 파일의 결과는 언제나 찍을 수 있는 계획이다
import { PLACES } from './place.js';
import { PROPS, findProps } from './props.js';
import { guessSeason } from './set.js';

const LINE = /^\s*([^\s:：()#][^:：()]{0,9}?)\s*(\([^)]*\))?\s*[:：]\s*(.+)$/, first = (table, text, otherwise) => { let best = null; for (const [k, words] of table) for (const w of words) { const at = text.search(w); if (at >= 0 && (!best || at < best.at)) best = { k, at }; } return best?.k ?? otherwise; };
const TIMES = [['dawn', [/새벽|동틀|해 뜰|해돋이/]], ['day', [/이른 아침|한낮|대낮|점심|오전|오후|아침|\b낮\b|낮[,.\s)]|햇살|햇빛/]], ['evening', [/저녁|노을|해 질|해질|퇴근/]], ['night', [/한밤|밤|심야|자정|막차|달빛|야근/]]];
const WEATHER = [['rain', [/비가 (?!싸)|비 오|빗|소나기|장마(?!차)|우산|비를 맞/]], ['snow', [/눈이 (내|오|쌓)|눈 오|함박눈|첫눈|눈길을 걷/]], ['fog', [/안개/]], ['cloudy', [/흐린|먹구름/]]];

/** 말투. 감정 이름이 아니라 얼굴이 어떻게 움직이는지는 acting.js에 있다 */
const TONES = [['hold', /(울음|눈물)을? (꾹 )?(참|삼키)/], ['cry', /흐느|울며|울면서|울먹|울컥|눈물|엉엉|운다/], ['swallow', /이를 악|화를 누|참으며|삼키|차갑게|싸늘/], ['angry', /화를 내|소리친|소리치|버럭|고함|노려|쏘아|미쳤|꺼져|그만해|닥쳐|장난해|어떻게 그럴/], ['alive', /놀라|깜짝|굳는다|얼어|뭐\?!|뭐라고|정말\?!|진짜\?!/], ['lie', /얼버무|둘러대|더듬|아무것도 아니|별일 아니|회사야/], ['doubt', /의심|떠보|빤히|수상|누구야\?|어디 (갔|있었)/], ['flutter', /설레|수줍|얼굴이 빨|좋아해|좋아한|사귀|고백|결혼해/], ['mask', /비웃|빈정|억지로|애써|쓴웃음|괜찮아|괜찮은 척|씁쓸/], ['hold', /미안|고마웠|보고 싶|잘 지내|안녕히|마지막|떠나|헤어|죽|이별/], ['happy', /(?<!비)웃으며|웃는다|활짝|신나|하하|ㅋㅋ|축하|최고|좋아!|우와|와!|다행/], ['truly', /다정|따뜻|미소|부드럽|고마워|토닥/]];
export const toneOf = (line, before = '') => { const own = TONES.find(([, r]) => r.test(before)); if (own) return own[0]; return TONES.find(([, r]) => r.test(line))?.[0] || (/…|\.\.\./.test(line) ? 'low' : /!$/.test(line) ? 'bright' : 'plain'); };

const ACTS = [['enter', /들어온|들어오|들어선|다가온|다가와|다가간|걸어온|뛰어온|달려온|나타난|도착/], ['exit', /나간|나가 버|떠난다|걸어 ?간|멀어진|뛰쳐|자리를 뜬|사라진/], ['sitdown', /앉는다|주저앉/], ['standup', /일어선|일어난|일어서|벌떡/], ['turn', /돌아선|돌아서|등을 돌|외면|뒤돌/], ['ring', /전화가 울|전화벨|진동|휴대폰이 울|벨이 울|울리/], ['phone', /전화를 받|전화를 건|통화|수화기/], ['shake', /손을 (내민|내밀|맞잡|잡고 흔)|악수/], ['give', /건넨|건네|내민|내밀|준다|꺼낸|꺼내|보여 ?준|펼친/], ['hold', /집어|들고|든다|들어 올|쥔|안고|마신|마시/], ['drop', /내려놓|던진|떨어뜨|놓친|쏟|찢/], ['down', /고개를 숙|고개 숙|시선을 떨|내려다/], ['pause', /침묵|정적|말이 없|말없이|한참|잠시|사이/]];
/** 지문 한 줄에서 누가 무엇을 하는지 찾는다 */
export function readActs(text, names, by) {
  if (!text) return []; const out = []; for (const part of text.split(/(?<=[.!?다])\s+|,\s*/)) { const who = names.filter((n) => part.includes(n)).sort((a, b) => part.indexOf(a) - part.indexOf(b))[0]; for (const [kind, r] of ACTS) if (r.test(part)) { const prop = findProps(part).find((id) => PROPS[id].hand) || null; if (kind === 'ring') { out.push({ kind, who: null, prop: 'phone' }); break; } out.push({ kind, who: who || by || names[0], prop, ...(kind === 'drop' ? { fall: /던진|떨어뜨|놓친|쏟/.test(part), torn: /찢/.test(part) } : {}) }); break; } }
  return out;
}

/** 대본을 장면으로 나눈다. 대사가 나온 뒤에 새 장소나 장면 번호가 나오면 거기서 다음 장면이 시작된다 */
export function splitScenes(text) {
  const out = [[]]; let spoke = false; for (const raw of text.split('\n')) { const s = raw.trim(), open = /^(#+\s|S#|씬\s*\d|장면\s*\d|장소\s*[:：])/i.test(s); if (open && spoke) { out.push([]); spoke = false; } if (!open && !/^(제목|시간|날씨|배경|때|곳)\s*[:：]/.test(s) && LINE.test(s)) spoke = true; out.at(-1).push(raw); }
  const all = out.map((l) => l.join('\n').trim()).filter(Boolean); return all.length ? all : [''];
}

/** 대사로 읽지 못한 줄. 쌍점이 빠졌거나 할 말이 없는 줄이다 */
export function lostLines(text) {
  const { people } = readScript(text); return text.split('\n').map((s) => s.trim()).filter((s) => s && !/^[(（#]/.test(s) && !LINE.test(s) && (/^[^\s:：()]{1,10}\s*(\([^)]*\))?\s*[:：]\s*$/.test(s) || people.some((n) => s.startsWith(`${n} `) && !/다[.)]?$/.test(s))));
}
export function readScript(text) {
  const beats = [], people = []; let before = '', head = '', title = '';
  for (const raw of text.split(/\n+/)) {
    const s = raw.trim(); if (!s) continue; const m = s.match(LINE);
    if (/^(#|S#|씬|장면|제목)/i.test(s) && !(m && people.includes(m[1]))) { const t = s.replace(/^(#+|S#\s*\d*\.?|씬\s*\d*\.?|장면\s*\d*\.?|제목)\s*[:：.]?\s*/i, ''); if (/^제목/.test(s)) title = t; else head += ` ${t}`; continue; }
    if (m && !/^(장소|시간|날씨|배경|때|곳)$/.test(m[1])) { const who = m[1].trim(); if (!people.includes(who)) people.push(who); let line = m[3], note = [m[2], ...(line.match(/\([^)]*\)/g) || [])].filter(Boolean).join(' ').replace(/[()]/g, ''); line = line.replace(/\([^)]*\)/g, ' ').replace(/^["“]|["”]$/g, '').replace(/\s+/g, ' ').trim(); if (line) { beats.push({ who, line, before: before.trim(), note }); before = ''; } else before += ` ${who} ${note}.`; }
    else if (m) head += ` ${m[3]}`; else before += ` ${s.replace(/^\(|\)$/g, '')}`;
  }
  return { title, head: head.trim(), people, beats, after: before.trim() };
}

export const FOOD = new Set(['riceball', 'meal', 'snack', 'soju', 'cake', 'coffee', 'ramen', 'chicken', 'beer', 'wine', 'fruit', 'bread', 'pot', 'icecream']);
let serial = 0;
/** 대사 하나의 말투, 화면, 동작. 조감독(AI)의 답 a가 있으면 그것을, 없거나 잘못된 것은 낱말로 짐작한다 */
export function direct(b, a, names) {
  a ||= {}; const own = [...readActs(b.before, names, b.who), ...readActs(b.note, names, b.who)], given = Array.isArray(a.acts) ? a.acts.filter((x) => ACTS.some(([k]) => k === x?.kind)).map((x) => ({ kind: x.kind, who: names.includes(x.who) ? x.who : b.who, prop: PROPS[x.prop]?.hand ? x.prop : null })) : null, like = (x) => (y) => x.kind === y.kind && (!x.who || !y.who || x.who === y.who);
  // 조감독이 빠뜨린 지문의 동작과 물건은 낱말로 채운다. 대사에서 짐작한 동작(implied)도 넣는다
  const palm = own.find((x) => x.kind === 'shake'); if (palm && given) for (const x of given) if (x.kind === 'give' && !x.prop && (!palm.who || x.who === palm.who)) x.kind = 'shake';
  let acts = given ? [...given.map((x) => ({ ...own.find(like(x)), ...x, prop: own.find(like(x))?.prop || x.prop || null })), ...own.filter((x) => !given.some(like(x)))] : own; for (const x of b.implied || []) if (!acts.some(like(x))) acts = x.during ? [...acts, x] : [x, ...acts];
  return { acts, tone: a.tone || toneOf(b.line, `${b.note} ${b.before.includes(b.who) ? b.before : ''}`), shot: a.shot || null, move: a.move || null, rest: a.rest || null, to: names.includes(a.to) && a.to !== b.who ? a.to : null };
}
const GIVING = /(이거|이건|하나는?|자,|이걸)[^.?!]{0,9}(먹|마셔|드세|받|가져|써|입어)/, VISIBLE = ['bouquet', 'cake', 'gift', 'bag', 'umbrella', 'guitar', 'suitcase', 'coffee', 'chicken', 'icecream'];
/** 지문에 없어도 대사로 알 수 있는 동작을 채운다. "늦었네" 하면 상대가 막 온 것이고, "이 삼각김밥은" 하면 들고 있는 것이다 */
function imply(beats, names, eat) {
  const other = (b) => names.find((n) => n !== b.who), acted = (k) => beats.some((b) => [...readActs(b.before, names, b.who), ...readActs(b.note, names, b.who)].some((a) => a.kind === k)), [x, y] = beats, put = (b, a) => (b.implied ||= []).push(a);
  if (names.length === 2 && !acted('enter')) { const who = /^(왜 이제 와|이제 (와|오)|늦었(네|다|잖아)|왔(어|네|구나|니)[?.!]?|어서 와)/.test(x.line) ? other(x) : /(늦어서 (미안|죄송)|뛰어왔|기다렸(지|어)|다녀왔|나 왔어)/.test(x.line) ? x.who : y && y.who !== x.who && /(뛰어왔|늦어서|차가 막|다녀왔)/.test(y.line) ? y.who : null; const seat = /^(앉으세요|앉으시죠|앉아|들어오세요|들어와|어서 오세요)/.test(x.line) ? other(x) : null; if (who || seat) put(x, { kind: 'enter', who: who || seat, prop: null, ...(seat ? { early: 2.3 } : {}) }); }
  const named = (b) => findProps(b.line).filter((id) => PROPS[id].hand && (eat || !FOOD.has(id))), all = [...new Set(beats.flatMap(named))]; let kept = null;
  if (!acted('hold') && !acted('give')) for (const b of beats) { const id = named(b).find((p) => p !== 'phone' && PROPS[p].words.some((w) => new RegExp(`(이|이거|이건|요|여기|여기 이) ${w}`).test(b.line))); if (id && !kept) { kept = id; put(b, { kind: 'hold', who: b.who, prop: id }); } }
  if (!acted('give') && names.length > 1) for (const b of beats) if (GIVING.test(b.line)) { const id = named(b)[0] || kept || all.find((p) => FOOD.has(p)); if (id && id !== 'phone') { put(b, { kind: 'give', who: b.who, prop: id, during: true }); break; } }
}
/** 처음부터 손에 들고 있는 물건. 누가 "손에 그건 뭐야?" 하거나 숨길 수 없게 큰 것은 건네기 전부터 들고 있다 */
export function atHand(beats) {
  const out = {}, seen = new Set(); if (beats[0] && !beats[0].acts.some((a) => a.kind === 'ring')) for (const a of beats[0].acts) if (a.who && (a.kind === 'phone' || (a.kind === 'hold' && a.prop === 'phone'))) { out[a.who] = 'phone'; seen.add('phone'); }
  beats.forEach((b, i) => { for (const a of b.acts) if (['give', 'hold', 'drop'].includes(a.kind) && a.prop && a.who && !seen.has(a.prop)) { seen.add(a.prop); if (a.during && a.kind === 'hold') continue; if (a.fall && !out[a.who] && i < 4) { out[a.who] = a.prop; continue; } const said = beats.slice(0, i).some((x) => /손에|들고 (온|있|왔)|(그|이)(건|거|게) (뭐|뭔)|뒤에 (뭐|숨)/.test(x.line) || (x !== b && PROPS[a.prop].words.some((w) => x.line.includes(w)) && !FOOD.has(a.prop))); if ((said || (a.kind === 'give' && VISIBLE.includes(a.prop))) && !out[a.who]) out[a.who] = a.prop; } }); return out;
}
/** 처음 들어오는 사람은 그때까지 화면에 없다 */
export const lateOnes = (beats) => Object.fromEntries(beats.flatMap((b, i) => b.acts.filter((a) => a.kind === 'enter' && a.who).map((a) => [a.who, i])).reverse().filter(([w, i]) => !beats.slice(0, i).some((b) => b.who === w)));
/** 대본 → 촬영 계획. ai가 준 계획이 있으면 그 값을 먼저 쓰고 빠지거나 잘못된 것만 짐작으로 채운다 */
export function makePlan(text, ai = {}, before = null) {
  const s = readScript(text), opening = `${s.head} ${s.beats[0]?.before || ''}`, all = text, valid = (v, list) => (list.includes(v) ? v : null);
  const table = Object.entries(PLACES).map(([id, p]) => [id, [...p.words].sort((a, b) => b.length - a.length).map((w) => new RegExp(w === '집' ? '집(?!에|게)' : w))]);
  const score = (t, weight) => table.map(([id, words]) => [id, words.reduce((n, r) => n + (r.test(t) ? weight * r.source.length : 0), 0)]), sums = {}; // 장소 줄은 '회사 옥상'처럼 뒤에 나온 말이 진짜 장소다
  // 장소 줄의 첫 문장이 장소이고, 그 뒤 문장은 거기 놓인 물건이다
  const spot = s.head.split(/[.。]\s*/).find((t) => table.some(([, words]) => words.some((r) => r.test(t)))) || '';
  const tail = table.map(([id, words]) => [id, Math.max(0, ...words.map((r) => { const at = [...spot.matchAll(new RegExp(r.source, 'g'))].at(-1); return at ? 40 + (at.index + at[0].length) * 30 : 0; }))]);
  for (const [id, n] of [...tail, ...score(spot, 6), ...score(opening, 5), ...score(all, 1)]) sums[id] = (sums[id] || 0) + n; const top = Object.entries(sums).sort((a, b) => b[1] - a[1])[0];
  if (/늦은 오후|오후 늦/.test(s.head)) ai = { ...ai, time: 'day' }; const place = ai.custom ? null : valid(ai.place, Object.keys(PLACES)) || (top[1] ? top[0] : before?.place || 'cafe'), weather = valid(ai.weather, ['clear', 'rain', 'snow', 'fog', 'cloudy']) || first(WEATHER, all, 'clear'), time = valid(ai.time, ['dawn', 'day', 'evening', 'night']) || first(TIMES, s.head, null) || first(TIMES, opening, null) || (place && PLACES[place].night ? 'night' : first(TIMES, all, 'day'));
  // 말로만 나온 물건은 상 위에 있을 법한 곳에서만 놓는다. '치킨 회사'라고 했다고 책상에 치킨이 오르지는 않는다
  const shown = findProps([s.head, ...s.beats.flatMap((b) => [b.before, b.note]), s.after].join(' ')), eat = ['dining', 'living', 'cafe', 'tent', 'bar', 'restaurant', 'park', 'store', 'camping'].includes(place) || !place, spoken = [...new Set([...shown, ...findProps(s.beats.map((b) => b.line).join(' ')).filter((id) => eat || !FOOD.has(id))])];
  const props = [...new Set([...(Array.isArray(ai.props) ? ai.props : []), ...spoken])].filter((id) => PROPS[id]).slice(0, 8), names = s.people.slice(0, 4);
  const lines = s.beats.filter((b) => names.includes(b.who)); if (lines.length) imply(lines, names, eat); const beats = lines.map((b, i) => ({ ...b, id: ++serial, ...direct(b, ai.beats?.[i], names) }));
  // 혼자서 전화기를 들고 말하면 통화하는 것이다
  if (names.length === 1 && beats.some((b) => /나야|여보세요|엄마|아빠|야,/.test(b.line))) for (const b of beats) for (const a of b.acts) if (a.kind === 'hold' && a.prop === 'phone') a.kind = 'phone';
  // 침대가 있는 곳에서는 누워 있는 사람, 환자, 나이 든 사람 차례로 침대에 눕는다
  const beds = Object.keys(PLACES[place]?.marks || {}).filter((k) => PLACES[place].marks[k][3] === 'bed'), lying = beds.length && (names.find((n) => new RegExp(`${n}[^.。\\n]{0,18}(누워|누운|침대에|환자복|잠들)`).test(all)) || names.find((n) => /환자/.test(n)) || names.find((n) => /할머니|할아버지/.test(n))), spots = lying ? names.filter((n) => n !== lying) : null; if (lying) spots.splice('ABCD'.indexOf(beds[0]), 0, lying);
  const end = readActs(s.after, names, beats.at(-1)?.who);
  return { text, head: s.head, sure: !!spot && !ai.custom && !!place, guessed: spoken, title: s.title || ai.title || '', place, custom: ai.custom || null, set: ai.set || (place !== 'cockpit' && PLACES[place]?.in && /우주/.test(spot) ? { view: 'space' } : {}), season: ai.season || guessSeason(all) || 'auto', time, golden: time === 'day' && /늦은 오후|오후 늦|해가? ?(질|기우)|햇살이 (길|기울)/.test(`${s.head} ${opening}`), weather, spots, bare: place === 'dining' && /밥은? ?먹었|밥 먹었/.test(all) && !props.includes('meal'), up: names.filter((n) => beats[0]?.acts.some((a) => a.kind === 'sitdown' && a.who === n) || new RegExp(`${n}[^.。\n]{0,18}(서 ?있|서서|일어선 채|일어나 있)`).test(opening)), lamps: ai.lamps ?? !/불 꺼진|불을 끈|어둠 속|캄캄/.test(all), props, people: names, sexes: ai.sexes || {}, ages: ai.ages || {}, beats, end, after: s.after, late: lateOnes(beats), mood: ai.mood || {} };
}
