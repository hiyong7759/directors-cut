// 배우 목소리를 대사에 붙인다. 목소리는 toon-actor/voice.js가 만들고, 여기서는 재생할 수 있는 소리로 바꿔 둔다.
// 목소리 파일이 없거나 만들지 못하면 자막과 입 모양만으로 찍는다
let mod; const load = () => (mod ||= import('toon-actor/voice.js').then((m) => (m.voiceFor ? m : null)).catch(() => null));
export const canSpeak = async () => !!(await load());
/** 모델을 받아 둔다. 처음 한 번만 받는다 */
export async function warmUp(say = () => {}) { const m = await load(); if (!m) throw { code: 'no_voice' }; await m.prepare((got, all) => say(`목소리를 받는 중 ${Math.round(got / 1048576)}/${Math.round(all / 1048576)}MB. 처음 한 번만 받습니다`)); }
/** 대사 한 줄의 목소리. 만들 수 없는 대사면 null */
export async function speakLine(b, actor, ctx, signal) {
  const m = await load(), v = m && (await m.voiceFor(actor, b.line, { tone: b.tone, before: `${b.note || ''} ${b.before || ''}`.trim(), signal, soon: true })); if (!v) return null;
  return { secs: v.secs, words: v.words, loud: v.loud, sound: await ctx.decodeAudioData(v.audio.arrayBuffer ? await v.audio.arrayBuffer() : v.audio.slice(0)) };
}
