#!/usr/bin/env python3
"""Sprachaufnahmen für „Hanumans Reise“ mit Google Cloud Text-to-Speech (Chirp 3 HD).

Einmalig beim Bauen; vorhandene Dateien werden übersprungen. Ausgabe: assets/voice/<id>.mp3
  ~/pi-automation/voice/venv/bin/python3 tools/gen_voice.py
"""
import sys, pathlib, concurrent.futures as cf
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import epos
from google.cloud import texttospeech as tts

OUT = epos.ROOT / 'assets/voice'


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    c = tts.TextToSpeechClient()
    todo = {}
    for who, text in epos.all_lines():
        todo[epos.vid(who, text)] = (who, text)
    keep = set(todo)
    for f in OUT.glob('*.mp3'):                       # alte Aufnahmen aufräumen
        if f.stem not in keep:
            f.unlink()

    def one(item):
        vid, (who, text) = item
        f = OUT / f'{vid}.mp3'
        if f.exists():
            return None
        r = c.synthesize_speech(input=tts.SynthesisInput(text=text),
                                voice=tts.VoiceSelectionParams(language_code='de-DE', name=epos.SPRECHER[who]['voice']),
                                audio_config=tts.AudioConfig(audio_encoding=tts.AudioEncoding.MP3, sample_rate_hertz=24000))
        f.write_bytes(r.audio_content)
        return len(text)

    with cf.ThreadPoolExecutor(4) as ex:
        n = [x for x in ex.map(one, todo.items()) if x]
    print(f'{len(n)} neu ({sum(n)} Zeichen), {len(todo)} insgesamt')


if __name__ == '__main__':
    main()
