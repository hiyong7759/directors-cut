// 게임의 뼈대. 위의 슬레이트와 단계 이동을 그리고, 대본에서 촬영으로 이어지게 한다.
import { s, up, save, restore, onChange, onMoney, toShoot } from './state.js';
import { left } from './budget.js';
import { $, el, btn, fitAll } from './dom.js';
import * as script from './script.js';
import * as shoot from './shoot.js';

let seen = '';
function money() { const m = left(s.budget, s.spent); $('money').textContent = m.text; $('money').className = m.over ? 'over' : ''; }
function go(screen) {
  shoot.leave();
  if (screen === 'shoot') toShoot(); else up({ screen });
  scrollTo(0, 0);
}

function draw() {
  const now = s.screen === 'shoot' ? shoot : script;
  const step = (id, name) => btn(name, () => go(id), 'step', { 'aria-current': s.screen === id ? 'step' : 'false', disabled: id === 'shoot' && !script.canShoot() });
  $('steps').replaceChildren(step('script', '대본'), step('shoot', '촬영'));
  const slate = [['테이크', s.take], ['남은 예산', '']];
  // 고른 AI가 아닌 다른 AI가 연기했으면 감독이 연기를 잘못 판단하지 않게 알린다
  if (s.otherModel) slate.push(['배우 AI', '다른 모델']);
  $('slate').replaceChildren(...slate.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', { id: k === '남은 예산' ? 'money' : '' }, String(v)))));
  money();
  $('stage').replaceChildren(...(now === shoot ? shoot.drawShoot() : script.drawScript()));
  $('bar').replaceChildren(now.drawBar());
  fitAll();
  if (now === shoot) {
    shoot.follow();
    // 촬영장에 처음 들어왔거나 대본이 바뀌었으면 배우들이 대본부터 읽는다
    if (seen !== `shoot ${s.takeRev}`) { seen = `shoot ${s.takeRev}`; shoot.readThrough(); }
  } else seen = '';
}

onChange(draw);
onMoney(money);
addEventListener('resize', fitAll);
document.fonts?.ready.then(fitAll);
const start = (kept) => { restore(kept?.shot ? kept : null); save(); draw(); };
const hot = window.claude?.hot;
hot?.snapshot?.(() => s);
if (hot?.ready) hot.ready(start); else start(hot?.data);
