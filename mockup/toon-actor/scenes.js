// 연기 지시. 감정 이름이나 점수가 아니라 "언제, 어디를, 어떻게"를 적는다. 겉으로 짓는 표정과 새어 나오는 표정이 서로 다른 부위에 실린다
// at은 초, say는 그때부터 하는 대사와 걸리는 시간이다. face는 부위별 움직임, body는 고개(도), 시선(도), 숨, 떨림, 눈물이다
export const SCENES = [
  { id: 'truly', name: '정말 괜찮아서', line: '괜찮아.', note: '눈이 먼저 풀리고 입이 따라 웃는다', secs: 5.2, cues: [
    { at: 0, face: { browSoft: 0.2, eyeFun: 0.1 }, body: { pitch: 4, lookY: 6 } },
    { at: 0.9, face: { browSoft: 0.6, eyeFun: 0.45, mouthSmile: 0.35 }, body: { pitch: -1, roll: 3 } },
    { at: 1.5, say: ['괜찮아.', 0.8], face: { browSoft: 0.8, eyeFun: 0.6, mouthSmile: 0.8 }, body: { pitch: -2, roll: 5, blush: 0.25 } },
    { at: 2.7, face: { browSoft: 0.9, eyeSmile: 1, mouthSmile: 1 }, body: { roll: 7, pitch: 3, blush: 0.4 } },
    { at: 4, face: { browSoft: 0.6, eyeFun: 0.6, mouthSmile: 0.8 }, body: { roll: 4, blush: 0.4 } }] },
  { id: 'mask', name: '억지로 웃으며', line: '괜찮아.', note: '입은 웃는데 눈썹과 눈은 못 따라간다. 말이 끝나면 웃음이 먼저 꺼진다', secs: 6.4, cues: [
    { at: 0, face: { browSad: 0.35, eyeSad: 0.4, mouthSad: 0.25 }, body: { pitch: 9, lookY: 12, yaw: -6, dart: 0.4 } },
    { at: 1.1, quick: 1.6, face: { browSad: 0.45, eyeSad: 0.25, mouthSmile: 0.9 }, body: { pitch: 1, yaw: 0, blink: 0.4 } },
    { at: 1.7, say: ['괜찮아.', 0.85], face: { browSad: 0.6, eyeSad: 0.35, mouthSmile: 1 }, body: { pitch: 2, roll: 3, blink: 0.4 } },
    { at: 3, face: { browSad: 0.7, eyeSad: 0.5, mouthSmile: 0.7, lipPress: 0.3 }, body: { pitch: 3, roll: 3, lookX: 16, lookY: 8, shake: 0.3 } },
    { at: 4.3, face: { browSad: 0.85, eyeSad: 0.85, sadL: 0.4, lipPress: 0.5 }, body: { pitch: 11, yaw: 9, lookX: 10, lookY: 16, breath: 1.4, shoulder: -0.5 } }] },
  { id: 'hold', name: '울음을 참으며', line: '괜찮아.', note: '눈을 부릅떠 눈물을 막지만, 한마디 뱉자 무너진다', secs: 8.2, cues: [
    { at: 0, face: { browSad: 0.6, eyeSad: 0.3, lipPress: 0.8 }, body: { pitch: 3, lookX: -10, lookY: -8, shake: 0.4, breath: 1.7, blink: 0.2 } },
    { at: 1.2, face: { browSad: 0.9, eyeOpen: 0.35, lipPress: 1, lipDown: 0.3 }, body: { pitch: -5, lookY: -16, shake: 0.7, breath: 2, blink: 0.1, blush: 0.25 } },
    { at: 2.4, say: ['괘… 괜찮아.', 1.5], face: { browSad: 1, eyeSad: 0.55, mouthSad: 0.6 }, body: { pitch: 2, shake: 1, breath: 2.2, blink: 0.1, blush: 0.4 } },
    { at: 4.1, face: { browSad: 1, eyeSad: 0.8, mouthSad: 0.8, lipPress: 0.6 }, body: { pitch: 5, tear: 1, shake: 1, breath: 2.4, blink: 0.1, blush: 0.5 } },
    { at: 5.4, quick: 0.7, face: { browSad: 1, eyeShut: 1, mouthSad: 0.9, lipPress: 0.8 }, body: { pitch: 17, roll: 3, tear: 1, shake: 1, breath: 2.6, shoulder: 1, blush: 0.55 } }] },
  { id: 'swallow', name: '화를 누르며', line: '괜찮아.', note: '숨을 삼키고 천천히 말한다. 눈은 끝까지 상대를 놓지 않는다', secs: 6.6, cues: [
    { at: 0, face: { browAngry: 0.55, eyeAngry: 0.5, lipPress: 0.8 }, body: { yaw: 12, lookX: 6, pitch: 4, breath: 1.6, blink: 0.3, dart: 0.2 } },
    { at: 1.2, face: { browAngry: 0.5, eyeShut: 1, lipPress: 1, lipDown: 0.4 }, body: { yaw: 8, pitch: 7, breath: 1.9, shoulder: 1, blink: 0 } },
    { at: 2.2, quick: 0.8, face: { browAngry: 0.75, eyeAngry: 0.8, dull: 0.6, lipPress: 0.5 }, body: { pitch: 8, lookY: -10, blink: 0.05, dart: 0 } },
    { at: 2.9, say: ['괜찮아.', 1.25, 0.65], face: { browAngry: 0.8, eyeAngry: 0.9, dull: 0.8, mouthAngry: 0.35 }, body: { pitch: 8, lookY: -10, blink: 0.05, dart: 0 } },
    { at: 4.4, face: { browAngry: 1, eyeAngry: 1, dull: 1, lipPress: 0.7, sadR: 0.35 }, body: { pitch: 9, lookY: -11, lean: 3, blink: 0, dart: 0, shake: 0.25 } }] },
  { id: 'flutter', name: '설레는데 아닌 척', line: '뭐… 뭘 그렇게 봐.', note: '눈을 피했다가 저도 모르게 다시 본다', secs: 7, cues: [
    { at: 0, face: { eyeOpen: 0.15 }, body: {} },
    { at: 0.8, quick: 1.6, face: { browUp: 0.7, eyeWide: 0.7, lipSmall: 0.4 }, body: { pitch: -4, blush: 0.4, blink: 0.1 } },
    { at: 1.6, quick: 1.5, face: { browSad: 0.35, eyeFun: 0.15, lipPress: 0.7 }, body: { yaw: 22, pitch: 5, lookX: 18, lookY: 8, blush: 1, dart: 1.5 } },
    { at: 2.4, say: ['뭐… 뭘 그렇게 봐.', 1.6], face: { browAngry: 0.25, browSad: 0.3, lipSmall: 0.2 }, body: { yaw: 20, pitch: 4, lookX: 16, lookY: 4, blush: 1, dart: 1.6 } },
    { at: 4.3, face: { browSoft: 0.4, lipPress: 0.5, smileL: 0.3 }, body: { yaw: 18, pitch: 5, lookX: -24, lookY: -3, blush: 1 } },
    { at: 5.3, face: { browSoft: 0.7, eyeFun: 0.4, mouthSmile: 0.55, lipPress: 0.4 }, body: { yaw: 14, pitch: 11, lookX: 4, lookY: 14, blush: 1, roll: -4 } }] },
  { id: 'lie', name: '거짓말을 들켰을 때', line: '아니? 나 거기 안 갔는데?', note: '웃음이 한 박자 늦고, 말끝에 눈이 샌다', secs: 7, cues: [
    { at: 0, face: { mouthSmile: 0.3 }, body: {} },
    { at: 0.8, quick: 2, face: { browUp: 0.5, eyeWide: 0.5 }, body: { blink: 0, dart: 0 } },
    { at: 1.5, say: ['아니? 나 거기 안 갔는데?', 1.7], face: { browUp: 0.9, eyeOpen: 0.25, mouthSmile: 0.6 }, body: { pitch: -4, roll: 5, lookX: 5, blink: 2.5 } },
    { at: 2.5, face: { browUp: 0.8, browSad: 0.3, mouthSmile: 0.7 }, body: { yaw: -7, roll: 4, lookX: -25, lookY: 4, blink: 3, dart: 2 } },
    { at: 3.5, face: { browUp: 0.7, browSad: 0.4, smileR: 0.9, lipPress: 0.3 }, body: { roll: 2, lookX: 3, blink: 3 } },
    { at: 4.8, face: { browSad: 0.7, eyeOpen: 0.1, lipDown: 0.4, lipPress: 0.8, smileR: 0.2 }, body: { yaw: 10, pitch: 6, lookX: 24, lookY: 8, dart: 2.2, blink: 1.6, shoulder: 0.8 } }] },
  { id: 'doubt', name: '떠보며 의심할 때', line: '그래서, 어제 어디 있었다고?', note: '한쪽 눈썹만 올리고 고개를 기울여 기다린다', secs: 6.8, cues: [
    { at: 0, face: { browFun: 0.2 }, body: { yaw: -12, lookX: -10 } },
    { at: 0.9, face: { browUpL: 0.5, browAngryR: 0.3, eyeAngry: 0.2 }, body: { yaw: -8, lookX: 12, dart: 0.3 } },
    { at: 1.4, say: ['그래서, 어제 어디 있었다고?', 2], face: { browUpL: 0.8, browAngryR: 0.4, eyeAngry: 0.3, smileL: 0.3 }, body: { yaw: -5, roll: -5, lookX: 7, dart: 0.3, blink: 0.5 } },
    { at: 3.7, face: { browUpL: 1, browAngryR: 0.7, eyeAngry: 0.6, smileL: 0.7, lipPress: 0.4 }, body: { yaw: -3, roll: -9, pitch: 5, lookX: 3, lookY: -6, lean: 4, dart: 0, blink: 0.1 } },
    { at: 5.5, face: { browUpL: 0.4, browAngryR: 0.9, eyeAngry: 0.8, sadL: 0.2 }, body: { roll: -4, pitch: 6, lookY: -7, lean: 5, dart: 0, blink: 0 } }] },
  { id: 'alive', name: '놀랐다가 마음이 놓일 때', line: '살아… 살아 있었어?', note: '숨이 멎고, 믿기지 않다가, 웃음과 눈물이 같이 난다', secs: 9, cues: [
    { at: 0, face: { browSad: 0.3, eyeSad: 0.5 }, body: { pitch: 12, lookY: 16 } },
    { at: 1, quick: 2, face: { browUp: 1, eyeWide: 1, mouthGasp: 0.6 }, body: { pitch: -4, blink: 0, dart: 0, breath: 0.2, shoulder: 1 } },
    { at: 2.4, say: ['살아… 살아 있었어?', 2.1], face: { browUp: 0.4, browSad: 0.7, eyeOpen: 0.4 }, body: { pitch: -1, lean: 5, blink: 0.1, dart: 1, shake: 0.6, breath: 1.6 } },
    { at: 4.7, face: { browSad: 1, eyeSad: 0.5, mouthSad: 0.5, lipPress: 0.4 }, body: { lean: 5, tear: 1, shake: 0.9, breath: 2.2, blink: 0.1, blush: 0.3 } },
    { at: 6.1, face: { browSad: 0.8, eyeFun: 0.6, mouthLaugh: 0.6, mouthSmile: 0.4 }, body: { lean: 3, roll: 5, tear: 1, shake: 0.6, breath: 2.2, blush: 0.5 } },
    { at: 7.4, face: { browSad: 0.7, eyeSmile: 1, mouthSmile: 1 }, body: { pitch: 8, roll: 6, tear: 1, shake: 0.4, breath: 1.8, blush: 0.55 } }] },
];

/** 연기를 처음부터 at초까지 돌린다. 같은 시각이면 늘 같은 얼굴이 나온다 */
export class Player {
  constructor(actor, scene) { this.actor = actor; this.start(scene); }
  start(scene) { this.scene = scene; this.t = 0; this.next = 0; this.actor.reset(); this.step(0); this.actor.quick = 100; for (let i = 0; i < 60; i++) this.actor.step(1 / 60); this.actor.t = 0; this.actor.quick = 1; this.actor.nextBlink = 1.6; this.actor.blinkAt = -9; }
  step(dt) { this.t += dt; const c = this.scene.cues[this.next]; if (c && this.t >= c.at) { this.actor.cue(c); if (c.say) this.actor.say(...c.say); this.next++; } if (dt) this.actor.step(dt); }
  get done() { return this.t >= this.scene.secs; }
  get talking() { const w = this.actor.words; return w && this.actor.t >= w[0].from - 0.1 && this.actor.t < w.at(-1).to + 0.9; }
}
