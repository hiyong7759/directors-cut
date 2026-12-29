"""장면마다 대사 목소리를 만든다. 같은 "괜찮아."도 말투가 달라야 해서, 기본 목소리를 뽑은 뒤 높이, 억양 폭, 세기, 떨림, 숨소리를 장면에 맞게 바꾼다.
말투를 정한 근거는 docs/research/screen-acting-detail.md 에 있다.
쓰는 법: python voices.py 모델폴더 man|woman (모델은 Supertonic 3. sherpa-onnx, pyworld, soundfile, scipy 필요)"""
import json, sys, zlib, pathlib
import numpy as np, pyworld as pw, sherpa_onnx as so, soundfile as sf
from scipy.signal import butter, sosfilt

OUT = pathlib.Path(__file__).parent / 'voices'; M = sys.argv[1].rstrip('/') + '/'
VOICE = {'man': 6, 'woman': 0}  # 배우마다 목소리는 하나로 고정한다. 장면마다 바뀌면 다른 사람처럼 들린다

# 조각마다: 말, 빠르기, 높이(반음), 억양 폭, 세기, 떨림, 숨소리 섞기, 앞의 쉼(초), 들숨(초)
def p(text, speed=1, up=0, wide=1, loud=1, shake=0, air=0, gap=0, breath=0, crack=0, cut=0, slow=1): return dict(locals())
LINES = {
    'truly': ('많이 기다렸지? 미안해.', [p('괜찮아.', .8, 1, 1.25, .8, slow=1.15, air=.15, breath=.25)]),
    'mask': ('너 진짜 괜찮은 거야?', [p('괜찮아.', .9, 2.2, .8, .8, shake=.15, air=.1, breath=.3)]),
    'hold': ('너… 울어?', [p('괜찮아.', .8, 1.5, .8, .4, shake=.7, air=.35, breath=.35, cut=.24), p('괜찮아.', .7, 2.6, .9, .55, shake=.8, air=.35, gap=.2, breath=.4, crack=1, slow=1.35)]),
    'swallow': ('미안, 까먹었어. 화났어?', [p('괜찮아.', .62, -2.5, .45, .8, breath=.5, slow=1.55)]),
    'flutter': ('오늘 뭔가 달라 보인다.', [p('뭐?', .8, 2, .8, .6, air=.2, breath=.2), p('뭘 그렇게 봐.', .82, 1.8, 1.2, .7, air=.1, gap=.35)]),
    'lie': ('어제 거기서 너 봤다던데?', [p('아니?', .85, 3, 1.2, .9), p('나 거기 안 갔는데?', 1, 2, .9, .8, shake=.15, gap=.18, breath=.15)]),
    'doubt': ('어제는 그냥, 집에 있었어.', [p('그래서,', .75, -1, .8, .75), p('어제 어디 있었다고?', .78, -.6, 1.3, .85, gap=.5)]),
    'alive': ('나 왔어.', [p('살아,', .7, 0, .6, .4, shake=.4, air=.55, breath=.5), p('살아 있었어?', .75, 3, 1.2, .75, shake=.6, air=.25, gap=.5, breath=.4, crack=1, slow=1.25)]),
}

m = so.OfflineTtsSupertonicModelConfig(duration_predictor=M + 'duration_predictor.onnx', text_encoder=M + 'text_encoder.onnx', vector_estimator=M + 'vector_estimator.onnx', vocoder=M + 'vocoder.onnx', tts_json=M + 'tts.json', unicode_indexer=M + 'unicode_indexer.bin', voice_style=M + 'voice.bin')
tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(supertonic=m, num_threads=2))); SR = tts.sample_rate

def band(x, lo, hi): return sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)
def edges(x, a=.008, b=.02):
    n, k = int(a * SR), int(b * SR); x = x.copy(); x[:n] *= np.linspace(0, 1, n); x[-k:] *= np.linspace(1, 0, k); return x
def inhale(secs, rng, hitch=False):
    """말하기 직전의 들숨. 울 때는 숨이 고르지 않아 두 번에 끊어 들이쉰다"""
    n = int(secs * SR); t = np.linspace(0, 1, n); e = np.sin(np.pi * t ** 1.6) ** 1.5
    if hitch: e *= .35 + .65 * (np.sin(2 * np.pi * 2.5 * t - 1) > -.2)
    e = np.convolve(e, np.hanning(int(.03 * SR)) / np.hanning(int(.03 * SR)).sum(), 'same'); w = rng.standard_normal(n); return .022 * e * (band(w, 900, 2600) + .5 * band(w, 3500, 6500))

