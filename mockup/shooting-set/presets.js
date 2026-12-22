// 게임이 먼저 놓아 주는 카메라, 추천 구도, 조명. 감독은 여기서 시작해 마음대로 바꾼다.
// 카메라: pos 자리(미터), aim 보는 곳, fov 담는 넓이(작을수록 크게 보인다), x·y 화면 안에서 옮긴 정도
export const CAMERAS = [
  { key: 'all', name: '모두 보이게', pos: [0, 1.5, 3.05], aim: '식탁 전체', fov: 33 },
  { key: 'je', name: '지은 얼굴', pos: [0.18, 1.27, 0.72], aim: '지은', fov: 21, x: -8, y: 3 },
  { key: 'mh', name: '민호 얼굴', pos: [-0.18, 1.29, 0.74], aim: '민호', fov: 21, x: 8, y: 3 },
  { key: 'sy', name: '서윤 얼굴', pos: [0.28, 1.13, 0.95], aim: '서윤', fov: 21, y: 3 },
  { key: 'over-mh', name: '민호 어깨 너머 지은', pos: [1.62, 1.44, 0.46], aim: '지은', fov: 26, x: -8 },
  { key: 'over-je', name: '지은 어깨 너머 민호', pos: [-1.62, 1.42, 0.46], aim: '민호', fov: 26, x: 8 },
];
export const MORE = [
  { key: 'phone', name: '전화기 크게', why: '놓치기 쉬운 물건을 짚어 줍니다', pos: [0.12, 1.04, 0.78], aim: '전화기', fov: 20 },
  { key: 'high', name: '위에서 내려다보기', why: '사람이 작고 약해 보일 수 있습니다', pos: [1.5, 2.55, 1.9], aim: '식탁 위', fov: 38 },
  { key: 'low', name: '민호 올려다보기', why: '강하고 위협적으로 보일 수 있습니다', pos: [0.02, 0.86, 0.52], aim: '민호', fov: 34, x: 6 },
  { key: 'pov', name: '서윤 눈으로 아빠 보기', why: '그 사람이 보는 것을 관객도 봅니다', pos: [0.1, 1.14, -0.4], aim: '민호', fov: 50 },
  { key: 'door', name: '문밖에서 엿보기', why: '가족의 비밀을 훔쳐보는 자리입니다', pos: [1.95, 1.42, 2.85], aim: '식탁 전체', fov: 38 },
  { key: 'pair', name: '지은과 서윤 함께', why: '민호만 화면 밖에 남습니다', pos: [1.02, 1.3, 1.25], aim: '지은', fov: 32, x: -20 },
  { key: 'picture', name: '그림 크게', why: '작게 그린 아빠 얼굴이 보입니다', pos: [0.05, 1.36, 0.06], aim: '그림', fov: 24 },
  { key: 'behind', name: '식탁 건너편에서', why: '지은과 민호의 왼쪽, 오른쪽이 바뀝니다', pos: [0.35, 1.62, -2.05], aim: '식탁 전체', fov: 46 },
];
// 처음 이어 붙여 둔 화면. [몇 번째 대사, 그 대사에서 몇 초 뒤, 카메라]
export const FIRST_CUT = [[-1, 0, 'all'], [1, 0, 'mh'], [2, -0.4, 'je'], [3, -1.6, 'all'], [3, 0.2, 'sy'], [4, -0.3, 'over-je'], [5, -0.4, 'je'], [6, -0.6, 'mh'], [7, 0, 'sy'], [8, -0.5, 'over-mh'], [9, -1.6, 'mh'], [10, -1, 'je']];
// 대사마다 권하는 화면과 까닭
export const TIPS = [
  ['all', '세 사람이 어디 앉았는지 먼저 보여 줍니다'], ['je', '말하는 민호 대신 듣는 지은을 봅니다'], ['mh', '웃는 지은을 민호가 어떻게 받는지 봅니다'], ['phone', '엎어 둔 전화가 울립니다'],
  ['je', '거짓말을 듣는 얼굴입니다'], ['over-je', '지은의 어깨 너머로 민호가 몰립니다'], ['sy', '아빠가 말을 돌린 쪽은 서윤입니다'], ['picture', '아빠 얼굴만 작습니다'],
  ['mh', '그 말을 듣는 민호를 봅니다'], ['door', '약속하는 가족을 멀리서 봅니다'], ['je', '대답한 뒤에도 눈을 피하지 않습니다'],
];

// 조명: power 밝기 0~100, pos 자리
export const LIGHTS = [
  { id: 'lamp', name: '식탁 등', pos: [0, 1.9, 0] }, { id: 'key', name: '얼굴을 비추는 빛', pos: [-1.7, 2.35, 2.3] }, { id: 'fill', name: '그늘을 줄이는 빛', pos: [2, 1.9, 2.3] },
  { id: 'back', name: '뒤에서 비추는 빛', pos: [1.2, 2.5, -2] }, { id: 'moon', name: '창밖 빛', pos: [-1.35, 2, -2.2] },
];
// 색과 분위기에 붙인 뜻은 조사한 사실이 아니라 시안을 위해 임시로 지은 이름이다
export const COLORS = [['촛불', '#ff9a4a'], ['전구', '#ffc98a'], ['한낮', '#fff3e2'], ['형광등', '#e4f3ff'], ['달빛', '#9dbdff'], ['새벽', '#5f86e6'], ['노을', '#ff7350'], ['경고등', '#ff2f2f']];
export const MOODS = [
  { name: '평범한 저녁', set: { lamp: [62, '#ffc98a'], key: [44, '#ffe2bd'], fill: [30, '#ffe9d2'], back: [26, '#ffd9ac'], moon: [16, '#9dbdff'] } },
  { name: '다정한 집', set: { lamp: [78, '#ffb870'], key: [62, '#ffd3a0'], fill: [52, '#ffd9b0'], back: [34, '#ffc98a'], moon: [6, '#9dbdff'] } },
  { name: '서먹한 사이', set: { lamp: [30, '#fff3e2'], key: [36, '#dcebff'], fill: [16, '#c9dcff'], back: [30, '#9dbdff'], moon: [40, '#9dbdff'] } },
  { name: '숨기는 게 있는 밤', set: { lamp: [74, '#ffb870'], key: [0, '#ffe2bd'], fill: [3, '#ffd9b0'], back: [12, '#9dbdff'], moon: [18, '#5f86e6'] } },
  { name: '혼자 남은 밤', set: { lamp: [6, '#ffb870'], key: [0, '#dcebff'], fill: [8, '#5f86e6'], back: [44, '#9dbdff'], moon: [90, '#7fa3ff'] } },
  { name: '들통난 순간', set: { lamp: [40, '#ffffff'], key: [96, '#f4f9ff'], fill: [4, '#e4f3ff'], back: [10, '#e4f3ff'], moon: [10, '#9dbdff'] } },
];
