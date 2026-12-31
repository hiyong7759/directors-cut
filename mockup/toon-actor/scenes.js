// 연기 지시. 감정 이름이나 점수가 아니라 "언제, 어디를, 어떻게"를 적는다. 근거는 docs/research/screen-acting-detail.md
// 연기는 반응이라서 장면마다 상대의 말을 먼저 듣는다. 때는 목소리 길이에 맞춰 네 군데서 센다
//   hear 상대가 말을 시작할 때 / heard 상대 말이 끝날 때 / line 내가 숨을 들이쉬며 말을 시작할 때 / after 내 말이 끝날 때
// flash는 감추기 전에 번쩍 새는 속마음, gulp는 목으로 삼키기, hand는 손이 가는 자리
export const SCENES = [
  { id: 'truly', name: '정말 괜찮아서', heard: '미안, 많이 기다렸지?', line: '아니야, 괜찮아. 나도 방금 왔어.', same: true, wait: 0.25, rest: 2.6, note: '얼굴을 보자마자 눈부터 풀린다. 볼까지 올라가는 웃음이 말보다 오래 남는다', cues: [
    ['hear', -0.5, { face: { lipSmall: 0.15 }, body: { yaw: 14, pitch: 7, lookX: 8, lookY: 12 } }],
    ['hear', 0.15, { face: { browUp: 0.45, eyeOpen: 0.15 }, body: { yaw: 4, pitch: 0, lookX: 0 } }],
    ['hear', 0.7, { face: { browSoft: 0.6, eyeFun: 0.4, mouthSmile: 0.3 }, body: { roll: 3, pitch: -1, blush: 0.2 } }],
    ['line', 0, { face: { browSoft: 0.8, eyeFun: 0.65, mouthSmile: 0.75 }, body: { roll: 5, pitch: 1, blush: 0.3 } }],
    ['after', -0.15, { quick: 0.8, face: { browSoft: 0.9, eyeSmile: 1, mouthSmile: 1 }, body: { roll: 7, pitch: 6, blush: 0.4 } }],
    ['after', 1.05, { face: { browSoft: 0.6, eyeFun: 0.55, mouthSmile: 0.8 }, body: { roll: 4, blush: 0.4 } }]] },
  { id: 'mask', name: '억지로 웃으며', heard: '너 진짜 괜찮은 거 맞아?', line: '어, 괜찮아. 진짜로.', same: true, wait: 0.55, rest: 3.4, note: '속이 한순간 번쩍 비친 뒤에 웃음을 쓴다. 입만 웃고, 상대가 안 보는 틈에 꺼진다', cues: [
    ['hear', -0.5, { face: { browSad: 0.2, eyeSad: 0.4 }, body: { pitch: 9, lookY: 14, yaw: -8, dart: 0.4 } }],
    ['hear', 0.45, { quiet: 1, face: { browUp: 0.3, browSad: 0.3 }, body: { pitch: 5, yaw: -4, lookX: 4, blink: 0.2 } }],
    ['heard', -0.05, { flash: { browSad: 1, eyeSad: 0.7, mouthSad: 0.7 }, face: { browSad: 0.4, lipPress: 0.3 }, body: { pitch: 3, blink: 0.1 } }],
    ['heard', 0.35, { quick: 1.8, blink: 1, face: { browSad: 0.35, browUp: 0.2, mouthSmile: 0.9 }, body: { pitch: -1, blink: 0.4 } }],
    ['line', 0, { face: { browSad: 0.5, eyeSad: 0.15, mouthSmile: 1 }, body: { pitch: 1, roll: 4, blink: 0.4 } }],
    ['after', 0.55, { face: { browSad: 0.55, eyeSad: 0.3, mouthSmile: 0.95 }, body: { roll: 4, dart: 0.2, blink: 0.2 } }],
    ['after', 1.15, { face: { browSad: 0.7, eyeSad: 0.5, smileL: 0.55, lipPress: 0.3 }, body: { yaw: 10, pitch: 4, roll: 2, lookX: 14, lookY: 9, shake: 0.2 } }],
    ['after', 1.9, { quick: 0.7, face: { browSad: 0.9, eyeSad: 0.9, sadL: 0.35, lipPress: 0.4 }, body: { pitch: 13, yaw: 13, lookX: 8, lookY: 16, breath: 0.7, shoulder: -0.7, wet: 0.5 } }]] },
  { id: 'hold', name: '울음을 참으며', heard: '야… 너 울어?', line: '아냐, 괜찮아… 괜찮아.', same: true, wait: 0.9, rest: 4, note: '울려는 게 아니라 안 울려고 애쓴다. 위를 보고, 침을 삼키고, 숨이 끊긴다', cues: [
    ['hear', -0.5, { face: { browSad: 0.5, eyeSad: 0.4, lipPress: 0.7 }, body: { yaw: 12, pitch: 9, lookX: 10, lookY: 12, wet: 0.7, breath: 1.6, blink: 0.2 } }],
    ['heard', -0.1, { quiet: 1, flash: { browSad: 1, eyeWide: 0.5, mouthSad: 0.8 }, face: { browSad: 0.8, eyeOpen: 0.3, lipPress: 1 }, body: { yaw: 4, pitch: 2, wet: 1, blink: 0.05, breath: 0.3, blush: 0.2 } }],
    ['heard', 0.35, { quiet: 1, gulp: 1, face: { browSad: 0.9, eyeOpen: 0.4, lipPress: 1, lipDown: 0.3 }, body: { yaw: -5, pitch: -7, lookX: -7, lookY: -17, shake: 0.5, wet: 1, breath: 0.4, blink: 0.05, blush: 0.3 } }],
    ['line', 0, { quiet: 1, face: { browSad: 1, eyeSad: 0.35, mouthSad: 0.5 }, body: { pitch: 1, shake: 0.9, wet: 1, breath: 2, blink: 0.05, blush: 0.4 } }],
    ['after', 0.1, { face: { browSad: 1, eyeSad: 0.8, mouthSad: 0.8, lipPress: 0.7 }, body: { pitch: 4, tear: 1, wet: 1, shake: 1, breath: 2.4, blink: 0.1, blush: 0.5 } }],
    ['after', 0.9, { gulp: 1, face: { browSad: 1, eyeSad: 0.6, smileR: 0.45, lipPress: 0.8 }, body: { pitch: 6, roll: 3, tear: 1, wet: 1, shake: 0.9, breath: 2.4, blink: 0.05, blush: 0.5 } }],
    ['after', 1.8, { quick: 0.7, face: { browSad: 1, eyeShut: 1, mouthSad: 0.9, lipPress: 0.8 }, body: { pitch: 19, yaw: 8, roll: 3, tear: 1, wet: 1, shake: 1, breath: 2.6, shoulder: 1, blush: 0.55 } }]] },
  { id: 'swallow', name: '화를 누르며', heard: '아 맞다, 까먹었다. 화났어?', line: '아니. 괜찮아.', same: true, wait: 1.35, rest: 2.8, note: '바로 답하지 않는다. 눈을 감고 삼킨 뒤, 깜빡이지 않고 낮게 말한다', cues: [
    ['hear', -0.5, { face: { browAngry: 0.2, lipPress: 0.3 }, body: { yaw: 10, lookX: -6 } }],
    ['hear', 0.4, { quiet: 1, face: { browAngry: 0.45, eyeAngry: 0.4, lipPress: 0.4 }, body: { yaw: 8, lookX: -8, blink: 0, dart: 0, breath: 0.3 } }],
    ['heard', 0, { quiet: 1, flash: { browAngry: 1, eyeAngry: 1, mouthAngry: 0.9 }, face: { browAngry: 0.7, eyeAngry: 0.6, lipPress: 0.9 }, body: { yaw: 7, lookX: -7, pitch: 3, blink: 0, dart: 0, breath: 0.3, fist: 1 } }],
    ['heard', 0.5, { gulp: 1, face: { browAngry: 0.45, eyeShut: 1, lipPress: 1, lipDown: 0.3 }, body: { yaw: 6, pitch: 7, breath: 1.7, shoulder: 0.8, blink: 0, fist: 1 } }],
    ['line', 0, { quiet: 1, quick: 0.8, face: { browAngry: 0.7, eyeAngry: 0.85, dull: 0.7 }, body: { pitch: 7, lookY: -9, blink: 0, dart: 0, fist: 1 } }],
    ['after', 0.1, { quiet: 1, face: { browAngry: 0.8, eyeAngry: 0.9, dull: 0.9, lipPress: 0.8 }, body: { pitch: 8, lookY: -10, blink: 0, dart: 0, fist: 1 } }],
    ['after', 1, { quiet: 1, quick: 0.8, face: { browAngry: 1, eyeAngry: 1, dull: 1, lipPress: 0.7, smileR: 0.4 }, body: { pitch: 8, roll: -3, lookY: -10, lean: 3, blink: 0, dart: 0, fist: 1, shake: 0.2 } }]] },
  { id: 'flutter', name: '설레는데 아닌 척', heard: '너 오늘 좀 달라 보인다?', line: '뭐가. 뭘 그렇게 빤히 봐.', wait: 0.35, rest: 3.2, note: '눈을 피하며 톡 쏘고, 곁눈으로 다시 본다. 웃음을 입술로 누른다', cues: [
    ['hear', -0.5, { face: {}, body: { yaw: -6, lookX: 4 } }],
    ['hear', 0.75, { quiet: 1, quick: 1.6, face: { browUp: 0.7, eyeWide: 0.6, lipSmall: 0.4 }, body: { pitch: -4, blush: 0.5, blink: 0.1, breath: 0.2 } }],
    ['heard', 0, { quick: 1.5, face: { browSad: 0.3, eyeFun: 0.15, lipPress: 0.8 }, body: { yaw: 20, pitch: 5, lookX: 17, lookY: 8, blush: 1, dart: 1.6, shoulder: 0.5 }, hand: 'neck' }],
    ['line', 0, { quiet: 1, face: { browAngry: 0.3, browSad: 0.3, lipSmall: 0.2 }, body: { yaw: 18, pitch: 3, lookX: 14, lookY: 3, blush: 1, dart: 1.8, hand: 1 }, hand: 'neck' }],
    ['after', 0.4, { quiet: 1, face: { browUp: 0.2, lipPress: 0.6 }, body: { yaw: 18, pitch: 5, lookX: -22, lookY: -3, blush: 1, hand: 1, blink: 0.2 }, hand: 'neck' }],
    ['after', 1.3, { blink: 1, face: { browSoft: 0.7, eyeFun: 0.45, mouthSmile: 0.7, lipPress: 0.6 }, body: { yaw: 14, pitch: 11, lookX: 6, lookY: 14, blush: 1, roll: -4 } }]] },
  { id: 'lie', name: '거짓말을 들켰을 때', heard: '어제 거기서 너 봤다던데?', line: '나? 아닌데? 나 어제 집에 있었는데.', wait: 0.4, rest: 3, note: '굳었다가 너무 빨리 웃는다. 자꾸 깜빡이고, 손이 목으로 가고, 말끝에 눈이 샌다', cues: [
    ['hear', -0.5, { face: { mouthSmile: 0.3, eyeFun: 0.2 }, body: { roll: 2 } }],
    ['hear', 0.7, { quiet: 1, quick: 2, face: { browUp: 0.4, eyeWide: 0.5, mouthSmile: 0.3 }, body: { roll: 2, blink: 0, dart: 0, breath: 0.1 } }],
    ['heard', 0, { quiet: 1, gulp: 1, flash: { browSad: 0.7, browUp: 0.7, eyeWide: 1, lipPress: 0.7 }, face: { browUp: 0.7, smileR: 0.8 }, body: { blink: 0.5 } }],
    ['line', 0, { quick: 1.4, face: { browUp: 1, eyeOpen: 0.25, mouthSmile: 0.6 }, body: { pitch: -4, roll: 5, lookX: 3, blink: 3 } }],
    ['line', 0.75, { quiet: 1, face: { browUp: 0.8, browSad: 0.3, mouthSmile: 0.7 }, body: { yaw: -7, roll: 4, lookX: -4, blink: 3, hand: 1 }, hand: 'neck' }],
    ['after', -0.3, { face: { browUp: 0.7, browSad: 0.3, mouthSmile: 0.7 }, body: { yaw: -9, roll: 4, lookX: -24, lookY: 4, blink: 3, hand: 1 }, hand: 'neck' }],
    ['after', 0.5, { face: { browUp: 0.7, browSad: 0.5, smileR: 0.9, lipPress: 0.3 }, body: { yaw: -5, roll: 2, lookX: 3, blink: 2.5, hand: 1 }, hand: 'neck' }],
    ['after', 1.4, { gulp: 1, face: { browSad: 0.7, lipDown: 0.4, lipPress: 0.8, smileR: 0.2 }, body: { yaw: 9, pitch: 6, lookX: 22, lookY: 8, dart: 2, blink: 1.6, shoulder: 0.8, hand: 1 }, hand: 'neck' }]] },
  { id: 'doubt', name: '떠보며 의심할 때', heard: '어제? 그냥 집에 있었지.', line: '아, 그래? 집에… 있었구나.', wait: 0.7, rest: 2.8, note: '한쪽 눈썹만 올리고 다 듣는다. 믿는 척 되뇌고는 말없이 기다린다', cues: [
    ['hear', -0.5, { face: { browFun: 0.1 }, body: { yaw: -14, lookX: -6, pitch: 5, lookY: 8 } }],
    ['hear', 0.7, { quiet: 1, face: { browUpL: 0.5, browAngryR: 0.2 }, body: { yaw: -12, pitch: 4, lookX: 14, dart: 0, blink: 0.1 } }],
    ['heard', 0.15, { quiet: 1, face: { browUpL: 0.8, browAngryR: 0.3, eyeAngry: 0.2, smileL: 0.35, lipPress: 0.4 }, body: { yaw: -5, roll: -3, lookX: 6, dart: 0.2, blink: 0.1 } }],
    ['line', 0, { quiet: 1, face: { browUpL: 0.7, browAngryR: 0.4, eyeAngry: 0.3, smileL: 0.3 }, body: { yaw: -4, roll: -5, lookX: 5, dart: 0.2, blink: 0.1 } }],
    ['line', 1, { blink: 1, face: { browUpL: 1, browAngryR: 0.5, eyeAngry: 0.45, smileL: 0.3 }, body: { yaw: -2, roll: -8, pitch: 4, lookX: 2, lookY: -5, lean: 4, dart: 0.1, blink: 0.05 } }],
    ['after', 0.2, { quiet: 1, face: { browUpL: 1, browAngryR: 0.6, eyeAngry: 0.55, smileL: 0.6, lipPress: 0.4 }, body: { roll: -9, pitch: 5, lookY: -6, lean: 5, dart: 0, blink: 0 } }],
    ['after', 1.5, { quiet: 1, face: { browUpL: 0.3, browAngryR: 0.9, browAngryL: 0.4, eyeAngry: 0.9, lipPress: 0.4 }, body: { roll: -4, pitch: 6, lookY: -7, lean: 6, dart: 0, blink: 0 } }]] },
  { id: 'alive', name: '놀랐다가 마음이 놓일 때', heard: '나 왔어.', line: '너… 너 진짜 살아 있었어?', wait: 1.1, rest: 4.4, note: '숨이 멎는다. 눈으로 몇 번을 확인하고서야 말이 나오고, 웃음과 울음이 같이 터진다', cues: [
    ['hear', -0.5, { face: { browSad: 0.4, eyeSad: 0.6, dull: 0.4 }, body: { pitch: 14, yaw: 8, lookY: 16, blink: 0.4 } }],
    ['hear', 0.25, { quiet: 1, face: { browUp: 0.3, eyeOpen: 0.2, dull: 0.2 }, body: { pitch: 12, yaw: 8, lookY: 4, blink: 0, dart: 0, breath: 0 } }],
    ['heard', 0.15, { quiet: 1, quick: 1.7, face: { browUp: 1, eyeWide: 1, mouthGasp: 0.35 }, body: { pitch: -3, blink: 0, dart: 0, breath: 0, shoulder: 1 } }],
    ['heard', 0.75, { quiet: 1, face: { browUp: 0.8, browSad: 0.4, eyeOpen: 0.5, mouthGasp: 0.15 }, body: { pitch: -2, lean: 2, wet: 0.7, blink: 0, dart: 2.2, breath: 0.2, shoulder: 0.8 } }],
    ['line', 0, { quiet: 1, face: { browUp: 0.4, browSad: 0.7, eyeOpen: 0.35 }, body: { lean: 4, wet: 1, blink: 0.05, dart: 1.8, shake: 0.6, breath: 1.6 } }],
    ['after', 0, { quiet: 1, face: { browSad: 1, eyeSad: 0.5, mouthSad: 0.6, lipPress: 0.4 }, body: { lean: 5, tear: 1, wet: 1, shake: 0.9, breath: 2.2, blink: 0.1, blush: 0.3 } }],
    ['after', 1, { face: { browSad: 0.9, eyeSad: 0.4, mouthLaugh: 0.45, mouthSmile: 0.4 }, body: { lean: 3, roll: 4, tear: 1, wet: 1, shake: 0.8, breath: 2.4, blush: 0.5, hand: 1 }, hand: 'mouth' }],
    ['after', 2.4, { face: { browSad: 0.7, eyeSmile: 1, mouthSmile: 1 }, body: { pitch: 9, roll: 6, tear: 1, wet: 1, shake: 0.6, breath: 2, blush: 0.55, hand: 1 }, hand: 'chest' }]] },
];

