"""장면마다 대사 목소리를 만든다. 소리를 뽑은 뒤 기계로 떨림이나 높이를 덧씌우면 어색해서, 말투를 글로 지시할 수 있는 VoxCPM2를 쓴다(무료, 상업 이용 가능, 맥에서도 돌아간다).
배우마다 기준 목소리(casting/man.wav, woman.wav)를 하나 두고 그 목소리로만 말하게 한다. 장면마다 새로 만들면 다른 사람처럼 들린다.
쓰는 법 (pip install voxcpm transformers librosa, ffmpeg 필요)
  python voices.py cast man 3        기준 목소리 후보를 만든다. 마음에 드는 것을 casting/man.wav 로 옮긴다
  python voices.py take 1 2 3        두 배우의 모든 대사를 번호(씨앗)마다 한 번씩 읽는다. 상대 말은 첫 번호로만 읽는다. 뒤에 man-mask 처럼 이름을 붙이면 그 대사만 읽는다. 결과는 takes/ 에 쌓인다
  python voices.py check             받아쓰기로 발음을 검사하고 길이와 높이를 잰다. takes/check.json 에 남긴다
  python voices.py keep              PICK에 적은 것(없으면 발음이 맞는 첫 번째)을 voices/ 에 넣고 입 모양 시간표를 만든다"""
import json, os, pathlib, re, subprocess, sys
import numpy as np, soundfile as sf, torch

HERE = pathlib.Path(__file__).parent; CAST, TAKES, OUT = HERE / 'casting', HERE / 'takes', HERE / 'voices'
MODEL, LISTENER = os.environ.get('VOICE_MODEL', 'openbmb/VoxCPM2'), os.environ.get('LISTEN_MODEL', 'openai/whisper-large-v3-turbo')  # 미리 받아 둔 폴더가 있으면 그것을 쓴다
HELLO = '안녕하세요. 오늘 날씨가 참 좋네요. 저는 요즘 저녁마다 동네를 천천히 걷고 있어요.'
VOICE = {
    'man': 'Young male actor, 25 years old, handsome gentle mid-range voice, expressive everyday conversation',
    'woman': 'A Korean woman in her early twenties, soft clear bright voice, gentle, natural everyday conversation, voice actress',
}
# 장면: 상대 말, 상대 말투, 내 말, 내 말투, 내 소리 크기
LINES = {
    'truly': ('미안, 많이 기다렸지?', 'slightly out of breath, apologetic, casual', '아니야, 괜찮아. 나도 방금 왔어.', 'smiling warmly, relaxed, gentle and fond, speaking to someone they like', .85),
    'mask': ('너 진짜 괜찮은 거 맞아?', 'worried, quiet, careful', '어, 괜찮아. 진짜로.', 'forcing a small smile while hurting inside, light but unsteady, soft natural speaking pitch', .8),
    'hold': ('야… 너 울어?', 'surprised, soft, worried', '아냐, 괜찮아… 괜찮아.', 'holding back tears, voice trembling and breaking, choked up, very quiet', .65),
    'swallow': ('아 맞다, 까먹었다. 화났어?', 'oops, careless, casual', '아니. 괜찮아.', 'suppressing anger, cold, low, flat, slow, clipped', .8),
    'flutter': ('너 오늘 좀 달라 보인다?', 'playful, teasing, curious', '뭐가. 뭘 그렇게 빤히 봐.', 'flustered and shy, pretending to be annoyed, mumbling softly', .75),
    'lie': ('어제 거기서 너 봤다던데?', 'casual but suspicious', '나? 아닌데? 나 어제 집에 있었는데.', 'caught lying, nervous, higher pitch, talking too fast, awkward', .9),
    'doubt': ('어제? 그냥 집에 있었지.', 'casual, slightly evasive', '아, 그래? 집에… 있었구나.', 'suspicious, slow, knowing, quiet, unconvinced', .8),
    'alive': ('나 왔어.', 'quiet, tired, gentle', '너… 너 진짜 살아 있었어?', 'overwhelmed with relief, in disbelief, crying, breathless, voice shaking', .85),
}
# 고른 것. 발음이 맞는 것 가운데 배우의 원래 높이에서 덜 벗어난 것으로 골랐다. 받아쓰기는 짧은 "어"와 되풀이한 "너"를 자주 빠뜨려서 그 둘은 소리 모양으로 확인했다
PICK = {
    'man-truly': 1, 'man-mask': 3, 'man-hold': 1, 'man-swallow': 3, 'man-flutter': 3, 'man-lie': 1, 'man-doubt': 3, 'man-alive': 1, 'man-alive-heard': 5,
    'woman-truly': 2, 'woman-mask': 2, 'woman-hold': 3, 'woman-swallow': 3, 'woman-flutter': 3, 'woman-lie': 1, 'woman-doubt': 2, 'woman-alive': 1, 'woman-alive-heard': 5, 'woman-hold-heard': 5, 'woman-lie-heard': 4,
}
# 배우 AI가 대사와 상황만 보고 연기를 정한 장면. 말투도 AI가 적은 대로 쓰고, 고르는 일도 자동으로 한다.
# 숨에 관한 말만 뺀다. 넣으면 목소리 모델이 말은 작게, 숨소리는 터지듯 크게 내는 일이 잦다 (붙었어 대사는 숨 지시가 있을 때 일곱 번 모두 못 썼고, 빼고는 세 번 중 하나를 썼다)
calm = lambda how: ', '.join(p for p in how.replace(';', ',').split(', ') if not re.search('breath|inhale|exhale', p))
AI = {s['id']: s for s in json.loads((HERE / 'acting' / 'scenes.json').read_text())}
for i, s in AI.items(): LINES[i] = (s['heard'], s['tone'], s['line'], calm(json.loads((HERE / 'acting' / f'{i}.json').read_text())['manner']), .8)
plays = lambda who, k: k not in AI or AI[k]['who'] == who
OTHER = {'man': 'woman', 'woman': 'man'}
letters = lambda s: re.sub('[^가-힣]', '', s)


