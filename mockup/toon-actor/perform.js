// 연기. 대사 하나를 구절로 나누고, 구절마다 표정, 눈길, 고갯짓, 손짓을 정해 시간표로 만든다.
//   const { say, listen } = await perform({ who, name, line, note, before, history, partner, seated, voice, tone, ask })
//   말하는 배우.play(say, { wait, toward }), 듣는 배우.play(listen, { wait, toward }). 시각은 목소리가 나오는 순간이 0초다
// ask(글)가 있으면 AI가 속뜻을 읽고 고른다(배우마다, 대사마다 따로 부른다). 없거나 실패하면 말투, 낱말, 실제 목소리 크기만으로 정한다.
// 근거는 docs/research/screen-acting-detail.md. 각도, 초, 세기 같은 숫자는 화면을 보고 정한 게임 설정이다

/** 표정 이름. 세기 1이 화면에서 또렷하게 읽히는 정도다 */
export const LOOK = {
  담담: { face: { browUp: 0.15 }, body: {} },
  미소: { face: { browSoft: 0.5, browAngry: 0.12, eyeFun: 0.38, eyeSmile: 0.36, mouthSmile: 1, smileL: 0.75, smileR: 0.75 }, body: { turn: 3, roll: 3 } },
  활짝: { face: { browUp: 0.15, browSoft: 0.6, browAngry: 0.1, eyeSmile: 0.7, mouthSmile: 0.9, mouthLaugh: 0.5, smileL: 0.6, smileR: 0.6 }, body: { turn: 5, pitch: -4, roll: 4, blush: 0.25 } },
  쓴웃음: { face: { browSad: 0.55, eyeSad: 0.3, smileL: 0.85, dull: 0.4 }, body: { pitch: 6, roll: 5 } },
  억지웃음: { face: { browSad: 0.7, eyeSad: 0.25, mouthSmile: 0.95 }, body: { roll: 4, blink: 1.8 } },
  비웃음: { face: { browUpL: 0.8, eyeAngry: 0.45, smileL: 0.95 }, body: { turn: -6, pitch: -6, roll: -5, blink: 0.4 } },
  걱정: { face: { browSad: 0.85, eyeOpen: 0.2, mouthSad: 0.35 }, body: { turn: 4, lean: 4, pitch: 3 } },
  슬픔: { face: { browSad: 1, eyeSad: 0.75, mouthSad: 0.65 }, body: { turn: -3, pitch: 9, wet: 0.8, blink: 0.6, shoulder: -0.6 }, quick: 0.8 },
  울먹: { face: { browSad: 1, eyeSad: 0.55, mouthSad: 0.7, lipPress: 0.45 }, body: { pitch: 4, wet: 1, shake: 0.75, breath: 2, blush: 0.4, blink: 0.2 } },
  오열: { face: { browSad: 1, eyeShut: 0.85, mouthSad: 1, mouthAngry: 0.25 }, body: { pitch: 15, lean: 5, wet: 1, tear: 1, shake: 1, breath: 2.6, shoulder: 0.8, blush: 0.6 } },
  놀람: { face: { browUp: 1, eyeWide: 1, eyeOpen: 0.35, mouthGasp: 0.6, o: 0.3 }, body: { turn: -4, pitch: -5, lean: -3, blink: 0, breath: 0.3, shoulder: 0.6 }, quick: 2.2 },
  충격: { face: { browUp: 0.7, browSad: 0.7, eyeWide: 1, mouthGasp: 0.5, dull: 0.3 }, body: { turn: -5, pitch: -2, lean: -4, blink: 0, dart: 0, breath: 0.1 }, quick: 2.4 },
  의심: { face: { browUpL: 1, browAngryR: 0.7, eyeAngry: 0.5, sadR: 0.4 }, body: { turn: -5, roll: -8, pitch: 4, lean: 3, blink: 0.2, dart: 0.2 } },
  짜증: { face: { browAngry: 0.75, eyeAngry: 0.4, mouthSad: 0.5, lipPress: 0.25 }, body: { turn: -7, roll: 6, pitch: -3, breath: 1.5 }, quick: 1.4 },
  분노: { face: { browAngry: 1, eyeAngry: 1, eyeOpen: 0.45, mouthAngry: 1 }, body: { turn: 7, pitch: 2, lean: 8, blink: 0, breath: 2, fist: 1, shoulder: 0.5, blush: 0.35 }, quick: 1.9 },
  누름: { face: { browAngry: 1, eyeAngry: 0.85, lipPress: 0.9, dull: 0.6 }, body: { pitch: 8, blink: 0, dart: 0, fist: 1, breath: 1.4 }, quick: 0.8 },
  냉담: { face: { browAngry: 0.8, eyeAngry: 0.75, dull: 0.8, lipPress: 0.4, mouthSad: 0.15 }, body: { turn: -8, pitch: 4, blink: 0.4, dart: 0.2 }, quick: 0.7 },
  겁: { face: { browSad: 1, eyeWide: 0.6, mouthSad: 0.5 }, body: { turn: -9, lean: -5, pitch: 4, shoulder: 1, shake: 0.6, breath: 2.3, blink: 0.4, dart: 2 }, quick: 1.5 },
  당황: { face: { browUp: 0.75, browSad: 0.5, eyeOpen: 0.4, smileR: 0.4 }, body: { turn: -6, pitch: -2, blink: 1.8, dart: 2, blush: 0.4 }, quick: 1.6 },
  수줍음: { face: { browSad: 0.45, browSoft: 0.4, eyeFun: 0.35, mouthSmile: 0.5, lipPress: 0.3 }, body: { turn: -9, pitch: 9, roll: -5, blush: 1, blink: 1.6, dart: 1.6 } },
  안도: { face: { browSoft: 0.8, browSad: 0.12, eyeSmile: 0.45, mouthSmile: 0.9, smileL: 0.4, smileR: 0.4 }, body: { pitch: 4, shoulder: -0.9, breath: 1.7 }, quick: 0.7 },
  지침: { face: { browSad: 0.45, eyeSad: 0.6, eyeShut: 0.2, dull: 0.7, mouthSad: 0.25 }, body: { pitch: 9, shoulder: -1, blink: 0.7 }, quick: 0.6 },
  결심: { face: { browAngry: 0.45, eyeOpen: 0.3, lipPress: 0.65 }, body: { turn: 5, pitch: 1, lean: 4, blink: 0.1, dart: 0 } },
  미안: { face: { browSad: 0.95, eyeSad: 0.5, lipPress: 0.4, mouthSad: 0.3 }, body: { turn: -4, pitch: 11, shoulder: -0.5, blink: 1.3 } },
  애원: { face: { browSad: 1, eyeOpen: 0.5, mouthSad: 0.35 }, body: { turn: 8, lean: 8, pitch: -3, wet: 0.8, breath: 1.7, blink: 0.2 }, quick: 1.2 },
  생각: { face: { browAngry: 0.2, browUpR: 0.4, lipPress: 0.4 }, body: { roll: 4, blink: 0.7 }, quick: 0.8 },
  호기심: { face: { browUp: 0.7, eyeOpen: 0.4, mouthSmile: 0.3 }, body: { turn: 6, roll: 6, lean: 5 } },
};
const HEAD = ['끄덕', '젓기', '갸웃', '숙임', '듦', '내밀기', '물러남', '멈춤'], GAZE = ['상대', '아래', '옆', '위', '먼곳', '손'], HAND = ['펴보이기', '강조', '가슴', '막기', '가리키기', '으쓱', '모으기', '목', '입', '이마', '눈물닦기', '내젓기', '주먹', '손내밀기', '내려치기', '팔짱', '손맞잡기', '턱', '머리쓸기', '손들기'];

