# Musik-Trainer

Gitarren- und Drum-Trainer im Browser: https://steeltobido-hub.github.io/guitar-app/

## Gitarren-Trainer

- **118 Lektionen in 10 Stufen**: Leersaiten, Töne, Melodien (gemeinfreie Lieder), Akkorde, Akkordwechsel,
  Rhythmus, Riffs & Tonleitern, neue Akkorde (7er, sus, maj7, F, Hm), Lieder begleiten, Fingerpicking.
- Das Mikro hört zu: Einzeltöne per YIN, Akkorde per Chroma-Vergleich.
- **KI-Erkennung pro Saite** (Spotify Basic Pitch, läuft lokal im Browser mit TensorFlow.js): sagt bei Akkorden,
  welche Saite nicht klingt, welche stumm bleiben sollte oder auf welcher der falsche Bund gegriffen ist.
  Auf langsamen Geräten entscheidet weiter die schnelle Chroma-Erkennung, die KI liefert die Hinweise nachträglich.
- **KI-Lehrer** (optional): Mit Ganapati `/gitarre` verbinden. Ergebnisse gehen an den eigenen Pi, Gemini wertet
  aus (langsame Wechsel, fehlende Saiten, Timing) und schlägt Lektionen + eigene Übungen vor (Stufe „Für dich“).
- **Aufnahmen spenden** (optional, Einstellungen): 1-s-Akkordclips an den Pi, um die Erkennung auf die eigene
  Gitarre zu kalibrieren (`tools/ki_auswertung.py`, wöchentlicher Bericht).
- Installierbar als App (PWA), funktioniert offline.

## Entwickeln

```
python3 tools/build_lessons.py                         # js/gt-data.js aus Lektionsquellen erzeugen + prüfen
~/pi-automation/bot/venv/bin/python3 tools/gen_ki_texte.py   # Tipps/Riffs von Gemini vorschlagen lassen
python3 tools/ki_auswertung.py [--schreiben]           # Kalibrierung aus gespendeten Aufnahmen
```

Nach Änderungen an App-Dateien die Cache-Version in `sw.js` hochzählen.

## Lizenzen

- Basic-Pitch-Modell: © Spotify AB, Apache-2.0 (`model/basic-pitch/LICENSE`)
- TensorFlow.js: © Google LLC, Apache-2.0 (`vendor/tfjs/LICENSE`)
- Lieder in Stufe 3/9: gemeinfrei (Volkslieder, Traditionals, Happy Birthday seit 2017 gemeinfrei)
