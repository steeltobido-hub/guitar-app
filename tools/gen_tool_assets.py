#!/usr/bin/env python3
"""Klänge für das Tool-Special: Atmo-Teppiche mit Lyria 2 (Vertex AI) und gesprochene Intros mit Chirp 3 HD.

Einmalig beim Bauen; vorhandene Dateien werden übersprungen (--neu erzwingt). Ausgabe: assets/tool/
  ~/pi-automation/voice/venv/bin/python3 tools/gen_tool_assets.py [t1 t2 ...] [--neu] [--varianten=2]

Pro Track werden zwei Lyria-Varianten erzeugt; genommen wird die, deren Klang am stärksten auf D/A
(Tonika/Quinte in Drop D) liegt, damit der Teppich zur gestimmten Gitarre passt. Danach wird der Clip
mit Überblendung zu einer nahtlosen Schleife gemacht.
"""
import base64, io, subprocess, sys, wave, pathlib, concurrent.futures as cf
import numpy as np, requests
import google.auth, google.auth.transport.requests as gtr
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from build_lessons import TOOL, ROOT

OUT = ROOT / 'assets/tool'
PROJECT, LOC = 'phoebe-517314', 'us-central1'
LYRIA = f'https://{LOC}-aiplatform.googleapis.com/v1/projects/{PROJECT}/locations/{LOC}/publishers/google/models/lyria-002:predict'
NEG = 'drums, percussion, beat, rhythm, vocals, singing, lyrics, speech, major key, happy, cheerful'
VOICE = 'de-DE-Chirp3-HD-Charon'


def token():
    cr, _ = google.auth.default(scopes=['https://www.googleapis.com/auth/cloud-platform'])
    cr.refresh(gtr.Request())
    return cr.token


def lyria(prompt, seed):
    r = requests.post(LYRIA, headers={'Authorization': 'Bearer ' + token()}, timeout=300,
                      json={'instances': [{'prompt': prompt, 'negative_prompt': NEG, 'seed': seed}], 'parameters': {}})
    r.raise_for_status()
    w = wave.open(io.BytesIO(base64.b64decode(r.json()['predictions'][0]['bytesBase64Encoded'])))
    sr, ch = w.getframerate(), w.getnchannels()
    x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32).reshape(-1, ch) / 32768
    return x, sr


def d_score(x, sr):
    """Anteil der Energie auf D und A (Tonhöhenklassen 2 und 9) zwischen 60 und 1000 Hz."""
    m = x.mean(1)
    n = 1 << 15
    acc = np.zeros(12)
    for i in range(0, len(m) - n, n // 2):
        sp = np.abs(np.fft.rfft(m[i:i + n] * np.hanning(n)))
        f = np.fft.rfftfreq(n, 1 / sr)
        k = (f > 60) & (f < 1000)
        pc = np.round(69 + 12 * np.log2(f[k] / 440)).astype(int) % 12
        np.add.at(acc, pc, sp[k] ** 2)
    acc /= acc.sum()
    return acc[2] + 0.6 * acc[9], acc


def make_loop(x, sr, fade=3.0):
    F = int(fade * sr)
    y = x[:len(x) - F].copy()
    t = np.linspace(0, 1, F)[:, None]
    y[:F] = x[:F] * np.sqrt(t) + x[len(x) - F:] * np.sqrt(1 - t)     # Ende läuft in den Anfang über
    peak = np.abs(y).max()
    return y / peak * 0.89 if peak > 0 else y


def mp3(x, sr, path):
    pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(sr), '-ac', str(x.shape[1]), '-i', '-',
                    '-ar', '44100', '-b:a', '112k', str(path)], input=pcm, check=True)


def atmo(t, neu):
    f = OUT / f"{t['id']}-atmo.mp3"
    if f.exists() and not neu:
        return f'{t["id"]}: Atmo vorhanden'
    best = None
    n = next((int(x.split('=')[1]) for x in sys.argv if x.startswith('--varianten=')), 2)
    for seed in (11, 29, 47, 83, 101, 131)[:n]:
        x, sr = lyria(t['atmo'], seed + int(t['id'][1:]))
        sc, acc = d_score(x, sr)
        if not best or sc > best[0]:
            best = (sc, x, sr, seed)
    sc, x, sr, seed = best
    mp3(make_loop(x, sr), sr, f)
    return f'{t["id"]}: Atmo D/A-Anteil {sc:.2f} (Seed {seed}), {f.stat().st_size // 1024} KB'


def intro(t, neu):
    from google.cloud import texttospeech as tts
    f = OUT / f"{t['id']}-intro.mp3"
    if f.exists() and not neu:
        return f'{t["id"]}: Intro vorhanden'
    r = tts.TextToSpeechClient().synthesize_speech(
        input=tts.SynthesisInput(text=t['intro']),
        voice=tts.VoiceSelectionParams(language_code='de-DE', name=VOICE),
        audio_config=tts.AudioConfig(audio_encoding=tts.AudioEncoding.MP3, sample_rate_hertz=24000))
    f.write_bytes(r.audio_content)
    return f'{t["id"]}: Intro {len(t["intro"])} Zeichen'


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    ids = [a for a in sys.argv[1:] if not a.startswith('--')]
    neu = '--neu' in sys.argv
    todo = [t for t in TOOL if not ids or t['id'] in ids]
    with cf.ThreadPoolExecutor(3) as ex:
        jobs = [ex.submit(intro, t, neu) for t in todo] + [ex.submit(atmo, t, neu) for t in todo]
        for j in cf.as_completed(jobs):
            try:
                print(j.result(), flush=True)
            except Exception as e:
                print('FEHLER', e, flush=True)


if __name__ == '__main__':
    main()
