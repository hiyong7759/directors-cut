"""영화 장면의 대사를 맥에서 VoxCPM2로 미리 녹음한다. 대사와 말투는 films.json에 있다. 두 주연의 기존 녹음(voices/)을 기준 목소리로 고정해 늘 같은 사람이 말하게 한다.
쓰는 법 (pip install voxcpm transformers librosa soundfile, ffmpeg 필요). 작업 파일은 WORK 폴더에 쌓인다
  python films.py take    대사마다 세 번 읽는다
  python films.py check   받아쓰기, 기준 목소리와 닮은 정도, 소리 깨짐, 빠르기를 재서 check.json에 남긴다
  python films.py keep    통과한 것 가운데 가장 닮은 것을 voices/films/ 에 넣고 voices/films.json을 쓴다. 통과한 것이 없는 대사는 빼고 알린다"""
import json, os, pathlib, re, subprocess, sys, time
import numpy as np, soundfile as sf

HERE = pathlib.Path(__file__).parent; WORK = pathlib.Path(os.environ.get('WORK', HERE / 'takes' / 'films')); OUT = HERE / 'voices' / 'films'; PLAN = json.loads((HERE / 'films.json').read_text()); TRIES = 3
letters = lambda s: re.sub('[^가-힣]', '', s)


def sound(f, rate=None):
    import librosa
    return librosa.load(f, sr=rate, mono=True)


def base(who):
    """기준 목소리. 같은 배우의 녹음 셋을 이어 붙인다"""
    f = WORK / f'base-{who}.wav'
    if not f.exists():
        parts = []
        for n in PLAN['cast'][who]: x, sr = sound(HERE / 'voices' / f'{n}.mp3', 24000); parts += [x, np.zeros(sr // 4, np.float32)]
        sf.write(f, np.concatenate(parts[:-1]), 24000)
    return f


def take():
    import torch
    if not hasattr(torch.jit, 'script'): torch.jit.script = lambda f=None, *a, **k: f if f is not None else (lambda g: g)
    from voxcpm import VoxCPM
    WORK.mkdir(parents=True, exist_ok=True); model = VoxCPM.from_pretrained('openbmb/VoxCPM2', load_denoiser=False, optimize=False); spent = made = 0
    for l in PLAN['lines']:
        for n in range(1, TRIES + 1):
            f = WORK / f"{l['id']}-{n}.wav"
            if f.exists(): continue
            torch.manual_seed(n); t = time.time(); x = model.generate(text=f"({l['how']}){l['line'].lstrip('…')}", reference_wav_path=str(base(l['who'])), cfg_value=2.0, inference_timesteps=10); spent += time.time() - t; made += len(x) / model.tts_model.sample_rate; sf.write(f, x, model.tts_model.sample_rate); print(f.name, round(len(x) / model.tts_model.sample_rate, 2), flush=True)
    if made: print(f'소리 1초에 {spent / made:.2f}초')


def check():
    import torch
    from transformers import AutoFeatureExtractor, WavLMForXVector, WhisperForConditionalGeneration, WhisperProcessor
    ear, whisper = WhisperProcessor.from_pretrained('openai/whisper-large-v3-turbo'), WhisperForConditionalGeneration.from_pretrained('openai/whisper-large-v3-turbo', dtype=torch.float32); cut, who_is = AutoFeatureExtractor.from_pretrained('microsoft/wavlm-base-plus-sv'), WavLMForXVector.from_pretrained('microsoft/wavlm-base-plus-sv', dtype=torch.float32).eval()
    def voice(x):
        with torch.no_grad(): return torch.nn.functional.normalize(who_is(**cut(x, sampling_rate=16000, return_tensors='pt')).embeddings[0], dim=0)
    home, bar = {}, {}
    for who, names in PLAN['cast'].items():
        home[who] = voice(sound(base(who), 16000)[0]); own = [float(voice(sound(HERE / 'voices' / f'{n}.mp3', 16000)[0]) @ home[who]) for n in names]; bar[who] = min(own) - 0.05; print(who, '기존 녹음끼리 닮은 정도', [round(o, 3) for o in own], '통과 기준', round(bar[who], 3))
    print('남녀끼리 닮은 정도', round(float(home['man'] @ home['woman']), 3)); done = {}
    for l in PLAN['lines']:
        for n in range(1, TRIES + 1):
            f = WORK / f"{l['id']}-{n}.wav"; raw = sf.read(f)[0]; x = sound(f, 16000)[0]; r = whisper.generate(ear(np.pad(x, (0, 32000)), sampling_rate=16000, return_tensors='pt').input_features, language='ko', task='transcribe', max_new_tokens=80); text = ear.batch_decode(r, skip_special_tokens=True)[0].strip()
            pace = len(letters(l['line'])) / max(0.1, len(x) / 16000); clip = float((np.abs(raw) > 0.985).mean()); like = float(voice(x) @ home[l['who']])
            c = done[f.stem] = {'text': text, 'said': letters(text) == letters(l['line']), 'like': round(like, 3), 'same': like >= bar[l['who']], 'clip': round(clip, 5), 'clean': clip < 0.0005 and float(np.sqrt((raw ** 2).mean())) > 0.008, 'pace': round(pace, 1), 'paced': 1.8 < pace < 10}
            c['ok'] = c['said'] and c['same'] and c['clean'] and c['paced']; print(f.stem, c, flush=True)
    (WORK / 'check.json').write_text(json.dumps(done, ensure_ascii=False, indent=1))


def keep():
    done = json.loads((WORK / 'check.json').read_text()); OUT.mkdir(parents=True, exist_ok=True); info = {}
    for l in PLAN['lines']:
        good = [(c['like'], k) for k, c in done.items() if k.rsplit('-', 1)[0] == l['id'] and c['ok']]
        if not good: print('못 고름', l['id'], l['line']); info[f"{l['who']}|{l['line']}"] = {'skip': True}; continue
        k = max(good)[1]; x, sr = sf.read(WORK / f'{k}.wav'); hop = sr // 100; e = np.array([np.sqrt((x[i:i + hop] ** 2).mean()) for i in range(0, len(x), hop)]); on = np.where(e > .03 * e.max())[0]; x = x[max(0, on[0] - 8) * hop:(on[-1] + 15) * hop].copy(); f = int(.02 * sr); x[:f] *= np.linspace(0, 1, f); x[-f:] *= np.linspace(1, 0, f)
        x *= .078 * l['gain'] / np.sqrt((x[np.abs(x) > .02 * np.abs(x).max()] ** 2).mean()); x *= min(1, .92 / np.abs(x).max()); tmp = WORK / 'tmp.wav'; sf.write(tmp, x, sr); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-ar', '44100', '-b:a', '96k', OUT / f"{l['id']}.mp3"], check=True)
        hop = sr // 30; env = [float(np.sqrt((x[i:i + hop] ** 2).mean())) for i in range(0, len(x), hop)]; info[f"{l['who']}|{l['line']}"] = {'file': f"{l['id']}.mp3", 'secs': round(len(x) / sr, 2), 'loud': [round(v / max(env), 2) for v in env]}; print('고름', k, info[f"{l['who']}|{l['line']}"]['secs'])
    (HERE / 'voices' / 'films.json').write_text(json.dumps(info, ensure_ascii=False))


if __name__ == '__main__': {'take': take, 'check': check, 'keep': keep}[sys.argv[1]]()
