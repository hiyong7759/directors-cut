// 배우 목소리를 대사에 붙인다. 목소리는 toon-actor/voice.js가 만들고, 여기서는 미리 받아 두었다가 때맞춰 들려준다.
// 목소리 파일이 없거나 만들지 못하면 자막과 입 모양만으로 찍는다
let mod; const load = () => (mod ||= import('toon-actor/voice.js').then((m) => (m.voiceFor ? m : null)).catch(() => null));
export const canSpeak = async () => !!(await load());
/** 장면의 대사마다 목소리를 준비한다. 배우나 말투가 바뀐 대사만 다시 만든다. 못 만든 대사의 수를 돌려준다 */
export async function prepareVoices(plan, cast, ctx, say = () => {}, stop = () => false) {
  const m = await load(); if (!m) return plan.beats.length; let failed = 0; const todo = plan.beats.filter((b) => b.voice?.key !== keyOf(b, cast));
  if (todo.length) try { await m.prepare((got, all) => say(`목소리를 받는 중 ${Math.round(got / 1048576)}/${Math.round(all / 1048576)}MB. 처음 한 번만 받습니다`)); } catch (e) { console.error(e); return todo.length; }
  for (const [n, b] of todo.entries()) { if (stop()) return failed; say(null, n + 1, todo.length); const key = keyOf(b, cast); let v = null; try { v = await m.voiceFor(cast[b.who], b.line, { tone: b.tone, before: `${b.note || ''} ${b.before || ''}`.trim() }); } catch (e) { console.error(e); } if (!v) { failed++; b.voice = null; continue; } const bytes = v.audio.arrayBuffer ? await v.audio.arrayBuffer() : v.audio.slice(0); try { b.voice = { key, secs: v.secs, words: v.words, loud: v.loud, sound: await ctx.decodeAudioData(bytes) }; } catch (e) { console.error(e); failed++; b.voice = null; } }
  return failed;
}
const keyOf = (b, cast) => `${cast[b.who]}|${b.tone}|${b.line}`;