/** 말투마다 한 대사를 어떻게 끌고 가는지. think 말하기 직전, line 구절 차례대로(처음, 가운데, 끝), after 말한 뒤 차례대로, ear 듣는 사람(말하는 동안, 다 듣고 나서) */
const ARC = {
  plain: { think: ['담담', 0.8], line: [['담담', 1], ['미소', 0.45], ['담담', 1.2]], after: [['미소', 0.4]], ear: [['담담', 1], ['미소', 0.4]], hands: 0.45, away: 0.3 },
  low: { think: ['걱정', 0.6, '아래'], line: [['걱정', 0.7, '아래'], ['생각', 0.9, '옆'], ['미안', 0.7, '상대']], after: [['미안', 0.7, '아래'], ['걱정', 0.6, '상대']], ear: [['걱정', 0.6], ['걱정', 0.95]], hands: 0.25, away: 0.7, own: ['손맞잡기', '목', '머리쓸기'] },
  bright: { think: ['결심', 0.6], line: [['호기심', 0.9], ['미소', 0.8], ['결심', 0.8]], after: [['미소', 0.7]], ear: [['호기심', 0.6], ['미소', 0.6]], hands: 0.8, away: 0.1 },
  truly: { think: ['미소', 0.6], line: [['미소', 0.8], ['걱정', 0.35], ['미소', 1.1]], after: [['미소', 1.1], ['안도', 0.7]], ear: [['걱정', 0.4], ['미소', 0.8]], hands: 0.4, away: 0.15, own: ['펴보이기', '가슴'] },
  happy: { think: ['활짝', 0.7], line: [['놀람', 0.45], ['미소', 1.15], ['활짝', 1.1]], after: [['활짝', 1.1], ['미소', 1]], ear: [['호기심', 0.8], ['활짝', 0.8]], hands: 0.9, away: 0.05, own: ['펴보이기', '강조', '모으기'], bounce: 1 },
  mask: { think: ['슬픔', 0.7, '아래'], line: [['억지웃음', 1], ['억지웃음', 0.8, '옆'], ['억지웃음', 1.1, '상대']], after: [['억지웃음', 0.8, '상대'], ['슬픔', 0.75, '아래']], ear: [['걱정', 0.6], ['걱정', 1]], hands: 0.35, away: 0.45, own: ['내젓기', '목'] },
  hold: { think: ['울먹', 0.8, '위'], line: [['울먹', 0.9, '상대'], ['울먹', 1.1, '아래'], ['울먹', 1.15, '상대']], after: [['울먹', 1.2, '옆'], ['슬픔', 1.1, '아래']], ear: [['걱정', 0.8], ['슬픔', 0.7]], hands: 0.35, away: 0.6, own: ['입', '가슴'], gulp: 1 },
  cry: { think: ['슬픔', 1.1, '아래'], line: [['울먹', 1.2], ['오열', 0.75, '아래'], ['오열', 0.95, '아래']], after: [['오열', 1.15, '아래'], ['울먹', 1.1, '아래']], ear: [['걱정', 1], ['슬픔', 0.9]], hands: 0.5, away: 0.5, own: ['눈물닦기', '입', '가슴'], sob: 1 },
  angry: { think: ['누름', 0.9], line: [['분노', 0.8], ['분노', 1.05], ['분노', 1.2]], after: [['분노', 1, '상대'], ['누름', 1, '옆']], ear: [['놀람', 0.85], ['겁', 0.9]], hands: 1, away: 0, own: ['내려치기', '강조', '주먹'] },
  swallow: { think: ['누름', 0.8, '아래'], line: [['누름', 0.9, '상대'], ['냉담', 1, '상대'], ['누름', 1.1, '상대']], after: [['누름', 1.1, '상대'], ['냉담', 1, '옆']], ear: [['걱정', 0.7], ['당황', 0.8]], hands: 0.2, away: 0.15, own: ['팔짱', '주먹'], gulp: 1 },
  alive: { think: ['충격', 0.9], line: [['놀람', 1.05], ['충격', 0.9], ['놀람', 0.9]], after: [['충격', 0.8], ['걱정', 0.8]], ear: [['걱정', 0.6], ['걱정', 0.8]], hands: 0.55, away: 0, own: ['입', '펴보이기', '가슴'] },
  lie: { think: ['당황', 0.9, '옆'], line: [['당황', 0.9, '상대'], ['억지웃음', 0.9, '옆'], ['당황', 0.8, '상대']], after: [['억지웃음', 0.8, '상대'], ['당황', 0.8, '아래']], ear: [['의심', 0.6], ['의심', 1]], hands: 0.75, away: 0.75, own: ['목', '내젓기', '머리쓸기', '으쓱'], gulp: 1 },
  doubt: { think: ['생각', 0.8, '옆'], line: [['의심', 0.7], ['생각', 0.9, '옆'], ['의심', 1.15, '상대']], after: [['의심', 1.15, '상대']], ear: [['당황', 0.5], ['당황', 0.9]], hands: 0.3, away: 0.25, own: ['턱', '팔짱', '펴보이기'] },
  flutter: { think: ['수줍음', 0.8, '아래'], line: [['수줍음', 0.8, '아래'], ['수줍음', 1, '옆'], ['미소', 0.9, '상대']], after: [['수줍음', 1.1, '아래'], ['미소', 0.8, '상대']], ear: [['호기심', 0.6], ['수줍음', 0.7]], hands: 0.4, away: 0.7, own: ['손맞잡기', '머리쓸기', '목'] },
};
/** 낱말에서 바로 나오는 몸짓. [낱말, 고갯짓, 손짓, 표정] */
const WORDS = [
  [/^(아니|아냐|안 ?돼|싫|됐어|말도|절대|못 ?(해|가)|없어)/, '젓기', '내젓기'], [/^(미안|죄송|잘못했)/, '숙임', null, '미안'], [/^(고마|감사)/, '숙임', '가슴', '안도'], [/^(네[.,!]?$|예[.,!]?$|응[.,!]?$|그래[.,!]?$|맞아|그럼)/, '끄덕'], [/^(안녕|반갑|처음 ?뵙)/, '숙임', null, '미소'],
  [/^(몰라|모르|글쎄|어떡|어쩌|어쩔)/, '갸웃', '으쓱'], [/^(제발|부탁)/, '내밀기', '모으기', '애원'], [/^(잠깐|기다려|그만|멈춰|가만)/, '멈춤', '막기'], [/^(나가|꺼져|저기|저거|저 ?사람|당장)/, '내밀기', '가리키기'], [/^(나[는도만]?$|나야|내가|저는|제가|나한테|내 )/, null, '가슴'], [/^(너|네가|니가|당신|자네|선배|넌)/, '내밀기', '펴보이기'], [/^(정말|진짜|꼭|분명|확실)/, '끄덕', '강조'], [/^(왜|뭐|무슨|어떻게|어디|누구|언제)/, '갸웃', '펴보이기'],
];

