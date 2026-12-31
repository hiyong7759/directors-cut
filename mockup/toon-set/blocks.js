// 대본을 대사 하나씩 끊어 다룬다. 고친 대사만 다시 준비하고, 앞 대사를 보여 주는 동안 뒤 대사를 만든다.
import { makePlan, readScript, splitScenes } from './script.js';

const same = (a, b) => a.who === b.who && a.line === b.line && a.note === b.note && a.before === b.before;
/** 순서를 지키며 가장 많이 겹치는 짝 */
function pairs(a, b, eq) { const n = a.length, m = b.length, L = Array.from({ length: n + 1 }, () => new Int32Array(m + 1)); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = eq(a[i], b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]); const out = []; let i = 0, j = 0; while (i < n && j < m) if (eq(a[i], b[j])) out.push([i++, j++]); else L[i + 1][j] >= L[i][j + 1] ? i++ : j++; return out; }
const KEEP = ['id', 'tone', 'plain', 'choice', 'kept', 'think', 'acted', 'voice', 'shot', 'move', 'rest', 'to', 'acts', 'directed'];

/** 장면 하나를 고친 대본에 맞춘다. 같은 대사는 연기, 목소리, 화면을 그대로 두고 바뀐 대사만 비운다 */
function mend(old, fresh) {
  const kept = pairs(old.beats, fresh.beats, same), beats = fresh.beats, changed = new Set(beats.map((b) => b.id)), taken = new Set(kept.map(([i]) => i)); for (const [i, j] of kept) { changed.delete(beats[j].id); for (const k of KEEP) if (old.beats[i][k] !== undefined) beats[j][k] = old.beats[i][k]; }
  // 같은 자리에서 말만 바뀐 대사는 화면과 자리를 이어받는다. 감독이 잘라 둔 컷이 살아남는다
  let i0 = -1, j0 = -1; for (const [i, j] of [...kept, [old.beats.length, beats.length]]) { const gone = []; for (let i2 = i0 + 1; i2 < i; i2++) if (!taken.has(i2)) gone.push(i2); for (let j2 = j0 + 1; j2 < j; j2++) { const at = gone.findIndex((x) => old.beats[x].who === beats[j2].who); if (at < 0) continue; const o = old.beats[gone[at]]; gone.splice(0, at + 1); changed.delete(beats[j2].id); Object.assign(beats[j2], { id: o.id, shot: o.shot, move: o.move, to: o.to }); if (o.plain) Object.assign(beats[j2], { tone: o.tone, plain: true }); changed.add(o.id); } i0 = i; j0 = j; }
  const set = old.head !== fresh.head, folk = JSON.stringify(old.people) !== JSON.stringify(fresh.people), extra = fresh.props.filter((p) => !old.props.includes(p) && !old.guessed?.includes(p)), over = set ? { place: fresh.place, custom: null, set: {}, season: fresh.season, time: fresh.time, weather: fresh.weather, lamps: fresh.lamps, props: fresh.props, mood: fresh.mood, cuts: null } : { props: [...old.props, ...extra].slice(0, 8) };
  const count = changed.size + (old.beats.length - kept.length > changed.size ? old.beats.length - kept.length - changed.size : 0), tail = JSON.stringify(old.end) !== JSON.stringify(fresh.end);
  const plan = Object.assign(old, { text: fresh.text, head: fresh.head, title: fresh.title, beats, people: fresh.people, late: fresh.late, end: fresh.end, after: fresh.after, spots: fresh.spots, guessed: fresh.guessed }, over); return { plan, set, build: set || folk || extra.length > 0, changed: beats.filter((b) => changed.has(b.id)).map((b) => b.id), count: count + (tail ? 1 : 0) };
}
/** 고친 대본에서 무엇이 바뀌었는지. apply가 아니면 세기만 한다. 거의 다 바뀌었으면 null (처음부터 새로 찍을 대본이다) */
export function revise(scenes, text, apply = false) {
  const parts = splitScenes(text).filter((t) => readScript(t).beats.length); if (!parts.length || !scenes.length) return null; const copy = (p) => ({ ...p, beats: p.beats.map((b) => ({ ...b })), props: [...p.props] }), olds = apply ? scenes : scenes.map(copy), fresh = parts.map((t) => makePlan(t)), free = new Set(olds.keys()), total = scenes.reduce((n, p) => n + p.beats.length, 0); let hits = 0;
  const score = (o, f) => pairs(o.beats, f.beats, same).length + (o.head === f.head ? 1.5 : 0), out = [];
  fresh.forEach((f, j) => { const best = [...free].map((i) => [i, score(olds[i], f) + (i === j ? 0.4 : 0)]).sort((a, b) => b[1] - a[1])[0]; if (best && best[1] >= 1) { free.delete(best[0]); hits += pairs(olds[best[0]].beats, f.beats, same).length; out.push(mend(olds[best[0]], f)); } else out.push({ plan: f, set: true, build: true, isNew: true, changed: f.beats.map((b) => b.id), count: f.beats.length }); });
  if (hits < Math.min(2, total * 0.3)) return null; const at = out.findIndex((r) => r.count || r.set || r.build);
  return { parts: out, scenes: out.map((r) => r.plan), lines: out.reduce((n, r) => n + r.count, 0), sets: out.filter((r) => r.set).length, gone: free.size, any: at >= 0 || free.size > 0, at: Math.max(0, at) };
}