/** 배우 AI가 스스로 정한 연기를 읽는다. 지시문은 acting/brief.md, 답은 acting/ai-*.json 에 그대로 있다
 *  AI는 "손을 목에"라고만 적고 얼마나 드는지는 빼먹거나, 침 삼키기를 몸 칸에 적기도 한다. 뜻은 분명하니 여기서 맞춰 준다 */
export async function selfDirected() {
  const read = async (f) => { const r = await fetch(`acting/${f}.json`); if (!r.ok) throw new Error(`연기 지시를 읽지 못했습니다 (${r.status})`); return r.json(); }, list = await read('scenes');
  return Promise.all(list.map(async (s) => {
    const a = await read(s.id), cues = a.cues.map(([on, off, c]) => {
      const { gulp, blink, ...body } = c.body || {}, out = { ...c, body: { ...body, ...(blink !== undefined && { blink }) } }; if (gulp) out.gulp = 1;
      if (c.hand && !body.hand) out.body.hand = 1; return [on, off, out];
    });
    return { ...s, name: `“${s.line}”`, note: a.note, wait: a.wait, rest: a.rest, cues };
  }));
}

const LEAD = 0.9; // 상대가 말을 걸기 전, 혼자 있던 얼굴을 보여 주는 시간
/** 연기를 처음부터 돌린다. 같은 배우, 같은 장면이면 늘 똑같은 연기가 나온다. 소리는 onSound로 알려 준다 */
export class Player {
  constructor(actor, scene, voice, onSound) {
    Object.assign(this, { actor, scene, voice, onSound, t: 0, next: 0 }); const heard = LEAD + voice.heard, line = heard + scene.wait, after = line + voice.secs, base = { hear: LEAD, heard, line, after }; this.base = base; this.secs = after + scene.rest;
    this.cues = scene.cues.map(([on, off, c]) => ({ ...c, at: Math.max(0, base[on] + off) })).sort((a, b) => a.at - b.at); this.sounds = [['heard', LEAD], ['line', line]];
    actor.reset(); actor.cue(this.cues[0]); actor.quick = 100; for (let i = 0; i < 60; i++) actor.step(1 / 60); actor.t = 0; actor.nextBlink = 2.5 + (actor.tempo % 23) / 9; actor.blinkAt = -9; actor.gulpAt = -9; actor.nextDart = 0.5;
  }
  step(dt) {
    this.t += dt; while (this.cues[this.next] && this.t >= this.cues[this.next].at) this.actor.cue(this.cues[this.next++]);
    while (this.sounds[0] && this.t >= this.sounds[0][1]) { const [k] = this.sounds.shift(); if (k === 'line') this.actor.say(this.voice); this.onSound?.(k); } this.actor.step(dt);
  }
  /** 지금 화면에 띄울 자막 */
  get caption() { const b = this.base; if (this.t >= b.hear && this.t < b.heard + 0.25) return { who: 'other', text: this.scene.heard }; const w = this.voice.words[0].from; if (this.t >= b.line + w - 0.05 && this.t < b.after + 0.7) return { who: 'me', text: this.scene.line }; return null; }
}