/** 듣는 사람이 방금과 똑같은 표정이면 대신 쓸 표정. 말투마다 다르다 */
const EAR = { plain: ['호기심', '담담', '생각'], low: ['담담', '생각', '미안'], bright: ['미소', '담담', '호기심'], truly: ['안도', '생각', '미소'], happy: ['미소', '활짝', '쓴웃음'], mask: ['의심', '생각', '슬픔'], hold: ['슬픔', '미안', '담담'], cry: ['미안', '슬픔', '당황'], angry: ['누름', '당황', '냉담'], swallow: ['의심', '당황', '누름'], alive: ['놀람', '충격', '의심'], lie: ['의심', '냉담', '생각'], doubt: ['당황', '억지웃음', '냉담'], flutter: ['호기심', '미소', '당황'] };
/** 말투마다 표정의 세기. 장면이 처음부터 끝까지 똑같이 세면 쌓이는 맛이 없어서, 터지는 대사를 위해 나머지를 낮춘다 */
const HEAT = { cry: 1.1, angry: 1.08, hold: 1, alive: 1, swallow: 0.95, happy: 1, truly: 1.08, mask: 1 };
/** 대사 앞 괄호 지시가 얼굴의 주인이다. [찾는 말, 쓸 수 있는 표정(앞이 기본), 말한 뒤 표정]. 위에서부터 먼저 맞는 것을 쓴다 */
const FEEL = [
  [/(울|눈물).*웃|웃.*(울|눈물)/, ['안도', '울먹', '쓴웃음', '미소']], [/웃음을? ?참|웃음기/, ['미소', '수줍음', '억지웃음']], [/손을? ?내저|손사래/, ['쓴웃음', '수줍음', '억지웃음']], [/쓴웃음|씁쓸|허탈/, ['쓴웃음', '지침', '슬픔']], [/억지|애써 ?웃/, ['억지웃음', '쓴웃음', '슬픔']], [/비웃|빈정|비꼬|코웃음|비아냥|이죽/, ['비웃음', '냉담', '의심']],
  [/이를 ?악|화를 ?(참|누르|삼)|노려|분을/, ['누름', '분노', '냉담']], [/소리|외치|외친|버럭|고함|악을|성을|화가|화를|화난|발끈|욱하/, ['분노', '누름', '짜증']], [/차갑|차가|냉정|싸늘|쌀쌀|단호|무뚝뚝|딱딱|매섭/, ['냉담', '누름', '비웃음', '결심']], [/짜증|투덜|귀찮|퉁명/, ['짜증', '냉담', '비웃음', '누름']],
  [/활짝|환하|환히|신나|신이|기뻐|기쁘|크게 ?웃|깔깔|들떠|벅차/, ['활짝', '미소', '놀람', '안도']], [/울먹|울컥|울며|울음|눈물|흐느|목이 ?메|북받/, ['울먹', '슬픔', '오열', '애원', '미안']], [/다정|따뜻|부드럽|상냥|인자|토닥|살갑|달래/, ['미소', '안도', '활짝']], [/수줍|부끄|쑥스|설레|얼굴을 ?붉/, ['수줍음', '미소', '활짝']],
  [/웃|미소|반갑|장난|농담|능청|너스레/, ['미소', '활짝', '안도', '수줍음', '쓴웃음']], [/놀라|깜짝|화들짝|놀란/, ['놀람', '충격', '당황', '겁']], [/둘러대|얼버무|당황|허둥|더듬|머쓱/, ['당황', '억지웃음', '수줍음', '놀람', '미안']], [/떠보|의심|못 ?믿|캐묻|수상|갸웃/, ['의심', '호기심', '생각']], [/무섭|무서|겁|두려|떨며|떨리/, ['겁', '당황', '울먹']],
  [/애원|간절|매달|빌며/, ['애원', '울먹', '미안']], [/미안|머뭇|망설/, ['미안', '걱정', '생각']], [/한숨|지친|힘없|맥없/, ['지침', '쓴웃음', '슬픔']], [/비장|결심|힘주|또박/, ['결심', '누름', '담담']], [/담담|침착|덤덤|태연/, ['담담', '생각', '결심', '냉담']], [/슬프|슬픈|쓸쓸/, ['슬픔', '울먹', '쓴웃음']],
];
const feel = (note) => FEEL.find(([re]) => re.test(note))?.[1] || null, SAD = ['울먹', '오열', '슬픔', '애원', '미안'];
/** 괄호 지시가 말투와 어긋나면 몸짓도 지시 쪽 말투를 따른다. 소리치라는데 눈썹이 올라가면 놀란 얼굴이 된다 */
const BENT = { 분노: ['angry', 'alive', 'cry'], 누름: ['swallow', 'angry'], 냉담: ['swallow', 'doubt'], 짜증: ['angry', 'swallow'], 비웃음: ['doubt', 'swallow'], 활짝: ['happy', 'bright'], 미소: ['truly', 'happy', 'bright', 'flutter', 'plain'], 수줍음: ['flutter'], 놀람: ['alive'], 당황: ['lie', 'alive'], 의심: ['doubt'], 겁: ['alive', 'hold'], 울먹: ['hold', 'cry'], 안도: ['truly', 'hold', 'cry'], 쓴웃음: ['mask', 'low'], 억지웃음: ['mask', 'lie'], 결심: ['bright', 'swallow', 'plain'] };
const bent = (note, tone) => { const list = BENT[feel(note)?.[0]]; return !list || list.includes(tone) ? tone : list[0]; };
const shouts = (tone, line, note) => (/소리(를? ?지|친|치|쳐)|외치|외친|버럭|고함|악을/.test(note) ? 1 : tone === 'angry' ? (/!/.test(line) ? 0.85 : 0.35) : tone === 'alive' && /!/.test(line) ? 0.45 : tone === 'happy' && /!/.test(line) ? 0.3 : 0);
const weeps = (tone, note) => (/참|삼키|누르/.test(note) || tone === 'hold' ? 0.5 : tone === 'cry' || /울|눈물|흐느/.test(note) ? 1 : 0);