/**
 * 촬영을 준비하는 사람들. 조감독(화면과 동작), 배우(연기), 녹음(목소리)이 대사마다 차례로 일한다.
 * 지금 보여 주는 대사에서 가까운 것부터 하고, 하나가 끝날 때마다 ready(plan, beat)를 부른다
 */
export class Crew {
  constructor(jobs) { Object.assign(this, jobs); this.scenes = []; this.busy = new Set(); this.off = {}; }
  /** 대사마다 필요한 일. key가 달라지면 다시 해야 한다 */
  need(plan, i) {
    const b = { ...plan.beats[i], ...plan.beats[i].next }, prev = plan.beats[i - 1], said = [b.who, b.line, b.note, b.before, prev?.line].join('|'), act = `${said}|${this.actor(plan, b)}`, voice = `${this.actor(plan, b)}|${b.tone}|${b.line}|${b.note}|${b.before}`;
    return { direct: this.asks() && !this.off.direct && !b.directed, act: this.asks() && !this.off.act && !b.plain && b.acted !== act && act, voice: this.talks() && !this.off.voice && b.voice?.key !== voice && b.mute !== voice && voice };
  }
  /** 이 대사로 넘어가도 되는지. 동작은 대사 앞에서 시작하므로 먼저 있어야 하고, 연기와 목소리는 입을 열기 직전까지만 오면 된다 */
  blocked(plan, i, part = 'all') { const b = plan.beats[i]; if (!b || b.skip) return false; const n = this.need(plan, i); return !!((part !== 'speak' && n.direct) || (part !== 'move' && (n.act || n.voice))); }
  /** 얼마나 기다릴지(초). 연기는 말투만으로도 할 수 있어 조금만 기다린다 */
  patience(plan, i) { const n = this.need(plan, i); return n.voice ? 25 : this.late ? 0.6 : n.direct ? 3 : 1.5; }
  /** 기다려도 오지 않으면 짐작한 연기로 넘어간다. 한 번 늦었으면 다음 대사부터는 거의 기다리지 않는다. 대사마다 멈추면 볼 수가 없다 */
  giveUp(plan, i) { if (!this.need(plan, i).voice) this.late = true; plan.beats[i].skip = true; }
  *line(from = this.here()) { for (let s = 0; s < this.scenes.length; s++) { const k = (from[0] + s) % this.scenes.length, p = this.scenes[k], n = p.beats.length, start = s ? 0 : from[1]; for (let i = 0; i < n; i++) yield [p, (start + i) % n]; } }
  go(scenes = this.scenes) { this.scenes = scenes; this.late = false; this.kick(); }
  stop() { this.scenes = []; for (const j of this.busy) j.abort.abort(); this.busy.clear(); }
  /** 바뀐 대사를 만들던 일은 그만둔다 */
  drop(ids) { for (const j of this.busy) if (j.ids.some((id) => ids.includes(id))) { j.abort.abort(); this.busy.delete(j); } }
  count(kind) { return [...this.busy].filter((j) => j.kind === kind).length; }
  has(kind, id) { for (const j of this.busy) if (j.kind === kind && j.ids.includes(id)) return true; return false; }
  kick() {
    for (const [p, i] of this.line()) {
      const b = p.beats[i], n = this.need(p, i);
      if (n.direct) { if (!this.has('direct', b.id) && this.count('direct') < 3) { const list = []; for (let j = i; j < p.beats.length && list.length < (this.count('direct') || i ? 4 : 2); j++) if (this.need(p, j).direct && !this.has('direct', p.beats[j].id)) list.push(j); this.run('direct', p, list, (s) => this.direct(p, list, s)); } }
      if (n.act && p.cast && !this.has('act', b.id) && this.count('act') < 4) this.run('act', p, [i], (s) => this.act(p, i, s), n.act);
      if (n.voice && !n.direct && p.cast && !this.has('voice', b.id) && this.count('voice') < 1) this.run('voice', p, [i], (s) => this.voice(p, i, s), n.voice);
    }
    this.state?.();
  }
  async run(kind, plan, list, work, key) {
    const abort = new AbortController(), beats = list.map((i) => plan.beats[i]), job = { kind, ids: beats.map((b) => b.id), abort }; this.busy.add(job); let got = null, error = null; try { got = await work(abort.signal); } catch (e) { error = e; }
    if (!this.busy.delete(job)) return; if (abort.signal.aborted) return this.kick();
    if (error) { const code = error?.code; if (['not_granted', 'unavailable', 'rate_limited', 'session_expired'].includes(code)) { this.off.direct = this.off.act = true; this.failed?.(error, kind); } else { console.error(kind, error); job.tried = beats[0][`${kind}Tried`] = (beats[0][`${kind}Tried`] || 0) + 1; if (job.tried > 1) for (const b of beats) { if (kind === 'direct') b.directed = true; if (kind === 'act') b.acted = key; if (kind === 'voice') b.mute = key; } } }
    else beats.forEach((b, n) => { const g = kind === 'direct' ? got[n] : got; this.ready(plan, b, kind === 'direct' ? { directed: true, ...(g || {}) } : kind === 'act' ? { ...g, acted: key } : g ? { voice: { ...g, key } } : { mute: key }); });
    this.kick();
  }
}