def speak(s, sid, rng):
    g = so.GenerationConfig(); g.sid = sid; g.speed = s['speed']; g.num_steps = 16; g.extra = {'lang': 'ko'}
    x = np.array(tts.generate(s['text'], g).samples, dtype=np.float64); loud = np.abs(np.convolve(np.abs(x), np.ones(882) / 882, 'same')); on = np.where(loud > .06 * loud.max())[0]; x = x[max(0, on[0] - 600):on[-1] + 1800]
    f0, t = pw.harvest(x, SR, f0_floor=60, f0_ceil=500); sp = pw.cheaptrick(x, f0, t, SR); ap = pw.d4c(x, f0, t, SR); k = np.linspace(0, len(f0) - 1, int(len(f0) * s['slow'])).round().astype(int); f0, sp, ap, t = f0[k], sp[k].copy(order='C'), ap[k].copy(order='C'), np.arange(len(k)) * .005; v = f0 > 0; mid = np.median(f0[v]); T = t
    wob = np.sin(2 * np.pi * 5.6 * T + 1.3 * np.sin(2 * np.pi * 1.7 * T)); f = np.where(v, mid * 2 ** (s['up'] / 12) * (np.maximum(f0, 1) / mid) ** s['wide'] * (1 + .045 * s['shake'] * wob), 0)
    if s['crack']:  # 울먹이면 목소리가 갈라진다. 뒤쪽 한순간만 높이 튄다
        a = int(len(f) * .62); f[a:a + 14] *= 1.28; ap[a + 14:a + 20] = 1
    ap = np.clip(ap + (1 - ap) * s['air'] * np.linspace(.35, 1, ap.shape[1]), 0, 1)
    y = pw.synthesize(f, sp, ap, SR); y *= 1 + .22 * s['shake'] * np.interp(np.arange(len(y)) / SR, T, wob)
    if s['cut']: y = y[:int(s['cut'] * SR)]
    return edges(y * (.075 * s['loud'] / np.sqrt((y ** 2).mean())), b=.05 if s['cut'] else .03)

def line(parts, sid, seed):
    rng = np.random.default_rng(seed); out, marks, at = [], [], 0
    def add(x):
        nonlocal at; out.append(x); at += len(x) / SR
    for s in parts:
        if s['gap']: add(np.zeros(int(s['gap'] * SR)))
        if s['breath']: add(inhale(s['breath'], rng, s['shake'] > .3)); add(np.zeros(int(.05 * SR)))
        y = speak(s, sid, rng); a = at; add(y); marks.append({'text': s['text'][0] if s['cut'] else s['text'], 'from': round(a, 3), 'to': round(at - .03, 3)})
    x = np.concatenate(out); return x * min(1, .89 / np.abs(x).max()), marks

info, who = {}, sys.argv[2]; sid = VOICE[who]
other = VOICE['woman' if who == 'man' else 'man']
for k, (heard, parts) in LINES.items():
    x, marks = line(parts, sid, zlib.crc32(k.encode())); h, _ = line([p(heard, .85, 0, 1, .55)], other, 1); h = band(h, 90, 7000)  # 상대는 화면 밖에 있어 조금 멀리 들린다
    sf.write(OUT / f'{who}-{k}.mp3', x, SR); sf.write(OUT / f'{who}-{k}-heard.mp3', h, SR)
    hop = SR // 30; env = [float(np.sqrt((x[i:i + hop] ** 2).mean())) for i in range(0, len(x), hop)]; top = max(env)
    info[k] = {'secs': round(len(x) / SR, 2), 'heard': round(len(h) / SR, 2), 'words': marks, 'loud': [round(e / top, 2) for e in env]}
    f, _ = pw.harvest(x, SR, f0_floor=60, f0_ceil=600); print(who, k, info[k]['secs'], info[k]['heard'], 'f0 %.0f' % np.median(f[f > 0]), 'peak %.2f' % np.abs(x).max(), [(w['text'], w['from'], w['to']) for w in marks])
(OUT / f'{who}.json').write_text(json.dumps(info, ensure_ascii=False))
