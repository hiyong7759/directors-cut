// app/budget.js와 같은 파일. 이 화면만 따로 올릴 수 있게 옮겨 두었다. 고칠 때는 app 쪽을 고치고 다시 옮긴다
// AI를 부를 때마다 드는 돈을 어림하고, 그것을 영화의 예산으로 센다. 실제 AI 사용 비용이 게임 속 예산이 된다(사용자 결정).
// 다른 파일에 기대지 않으므로 다른 화면에서도 이 파일만 가져다 쓸 수 있다.
//
// 어림인 까닭: 화면에서 Claude를 부르면 답만 오고 쓴 토큰 수는 오지 않는다. 그래서 글자 수로 센다.
// 배우가 답하기 전에 속으로 생각한 분량은 보이지 않아 빠진다. 실제 비용은 여기 나온 것보다 클 수 있다.

// Claude Haiku 5.5의 토큰 100만 개 값(달러). 2026-12-29 platform.claude.com/docs/en/about-claude/pricing 에서 확인. 10만 토큰을 넘는 글은 더 비싸지만 이 게임에서는 나오지 않는다
const PRICE = { input: 0.10, output: 0.50 };
const WON = 1330; // 1달러. 2026-12-29 서울 외환시장 마감 1,330.3원을 반올림
// 한글 한 글자와 그 밖의 한 글자가 토큰 몇 개인지. 재어 보지 못한 어림값이다
const HANGUL = 1.2, OTHER = 0.35;

export const START = 30;   // 처음 주는 예산(원). 게임 설정이며 감독이 바꾼다
export const KINDS = ['대본', '배우의 생각', '연기', '다시 찍기'];
export const noSpend = () => Object.fromEntries(KINDS.map((k) => [k, 0]));

const tokens = (text) => { const h = (text.match(/[가-힣]/g) || []).length; return h * HANGUL + (text.length - h) * OTHER; };
/** 한 번 부르는 데 든 돈(원) */
export const costOf = (prompt, answer = '') => ((tokens(prompt) * PRICE.input + tokens(answer) * PRICE.output) / 1e6) * WON;
export const total = (spent) => Object.values(spent).reduce((a, b) => a + b, 0);
/** 0.04원 같은 돈도 0원으로 보이지 않게 소수 한 자리까지 적는다 */
export const won = (n) => (n > 0 && n < 0.1 ? '0.1원 미만' : `${(Math.round(n * 10) / 10).toLocaleString('ko-KR')}원`);
/** 슬레이트에 적을 말. over면 예산을 넘긴 것이다 */
export function left(budget, spent) { const n = budget - total(spent); return { over: n < 0, text: n < 0 ? `${won(-n)} 초과` : won(n) }; }