def actor_model():
    if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f=None, *a, **k: f if f is not None else (lambda g: g)  # 새 torch에서 빠진 기능이라 없으면 모델이 안 열린다
    from voxcpm import VoxCPM
    return VoxCPM.from_pretrained(MODEL, load_denoiser=False, optimize=False)


def read(model, path, how, text, seed, like=None):
    if path.exists(): return
    path.parent.mkdir(exist_ok=True); torch.manual_seed(seed); x = model.generate(text=f'({how}){text}', reference_wav_path=str(like) if like else None, cfg_value=2.0, inference_timesteps=10)
    sf.write(path, x, model.tts_model.sample_rate); print(path.name, round(len(x) / model.tts_model.sample_rate, 2), flush=True)


def take(seeds, only):
    model = actor_model()
    for seed in seeds:
        for who in VOICE:
            for k, (heard, tone, line, how, _) in LINES.items():
                if not plays(who, k): continue
                for name, text, manner, voice in ((f'{who}-{k}', line, how, who), (f'{who}-{k}-heard', heard, tone, OTHER[who])):
                    if name in only if only else (voice == who or seed == seeds[0]): read(model, TAKES / f'{name}-{seed}.wav', manner, text, seed, CAST / f'{voice}.wav')


def check():
    import librosa
    from transformers import WhisperForConditionalGeneration, WhisperProcessor
    ear, model = WhisperProcessor.from_pretrained(LISTENER), WhisperForConditionalGeneration.from_pretrained(LISTENER, torch_dtype=torch.float32)
    file = TAKES / 'check.json'; done = json.loads(file.read_text()) if file.exists() else {}
    todo = [f for f in sorted(TAKES.glob('*.wav')) if f.stem not in done]
    for i in range(0, len(todo), 8):
        batch = todo[i:i + 8]; sounds = [librosa.load(f, sr=16000)[0] for f in batch]
        r = model.generate(ear(sounds, sampling_rate=16000, return_tensors='pt').input_features, language='ko', task='transcribe', max_new_tokens=60)
        for f, x, text in zip(batch, sounds, ear.batch_decode(r, skip_special_tokens=True)):
            rest = f.stem.split('-')[1:]; k = '-'.join(rest.pop(0) for _ in range(2 if rest[0] == 'ai' else 1)); want = LINES[k][0 if rest[0] == 'heard' else 2]; f0, on, _ = librosa.pyin(x, fmin=65, fmax=600, sr=16000); f0 = f0[on]
            done[f.stem] = {'text': text.strip(), 'ok': letters(text) == letters(want), 'secs': round(len(x) / 16000, 2), 'pitch': round(float(np.median(f0))) if len(f0) else 0, 'range': round(float(12 * np.log2(np.percentile(f0, 90) / np.percentile(f0, 10))), 1) if len(f0) else 0}
            print(f.stem, *done[f.stem].values(), flush=True)
        file.write_text(json.dumps(done, ensure_ascii=False, indent=1))


