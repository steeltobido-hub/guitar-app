# Musik-Trainer

Gitarren- und Drum-Trainer im Browser: https://steeltobido-hub.github.io/guitar-app/

## Gitarren-Trainer

- **118 Lektionen in 10 Stufen**: Leersaiten, Töne, Melodien (gemeinfreie Lieder), Akkorde, Akkordwechsel,
  Rhythmus, Riffs & Tonleitern, neue Akkorde (7er, sus, maj7, F, Hm), Lieder begleiten, Fingerpicking.
- Das Mikro hört zu: Einzeltöne per YIN, Akkorde per Chroma-Vergleich.
- **KI-Erkennung pro Saite** (Spotify Basic Pitch, läuft lokal im Browser mit TensorFlow.js): sagt bei Akkorden,
  welche Saite nicht klingt, welche stumm bleiben sollte oder auf welcher der falsche Bund gegriffen ist.
  Auf langsamen Geräten entscheidet weiter die schnelle Chroma-Erkennung, die KI liefert die Hinweise nachträglich.
- **Lehrer in der App**: merkt sich deine Übungen auf dem Gerät, erkennt langsame Akkordwechsel, Saiten, die
  nicht klingen, und Timing-Probleme, empfiehlt Lektionen und baut eigene Übungen (Stufe „Für dich“).
- **Abstimmung auf deine Gitarre**: Nach 30 sauberen Akkorden passt die KI-Erkennung ihre Schwellen an deine
  Gitarre und deinen Raum an. Alles bleibt auf dem Gerät, es gibt keinen Server.
- **Abenteuer „Das Klangtal“** (`abenteuer.html`): Pixel-Spiel, gesteuert mit der echten Gitarre. Einzeltöne zünden
  Laternen, bauen Brücken und öffnen das Liedtor, Akkorde brechen Käfer-Schilde, der Endgegner greift im Takt an.
  Region 1 deckt Leersaiten, erste Töne und Em/Am ab. Die Übungszeit zählt beim Lehrer mit.
- Installierbar als App (PWA), funktioniert offline.

## Entwickeln

```
python3 tools/build_lessons.py                         # js/gt-data.js aus Lektionsquellen erzeugen + prüfen
~/pi-automation/bot/venv/bin/python3 tools/gen_ki_texte.py   # Tipps/Riffs von Gemini vorschlagen lassen
```

Nach Änderungen an App-Dateien die Cache-Version in `sw.js` hochzählen.

## Lizenzen

- Basic-Pitch-Modell: © Spotify AB, Apache-2.0 (`model/basic-pitch/LICENSE`)
- TensorFlow.js: © Google LLC, Apache-2.0 (`vendor/tfjs/LICENSE`)
- Lieder in Stufe 3/9: gemeinfrei (Volkslieder, Traditionals, Happy Birthday seit 2017 gemeinfrei)