/** 괄호 지시가 없어도 말뜻이 차가운 대사. 힘 있는 말투의 밝은 얼굴로 하면 뜻과 반대가 된다 */
const COLD = /영장|체포|손 ?들어|꼼짝 ?마|못 ?믿겠으면|다 ?말했|자수|끝났어|도망/, cold = (line, tone) => (['plain', 'bright', 'doubt', 'swallow'].includes(tone) && COLD.test(line) ? ['냉담', '결심', '누름', '의심', '비웃음', '분노'] : null);
/** 뜻밖의 말을 듣고 되묻는 대사. 무슨 지시가 붙었든 첫마디는 놀란 얼굴이 먼저다 */
const struckBy = (line, tone) => !['doubt', 'angry', 'swallow'].includes(tone) && (/^[….\s]*(네|예|뭐|어|응|진짜요?|정말요?|뭐라고요?|저요|제가요)\?/.test(line) || /^[….\s]*[일이삼사오육칠팔구십몇] ?(년|달|개|번|명|억|만 ?원)이?나?\?/.test(line));

const letters = (s) => s.replace(/[^가-힣a-z0-9]/gi, '').length || 1;
/** 대사를 숨 쉬는 구절로 나눈다. 쉼표나 마침표에서 자르고, 너무 길면 띄어쓰기에서 한 번 더 자른다 */
export function phrases(line) {
  const words = line.replace(/\([^)]*\)/g, ' ').split(/\s+/).filter((w) => /[가-힣a-z0-9]/i.test(w)), out = []; let now = [];
  words.forEach((w, i) => { now.push(i); const n = now.reduce((a, k) => a + letters(words[k]), 0), left = words.slice(i + 1).reduce((a, x) => a + letters(x), 0); if (/[.,?!…~]["'”’]?$/.test(w) || (n >= 9 && left >= 4)) { out.push(now); now = []; } }); if (now.length) out.push(now);
  // "아," 같은 한 글자 구절도 연기의 마디라서 남긴다
  return { words, parts: out.map((ids) => ({ from: ids[0], to: ids[ids.length - 1], text: ids.map((i) => words[i]).join(' ') })) };
}
/** 목소리의 시간표를 낱말마다 나눈다. 목소리가 없으면 읽는 빠르기로 어림한다 */
function clock(words, voice) {
  const flat = []; for (const w of voice?.words || []) { const list = w.text.split(/\s+/).filter((x) => /[가-힣a-z0-9]/i.test(x)), sum = list.reduce((a, x) => a + letters(x), 0); let t = w.from; for (const x of list) { const to = t + ((w.to - w.from) * letters(x)) / sum; flat.push({ from: t, to, push: w.push }); t = to; } }
  if (flat.length === words.length) return flat; const secs = voice?.secs, total = words.reduce((a, w) => a + letters(w), 0), one = secs ? (secs * 0.92) / total : 0.17; let t = 0.05; return words.map((w) => { const from = t; t += letters(w) * one; const to = t; if (!secs && /[.?!…,]$/.test(w)) t += 0.25; return { from, to }; });
}
const loudAt = (voice, a, b) => { if (!voice?.loud) return 0.6; let m = 0; for (let i = Math.floor(a * 30); i <= b * 30; i++) m = Math.max(m, voice.loud[i] || 0); return m; };
/** 늘 같은 대사는 같은 연기가 나오게 하되, 대사마다 다르게 고른다 */
function dice(text) { let s = [...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 11); return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

/** 표정 이름과 세기를 배우에게 줄 모양으로 바꾼다. lift는 구절마다 고개 각도를 조금씩 달리하는 몫 */
function base([name, power = 1], lift = {}) { const L = LOOK[name] || LOOK.담담, p = Math.min(1.25, Math.max(0.2, power)), face = {}, body = {}; for (const k in L.face) face[k] = Math.min(1, L.face[k] * p); for (const k in L.body) body[k] = ['blink', 'dart', 'breath'].includes(k) ? 1 + (L.body[k] - 1) * Math.min(1, p) : k === 'tear' ? 1 : L.body[k] * p; for (const k in lift) body[k] = (body[k] || 0) + lift[k]; return { look: name, face, body, quick: L.quick }; }
/** 고갯짓을 짧은 움직임으로 바꾼다 */
function nod(kind, size = 1) {
  return { 끄덕: [{ k: 'pitch', by: 9 * size, secs: 0.42 }, { k: 'pitch', by: 5 * size, secs: 0.4, late: 0.4 }], 젓기: [{ k: 'yaw', by: 10 * size, secs: 0.85, turns: 2 }], 갸웃: [{ k: 'roll', by: 8 * size, secs: 1.1 }], 숙임: [{ k: 'pitch', by: 15 * size, secs: 1.1 }, { k: 'lean', by: 9 * size, secs: 1.2 }], 듦: [{ k: 'pitch', by: -8 * size, secs: 0.8 }], 내밀기: [{ k: 'lean', by: 9 * size, secs: 0.9 }, { k: 'pitch', by: -3 * size, secs: 0.7 }], 물러남: [{ k: 'lean', by: -8 * size, secs: 1.1 }, { k: 'pitch', by: -4 * size, secs: 0.8 }], 멈춤: [] }[kind] || [];
}

/** AI 없이 정하는 연기. choice가 있으면 AI가 고른 것을 그 자리에 쓴다 */
export function improvise({ line, voice, tone = 'plain', seated = false, note = '', next = '' }, choice = null) {
  tone = bent(note || choice?.note || '', tone); const arc = ARC[tone] || ARC.plain, { words, parts } = phrases(line); if (!parts.length) return { say: { marks: [], secs: 1 }, listen: { marks: [], secs: 1 }, think: '' }; const time = clock(words, voice), r = dice(line + tone), end = voice?.secs || time[time.length - 1].to + 0.1, S = [], L = [], add = (list, at, m) => list.push({ at: +at.toFixed(2), ...m });
  if (choice?.parts && !choice.parts.some((p) => p?.hand) && letters(line) > 5) { const at = choice.parts.reduce((a, p, i) => ((p?.look[1] || 0) >= (choice.parts[a]?.look[1] || 0) ? i : a), 0), word = WORDS.find(([re]) => re.test(parts[at]?.text || ''))?.[2], own = arc.own || ['펴보이기', '강조']; choice = { ...choice, parts: choice.parts.map((p, i) => (i === at && p ? { ...p, hand: word || own[Math.floor(r() * own.length)] } : p)) }; } // AI가 손을 안 쓰면 가장 센 구절에 하나 넣는다
  note = note || choice?.note || ''; const shout = shouts(tone, line, note), mood = feel(note) || cold(line, tone), struck = struckBy(line, tone), sad = mood ? mood.some((x) => ['울먹', '오열'].includes(x)) : ['hold', 'cry', 'low', 'mask'].includes(tone), glad = mood && ['활짝', '미소', '안도', '수줍음'].includes(mood[0]), startled = struck || mood?.[0] === '놀람' || /당황|깜짝/.test(note) && /!/.test(line), hello = !mood && /(^|[!,.] ?)(저 |나 |제가 )?(어서 ?오|다녀왔|왔어|오랜만|안녕|반가)|왔어요?[.!]?$/.test(line.trim()) && letters(line) < 14 && ['plain', 'bright', 'truly', 'happy', 'low'].includes(tone), told = choice?.parts ? [...choice.parts, ...(choice.after || []).map((look) => ({ look }))].some((p) => SAD.slice(0, 3).includes(p?.look?.[0])) : true, weep = !sad || !(told || /울|눈물|흐느/.test(note)) ? 0 : weeps(tone, note), /* 괄호 지시와 다른 표정은 지시 쪽으로 돌린다. 농담이나 차가운 말에 눈물이 나지 않게 한다 */ keep = (x, i = 0) => (!x ? x : hello && ['쓴웃음', '억지웃음', '담담', '걱정', '슬픔', '울먹', '미안', '지침', '애원'].includes(x[0]) ? ['미소', 0.9, x[2], x[3], x[4]] : !mood ? (!sad && ['울먹', '오열', '슬픔', '애원'].includes(x[0]) ? /* 지시도 없고 울 말투도 아닌데 우는 얼굴이면 말투의 얼굴로 돌린다 */ [arc.line[2][0], Math.max(0.8, x[1] || 1), x[2], x[3], x[4]] : ['truly', 'happy', 'flutter'].includes(tone) && ['분노', '누름', '짜증', '냉담', '비웃음'].includes(x[0]) ? [arc.line[i % 2 ? 0 : 2][0], 0.9, x[2], x[3], x[4]] : x) : mood.includes(x[0]) ? x : [mood[i % 2 && !/웃|차갑|차가/.test(note) ? 1 : 0], Math.max(0.9, x[1] || 1), x[2], x[3], x[4]]), heat = Math.max(HEAT[tone] || 0.92, shout > 0.8 ? 1.15 : 0), pose = (x, lift) => base([x[0], (x[1] || 1) * heat], lift);
  if (choice?.parts) { // 손짓은 한 대사에 하나, 긴 대사에만 둘. 나머지 동안 손은 쉰다
    const with1 = choice.parts.map((p, i) => [i, p?.hand ? p.look[1] : -1]).filter((x) => x[1] >= 0).sort((a, b) => b[1] - a[1]).slice(0, parts.length > 3 ? 2 : 1).map((x) => x[0]); choice = { ...choice, parts: choice.parts.map((p, i) => (p?.hand && !with1.includes(i) ? { ...p, hand: null } : p)) };
  }
  const strong = { angry: 1.3, happy: 1.15, bright: 1.1, alive: 1, cry: 0.9, low: 0.6, swallow: 0.45, hold: 0.55, truly: 0.75 }[tone] || 0.85; let lastHand = -9, lastHandName = '', veil = null;

  // 말하기 직전: 할 말을 떠올리느라 눈이 먼저 떠났다가 돌아온다
  const wide = ['놀람', ['alive', 'hold', 'cry', 'happy'].includes(tone) ? 1.2 : 0.95, '상대'], T = startled ? wide : keep(choice?.think || arc.think); add(S, -0.75, { ...pose(T, { pitch: 1 }), gaze: startled ? '상대' : T[2] || (r() < arc.away + 0.25 ? '옆' : '상대'), move: nod(choice?.think?.[3]) });
  parts.forEach((p, i) => {
    const a = time[p.from].from, b = time[p.to].to, n = parts.length, c = choice?.parts?.[i], slot = n === 1 ? 2 : i === 0 ? 0 : i === n - 1 ? 2 : 1, own = c?.look || arc.line[slot], text = p.text, hit = WORDS.find(([re]) => re.test(text)) || [], ask = /\?["'”’]?$/.test(text), trail = /(…|\.\.\.)$/.test(text), shout = /!$/.test(text);
    // 목소리가 억양을 올려 힘준 낱말(push), 없으면 가장 큰 낱말이 힘주는 자리다. 고갯짓과 손짓은 그 순간에 맞춘다
    const weigh = (k) => loudAt(voice, time[k].from, time[k].to) * (time[k].push ? 4 : 1) * (c?.stress && words[k].includes(c.stress) ? 3 : 1); let stress = p.from; for (let k = p.from; k <= p.to; k++) if (weigh(k) > weigh(stress)) stress = k; const peak = time[stress].from + Math.min(0.14, (time[stress].to - time[stress].from) * 0.4);
    const side = i % 2 ? -1 : 1, look = startled && !i && (struck || n > 1) ? wide : keep(!c && hit[3] && !mood ? [hit[3], own[1], own[2]] : own, i), gaze = startled && !i ? '상대' : look[2] || (ask || i === n - 1 ? '상대' : r() < arc.away ? (r() < 0.5 ? '옆' : '아래') : '상대');
    add(S, a - 0.16, { ...pose(look, { yaw: side * (1.5 + r() * 2.5), roll: side * (1 + r() * 2.5) * (n > 1 ? 1 : 0.5) }), gaze });
    if (gaze !== '상대' && b - a > 0.9 && !trail) add(S, a + (b - a) * 0.62, { gaze: '상대' }); // 딴 데를 보며 말을 꺼내도 끝에는 상대를 확인한다
    const said = c ? c.head : hit[1], head = startled && !i ? '물러남' : said, move = []; /* 놀란 순간에는 눈을 뜬 채 몸이 먼저 물러난다. 고개부터 숙이면 눈을 감은 얼굴이 된다 */ if (head && head !== '멈춤') move.push(...nod(head, 0.75 + strong * 0.3)); else if (head !== '멈춤') move.push({ k: 'pitch', by: (4 + 3.5 * strong) * (shout ? 1.3 : 1), secs: 0.36 }); move.push({ k: tone === 'angry' || tone === 'swallow' ? 'browAngry' : 'browUp', by: 0.35 * strong, secs: 0.45 });
    if (head === '젓기') add(S, a, { move }); else add(S, peak - 0.12, { move });
    if (ask) add(S, Math.max(a, time[p.to].from), { move: [{ k: 'browUp', by: 0.55, secs: 1.1 }, { k: 'pitch', by: -4, secs: 1 }, { k: 'lean', by: 4, secs: 1.2 }] });
    if (trail) add(S, b - 0.05, { gaze: '아래', move: [{ k: 'pitch', by: 5, secs: 1.4 }] });
    // 손짓은 구절마다 다 하지 않는다. 손이 돌아올 틈을 두고, 같은 손짓을 잇달아 쓰지 않는다
    let hand = c ? c.hand : null; if (!c && a - lastHand > 1.1 && r() < arc.hands * (hit[2] ? 1.5 : 1)) { const own2 = (arc.own || ['펴보이기', '강조']).filter((h) => h !== lastHandName); hand = hit[2] && r() < 0.75 ? hit[2] : own2[Math.floor(r() * own2.length)]; }
    if (hand === '가리키기' && !/저기|저거|저 ?(사람|놈|자식|문)|나가|당장|(^|\s)(이거|이게)(?=[ ,.!?]|$)/.test(text) && !(tone === 'angry' && /너|네가|니가|당신/.test(text))) hand = tone === 'angry' ? '내려치기' : '펴보이기'; if (hand === '눈물닦기' && !weep) hand = null; if (hello && ['목', '머리쓸기', '가슴', '손맞잡기', '턱', '팔짱'].includes(hand)) hand = null; if (['입', '이마', '목', '머리쓸기'].includes(hand) && (glad || ['미소', '활짝', '안도', '비웃음'].includes(look[0]))) hand = null; /* 웃는 얼굴을 손으로 가리지 않는다 */ if (['입', '이마', '눈물닦기'].includes(hand)) { veil = hand; hand = null; } // 얼굴을 가리는 손은 말이 끝난 뒤에만 간다
    if (hand) { const long = ['목', '가슴', '모으기', '주먹', '팔짱', '손맞잡기', '턱'].includes(hand); add(S, Math.max(-0.5, peak - 0.42), { hand: { name: hand, stroke: 0.42, secs: ['입', '이마', '눈물닦기'].includes(hand) ? Math.min(1.3, Math.max(0.8, b - peak + 0.3)) : long ? Math.min(2.6, Math.max(1.2, b - peak + 0.5)) : Math.max(0.7, Math.min(1.3, b - peak + 0.2)), size: strong, side: hand === '강조' && r() < 0.3 ? 'left' : 'right' } }); lastHand = peak + 0.5; lastHandName = hand; }
  });
  if (arc.bounce) for (let t = 0.3; t < end; t += 0.62) add(S, t, { move: [{ k: 'shoulder', by: 0.35, secs: 0.3 }] });
  if (arc.sob || choice?.after?.some((x) => x[0] === '오열')) for (const t of [0.15, 0.62, 1.05, 1.9, 2.3]) add(S, end + t, { move: [{ k: 'shoulder', by: 1.1, secs: 0.34 }, { k: 'lean', by: 3, secs: 0.4 }, { k: 'pitch', by: -3, secs: 0.3 }] });
  // 말이 끝난 뒤: 바로 풀리지 않는다. 상대가 어떻게 받는지 보고, 그다음에 속마음이 남는다
  const after = (choice?.after?.length ? choice.after : arc.after).map((x, i) => (i === 0 || (!sad && SAD.includes(x[0])) ? keep(x, i) : x)); /* 다음 대사가 이 얼굴을 두고 말하면(왜 웃고 있어요?) 그 얼굴로 남는다 */ const seen = /웃(고 ?있|어요|냐|니|지|는 거|음이)/.test(next) && !/(안|못) ?웃|웃지 ?마/.test(next) ? '미소' : /(울(고 ?있|어요|지|냐|니)|우는 거|눈물)/.test(next) ? '울먹' : null; if (struck && sad && /정말|진짜/.test(line)) after.splice(0, after.length, ['울먹', 0.9, '상대'], ['활짝', 0.9, '상대']); /* 믿기지 않는 좋은 소식이다. 울컥했다가 웃음이 번진다 */ if (seen) after.splice(0, after.length, [seen, 1, '상대'], [seen === '미소' ? '억지웃음' : '울먹', 0.95, '상대']); if (veil) add(S, end + 0.5, { hand: { name: veil, stroke: 0.45, secs: 1.0, size: 0.8, side: 'right' } }); after.forEach((x, i) => { const at = end + (i ? 1.05 + 1.1 * (i - 1) + r() * 0.3 : 0.12); add(S, at, { ...pose(x), gaze: x[2] || '상대', move: nod(x[3]), ...(i === after.length - 1 && arc.gulp && { gulp: 1 }) }); if (x[4] && !(glad && ['입', '이마', '목', '머리쓸기', '눈물닦기'].includes(x[4]))) add(S, at + 0.1, { hand: { name: x[4], stroke: 0.45, secs: 1.5, size: 0.8, side: 'right' } }); });

  // 몸 상태는 표정과 따로 보인다. 숨이 차면 어깨와 가슴이 들썩이고, 떨면 고개와 손끝이 떨린다
  const pant = /숨(을|이|도)? ?(헐|몰|차|찬|가쁘|고르)|헐떡|헉헉|뛰어|달려/.test(note), quake = /(떨|덜덜|벌벌)/.test(note) && !/떨어/.test(note);
  if (pant || quake) for (const m of S) if (m.body) m.body = { ...m.body, ...(pant && { breath: 3.2, shoulder: (m.body.shoulder || 0) + 0.25 }), ...(quake && { shake: 1.5, fist: 0.7, breath: Math.max(2, m.body.breath || 1), shoulder: (m.body.shoulder || 0) + 0.5 }) };
  if (pant) for (let t = -0.7; t < end + 2.6; t += 0.52) add(S, t, { move: [{ k: 'shoulder', by: 1 - Math.max(0, t) / (end + 4) , secs: 0.46 }, { k: 'lean', by: 3.2, secs: 0.46 }, { k: 'pitch', by: -3, secs: 0.4 }, ...(t < -0.1 || t > end ? [{ k: 'a', by: 0.32, secs: 0.42 }] : [])] });

  // 듣는 사람: 말뜻이 들리는 순간에 반응한다. 말이 시작되자마자 표정이 바뀌면 미리 아는 것처럼 보인다
  const warm = /감사|고마/.test(line), ear = choice?.ear?.length ? choice.ear.map((x) => (warm && ['걱정', '슬픔', '당황', '미안', '생각'].includes(x.look[0]) ? { ...x, look: ['미소', 1, ...x.look.slice(2)] } : ['cry', 'hold', 'truly', 'lie'].includes(tone) && ['냉담', '누름', '비웃음', '짜증', '의심', '분노'].slice(tone === 'lie' ? 5 : 0).concat('냉담').includes(x.look[0]) && !/거짓|연기/.test(line) ? { ...x, look: [tone === 'lie' ? '쓴웃음' : '걱정', 1, x.look[2], x.look[3], null] } : x)) : null; /* 울거나 진심을 말하는 사람을 노려보지 않는다 */ /* 고맙다는 말은 근심이 아니라 따뜻한 얼굴로 받는다 */ add(L, -0.05, { gaze: '상대', blink: 1 });
  if (ear && end > 1.8) add(L, 0.35, pose([arc.ear[0][0], arc.ear[0][1] * 0.8])); /* 반응할 낱말이 늦게 나와도 앞 대사의 얼굴로 굳어 있지 않는다 */
  if (ear) ear.forEach((x, i) => { const k = x.word ? words.findIndex((w) => w.includes(x.word)) : -1, at = k >= 0 ? time[k].to + 0.16 : x.end ? end + 0.12 : 0.3 + (end * i) / ear.length; add(L, at, { ...pose(x.look), gaze: x.look[2] || '상대', move: nod(x.look[3]) }); if (x.look[4]) add(L, at + 0.1, { hand: { name: x.look[4], stroke: 0.45, secs: ['팔짱', '손맞잡기', '턱'].includes(x.look[4]) ? 3.2 : 1.3, size: 0.8, side: 'right' } }); });
  else {
    add(L, Math.min(0.32, end * 0.4), { ...pose(arc.ear[0], { roll: (r() - 0.5) * 7 }) }); const soft = ['plain', 'truly', 'low', 'happy', 'bright', 'flutter'].includes(tone);
    parts.slice(0, -1).forEach((p) => { if (soft && time[p.to].to > 0.8 && r() < 0.7) add(L, time[p.to].to + 0.12, { move: [{ k: 'pitch', by: 6, secs: 0.45 }] }); else if (!soft && r() < 0.6) add(L, time[p.to].to + 0.1, { blink: 1, move: [{ k: 'browUp', by: 0.35, secs: 0.5 }] }); });
    add(L, Math.max(0.5, end - 0.12), { ...pose(arc.ear[1], { roll: (r() - 0.5) * 6 }), ...(arc.ear[1][0] === '당황' || tone === 'swallow' ? { gulp: 1 } : {}) }); if (['angry', 'alive'].includes(tone)) add(L, 0.12, { move: nod('물러남', tone === 'angry' ? 1 : 0.5), blink: 1 }); if (/\?["'”’]?$/.test(line.trim())) add(L, end + 0.35, { gaze: r() < 0.5 ? '옆' : '아래' }, 0);
  }
  // 듣는 사람도 손과 몸으로 듣는다. 경계하면 팔짱을 끼고, 마음이 쓰이면 두 손을 맞잡는다
  if (!L.some((m) => m.hand)) { const f = ear ? ear.map((x) => x.look[0]) : arc.ear.map((x) => x[0]), hand = f.some((x) => ['의심', '냉담', '짜증', '누름', '비웃음'].includes(x)) ? '팔짱' : f.some((x) => ['걱정', '겁', '당황', '미안', '슬픔', '울먹', '수줍음', '애원'].includes(x)) ? '손맞잡기' : null; if (hand && r() < 0.35) add(L, Math.min(0.7, end * 0.4), { hand: { name: hand, stroke: 0.6, secs: Math.min(4.5, end + 0.8), size: 0.8, side: 'right' } }); }
  if (/손 ?(을 |을)?(들어|들고|올려)|꼼짝 ?마|움직이지 ?마|쏜다/.test(line)) { L.forEach((m) => delete m.hand); add(L, Math.min(0.7, end * 0.6), { hand: { name: '손들기', stroke: 0.5, secs: 5, size: 1, side: 'right' } }); } // 손을 들라면 든다
  // 소리칠 때: 숨을 크게 들이마시고, 첫 음절에 턱과 눈썹과 어깨가 함께 터지고, 끝난 뒤에 거친 숨이 남는다
  if (shout > 0.3) {
    add(S, -0.55, { move: [{ k: 'shoulder', by: 1.2 * shout, secs: 0.62 }, { k: 'lean', by: -7 * shout, secs: 0.6 }, { k: 'pitch', by: -7 * shout, secs: 0.6 }, { k: 'eyeOpen', by: 0.4 * shout, secs: 0.6 }] });
    parts.forEach((p) => { const a = time[p.from].from; add(S, a - 0.06, { move: [{ k: 'lean', by: 11 * shout, secs: 0.6 }, { k: 'pitch', by: -3 * shout, secs: 0.42 }, { k: 'shoulder', by: 0.9 * shout, secs: 0.5 }, { k: 'browAngry', by: 0.7 * shout, secs: Math.max(0.95, time[p.to].to - a) }, { k: 'eyeOpen', by: 0.15 * shout, secs: Math.max(0.95, time[p.to].to - a) }] }); });
    [0.18, 0.95, 1.8].forEach((t, i) => add(S, end + t, { move: [{ k: 'shoulder', by: (0.9 - i * 0.2) * shout, secs: 0.62 }, { k: 'lean', by: -(3 - i * 0.6) * shout, secs: 0.6 }, { k: 'a', by: (0.3 - i * 0.07) * shout, secs: 0.55 }] }));
  }
  for (const m of S) if (m.face) { if (shout) { m.body.burst = shout; if (shout > 0.5) m.body.pitch = Math.min(m.body.pitch || 0, 2) - 3; } // 소리칠 때는 턱이 들려야 입이 보인다
    if (shout > 0.5 && m.at > end) m.body.breath = Math.max(m.body.breath || 1, 3); if (startled && m.at < end * 0.5) m.body.blink = 0; if (weep) { m.body.wet = 1; if (weep === 1 ? m.at > -0.3 : m.at > end + 0.6) m.body.tear = weep === 1 ? 1 : 0.7; } }
  for (const m of L) if (m.face) m.alts = (EAR[tone] || EAR.plain).filter((x) => x !== m.look).map((x) => pose([x, 0.95]));
  const order = (m) => m.sort((x, y) => x.at - y.at); return { say: { marks: order(S), secs: end }, listen: { marks: order(L), secs: end }, think: choice?.say || '' };
}

const one = (s, list) => (typeof s === 'string' && list.includes(s.trim()) ? s.trim() : null), power = (v) => (Number.isFinite(+v) ? Math.min(1.25, Math.max(0.65, +v)) : 0.9);
const act = (o) => { const name = one(o?.face, Object.keys(LOOK)); return name && [name, power(o.power), one(o.gaze, GAZE), one(o.head, HEAD), one(o.hand, HAND)]; };
export function prompt({ name, line, note, before, history = [], partner, seated, who }, parts) {
  return `너는 연기를 아주 잘하는 영화배우다. 지금 '${name}'${who?.age ? `(${who.age}세)` : ''}을 연기하고, 상대는 '${partner || '상대'}'이다. ${seated ? '둘은 앉아 있다. ' : ''}대사는 정해져 있고 카메라가 얼굴 가까이 있다.
말뜻을 그대로 표정으로 옮기지 마라. 이 사람이 지금 상대에게서 얻으려는 것과 들키고 싶지 않은 것을 먼저 정하고, 구절마다 그것이 바뀌는 순간을 보여 줘라. 한 대사 안에서 표정이 적어도 한 번은 바뀌어야 한다. 상대도 살아 있다. 어느 낱말에서 마음이 움직이는지 정해라. 듣는 얼굴을 늘 '걱정'으로 적지 마라. 듣는 사람도 이 말에 맞서거나, 못 믿거나, 계산하거나, 숨기거나, 질려 있을 수 있다.
${note ? `대사 앞 괄호 '${note}'는 감독의 지시다. 첫 구절부터 말이 끝날 때까지 얼굴이 이 지시를 지켜야 한다. 차갑게면 걱정이나 울먹을 쓰지 않고, 웃으며면 웃는 얼굴을 벗지 않는다. 그 안에서 세기와 눈길을 바꿔라.\n` : ''}울먹, 오열은 정말 눈물이 날 사연이 있는 대사에만 써라. 대부분의 대사는 울지 않는다. 끝난 뒤(after)의 첫 표정은 상대가 어떻게 나오는지 살피는 얼굴이고, 둘째 표정은 이 사람만의 속마음이다. 이 대사가 먹혔다고 느끼는지, 졌다고 느끼는지에 따라 다르게 골라라.
손짓은 이 대사에서 마음이 가장 크게 움직이는 구절 하나에 넣고 나머지 구절은 비워라. 네 글자가 안 되는 짧은 대사면 없어도 된다. 이마, 입은 얼굴을 가리니 정말 무너지는 순간에만 써라. 손들기는 붙잡히거나 항복할 때만 쓴다. 가슴에 손을 얹는 것은 흔한 연기라 꼭 자기 이야기를 할 때만 쓰고, 이 인물의 직업과 나이, 버릇에 맞는 손짓을 먼저 찾아라. 따지면 내려치기나 강조, 눈앞의 사람이나 물건을 콕 집을 때만 가리키기, 벽을 치거나 버티면 팔짱, 불안하면 손맞잡기나 머리쓸기, 의심하면 턱, 붙잡으려면 손내밀기가 어울린다.

고를 수 있는 말
- face: ${Object.keys(LOOK).join(', ')}
- power: 0.7 감추려 해도 새어 나옴, 0.95 또렷함, 1.2 터져 나옴. 조용한 대사는 0.7, 장면에서 가장 센 대사만 1.2로 해서 차이를 만들어라
- gaze: ${GAZE.join(', ')}
- head: ${HEAD.join(', ')} (없으면 "")
- hand: ${HAND.join(', ')} (없으면 "")

## 지금까지
${history.slice(-5).map((h) => `${h.before ? `(${h.before})\n` : ''}${h.name}: ${h.note ? `(${h.note}) ` : ''}${h.line}`).join('\n') || '(첫 대사다)'}
${before ? `(${before})` : ''}
## 이번 대사: ${note ? `(${note}) ` : ''}${line}
구절 ${parts.length}개: ${parts.map((p, i) => `${i + 1}) ${p.text}`).join('  ')}

다른 말 없이 JSON 하나만 적는다. parts는 반드시 ${parts.length}개다. stress는 그 구절에서 힘주는 낱말, word는 상대가 반응하는 낱말이다. 듣는 사람(listener)의 손은 팔짱, 손맞잡기, 턱처럼 머무는 것만 필요할 때 쓴다.
{"want": "얻으려는 것과 숨기는 것 한 문장", "think": {"face": "", "power": 0.95, "gaze": ""}, "parts": [{"face": "", "power": 0.95, "gaze": "", "head": "", "hand": "", "stress": ""}], "after": [{"face": "", "power": 0.95, "gaze": "", "head": "", "hand": ""}, {"face": "", "power": 0.95, "gaze": ""}], "listener": [{"word": "", "face": "", "power": 0.95, "gaze": "", "head": "", "hand": ""}, {"word": "끝", "face": "", "power": 0.95, "gaze": "", "head": ""}]}`;
}
/** AI의 답에서 쓸 수 있는 것만 고른다. 구절 수가 모자라면 남은 구절은 말투대로 한다 */
export function choose(r, count) {
  const parts = Array.isArray(r?.parts) ? r.parts.slice(0, count).map((p) => { const a = act(p); return a && { look: a, head: a[3], hand: a[4], stress: typeof p.stress === 'string' && p.stress.trim() ? p.stress.trim().split(/\s+/)[0].replace(/[^가-힣a-z0-9]/gi, '') || null : null }; }) : []; if (!parts.some(Boolean)) return null;
  return { say: typeof r.want === 'string' ? r.want.slice(0, 160) : '', think: act(r.think), parts, after: (Array.isArray(r.after) ? r.after : []).slice(0, 3).map(act).filter(Boolean), ear: (Array.isArray(r.listener) ? r.listener : []).slice(0, 4).map((x) => { const look = act(x), w = typeof x?.word === 'string' ? x.word.trim() : ''; return look && { look, end: w === '끝' || !w, word: w === '끝' ? '' : w.split(/\s+/)[0].replace(/[^가-힣a-z0-9]/gi, '') }; }).filter(Boolean) };
}
/** 대사 하나의 연기를 정한다. ask는 글을 주면 답 글이나 JSON을 돌려주는 함수다. signal로 그만둘 수 있다 */
export async function perform(input) {
  let choice = null; if (input.ask) { const { parts } = phrases(input.line); try { let r = await input.ask(prompt(input, parts), input.signal); if (typeof r === 'string') r = JSON.parse(r.slice(r.indexOf('{'), r.lastIndexOf('}') + 1)); choice = choose(r, parts.length); } catch (e) { if (input.signal?.aborted) throw e; console.warn('AI 연기를 쓰지 못해 말투대로 연기합니다:', e.message); } }
  if (choice && input.note) choice.note = input.note; return { ...improvise(input, choice), choice };
}
/** 저장해 둔 AI의 선택(choice)에 새 목소리의 시간만 다시 맞춘다 */
export const retime = (input, choice) => ({ ...improvise(input, choice), choice });