def spans(x, sr, line):
    """말한 때를 찾는다. 소리가 끊긴 곳으로 나누고, 글자 수에 맞춰 말 덩어리를 나눠 준다. 입 모양이 이 시간을 따라간다"""
    hop = sr // 100; e = np.array([np.sqrt((x[i:i + hop] ** 2).mean()) for i in range(0, len(x), hop)]); loud = np.convolve(e, np.ones(3) / 3, 'same') > .07 * e.max(); runs, start = [], None
    for i, on in enumerate([*loud, False]):
        if on and start is None: start = i
        if not on and start is not None: runs.append([start, i]); start = None
    joined = [runs[0]]
    for a, b in runs[1:]:
        if a - joined[-1][1] < 6: joined[-1][1] = b
        else: joined.append([a, b])
    joined = [r for r in joined if r[1] - r[0] > 4]; words = line.split(); size = [len(letters(w)) for w in words]; one = sum(b - a for a, b in joined) / sum(size)
    # 낱말을 소리 덩어리에 차례로 나눠 담는 방법 가운데, 글자 수와 소리 길이가 가장 잘 맞고 쉼표나 마침표에서 끊기는 것을 고른다
    best = {(0, 0): (0, [])}
    for r, (a, b) in enumerate(joined):
        for i in range(len(words) + 1):
            if (r, i) not in best: continue
            cost, cut = best[r, i]
            for j in range(i, len(words) + 1):
                n = sum(size[i:j]); c = cost + abs((b - a) - n * one) / one + (1.5 if 0 < j < len(words) and j > i and words[j - 1][-1] not in '.,?…' else 0)
                if (r + 1, j) not in best or c < best[r + 1, j][0]: best[r + 1, j] = (c, [*cut, j])
    out, i = [], 0
    for (a, b), j in zip(joined, best[len(joined), len(words)][1]):
        if j > i: out.append({'text': ' '.join(words[i:j]), 'from': round(a / 100, 3), 'to': round(b / 100, 3)}); i = j
        elif out and a / 100 - out[-1]['to'] < .25: out[-1]['to'] = round(b / 100, 3)
    return out


def trim(f, level, far=False):
    x, sr = sf.read(f); hop = sr // 100; e = np.array([np.sqrt((x[i:i + hop] ** 2).mean()) for i in range(0, len(x), hop)]); on = np.where(e > .04 * e.max())[0]
    x = x[max(0, on[0] - 12) * hop:(on[-1] + 12) * hop].copy(); k = int(.02 * sr); x[:k] *= np.linspace(0, 1, k); x[-k:] *= np.linspace(1, 0, k)
    if far: x = np.fft.irfft(np.fft.rfft(x) * (np.fft.rfftfreq(len(x), 1 / sr) < 6500), len(x))  # 상대는 화면 밖에 있어 조금 멀리 들린다
    x *= .085 * level / np.sqrt((x[np.abs(x) > .02 * np.abs(x).max()] ** 2).mean()); return x * min(1, .89 / np.abs(x).max()), sr


def steady(f):
    """글자는 맞아도 숨소리만 터지듯 튀고 말은 거의 안 들리는 것이 나온다. 가장 큰 소리의 십분의 일을 넘는 때가 셋 중 하나는 되어야 쓴다"""
    x, sr = sf.read(f); hop = sr // 50; e = np.array([np.sqrt((x[i:i + hop] ** 2).mean()) for i in range(0, len(x), hop)]); return (e > .1 * e.max()).mean() > .33


def keep():
    done = json.loads((TAKES / 'check.json').read_text())
    def best(name):
        if name in PICK: return PICK[name]
        seeds = sorted(int(k.rsplit('-', 1)[1]) for k in done if k.rsplit('-', 1)[0] == name); return next((s for s in seeds if done[f'{name}-{s}']['ok'] and steady(TAKES / f'{name}-{s}.wav')), seeds[0])
    for who in VOICE:
        info = {}
        for k, (_, _, line, _, level) in LINES.items():
            if not plays(who, k): continue
            for name, lev, far in ((f'{who}-{k}', level, False), (f'{who}-{k}-heard', .6, True)):
                x, sr = trim(TAKES / f'{name}-{best(name)}.wav', lev, far); tmp = TAKES / 'tmp.wav.part'; sf.write(tmp, x, sr, format='WAV'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'wav', '-i', tmp, '-ar', '44100', '-b:a', '96k', OUT / f'{name}.mp3'], check=True); tmp.unlink()
                if far: info[k]['heard'] = round(len(x) / sr, 2); continue
                hop = sr // 30; env = [float(np.sqrt((x[i:i + hop] ** 2).mean())) for i in range(0, len(x), hop)]; info[k] = {'secs': round(len(x) / sr, 2), 'heard': 0, 'words': spans(x, sr, line), 'loud': [round(e / max(env), 2) for e in env]}
            print(who, k, best(f'{who}-{k}'), info[k]['secs'], info[k]['heard'], info[k]['words'])
        (OUT / f'{who}.json').write_text(json.dumps(info, ensure_ascii=False))


what, *rest = sys.argv[1:]
if what == 'cast':
    model = actor_model()
    for s in range(1, int(rest[1]) + 1): read(model, CAST / f'{rest[0]}-{s}.wav', VOICE[rest[0]], HELLO, s)
elif what == 'take': take([int(s) for s in rest if s.isdigit()], [s for s in rest if not s.isdigit()])
else: {'check': check, 'keep': keep}[what]()
