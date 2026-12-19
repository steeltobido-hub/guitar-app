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
- **Abenteuer „Hanumans Reise“** (`abenteuer.html`): Pixel-Abenteuer nach dem Ramayana, gesteuert mit der echten
  Gitarre. Zehn Kapitel, eines pro Stufe (Kishkindha, Sprung über das Meer, Lanka, Ashoka-Hain, Lanka brennt,
  Ram Setu, Kumbhakarna, Heilkräuter, Ravana, Heimkehr nach Ayodhya). Töne zünden Lampen und bauen Brücken,
  Akkorde brechen Schilde, Endgegner greifen im Takt an. Mit Sprechern; die Übungszeit zählt beim Lehrer mit.
- **Songs mit Band** (Reiter „🎸 Songs“, 18 Songs): Akkordfolgen bekannter Einsteiger-Songs (Zombie, Knockin' on Heaven's Door,
  Wonderwall, Wish You Were Here, Let It Be, Stand By Me …) mit Begleitband aus dem Browser (`js/gt-band.js`): Schlagzeug,
  Bass, Orgel/Klavier/Streicher, Chor, bei gemeinfreien Liedern zusätzlich eine Melodiestimme. **Jam** = Band läuft endlos,
  **Im Takt** = Einzähler, einsteigen, Bewertung. Ohne Kopfhörer spielen beim Bewerten nur Schlagzeug und Bass.
- Installierbar als App (PWA), funktioniert offline.

## Entwickeln

```
python3 tools/epos.py                                    # Geschichte → js/epos-data.js
~/pi-automation/voice/venv/bin/python3 tools/gen_voice.py   # Stimmen (Google Chirp 3 HD) → assets/voice
~/pi-automation/voice/venv/bin/python3 tools/gen_assets.py  # Bilder (Gemini-Bildmodell) holen, dann:
python3 tools/gen_assets.py                               # zuschneiden → assets/bg, assets/spr
python3 tools/build_lessons.py                         # js/gt-data.js aus Lektionsquellen erzeugen + prüfen
~/pi-automation/bot/venv/bin/python3 tools/gen_ki_texte.py   # Tipps/Riffs von Gemini vorschlagen lassen
```

Nach Änderungen an App-Dateien die Cache-Version in `sw.js` hochzählen.

## Lizenzen

- Basic-Pitch-Modell: © Spotify AB, Apache-2.0 (`model/basic-pitch/LICENSE`)
- TensorFlow.js: © Google LLC, Apache-2.0 (`vendor/tfjs/LICENSE`)
- Songs mit Band: nur die Akkordfolgen (nicht schutzfähig), keine Melodien, Texte, Riffs oder Aufnahmen; Gesang nur bei gemeinfreien Liedern
- Lieder in Stufe 3/9: gemeinfrei (Volkslieder, Traditionals, Happy Birthday seit 2017 gemeinfrei)
