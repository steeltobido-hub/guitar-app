#!/usr/bin/env python3
"""Erzeugt js/gt-data.js (Akkorde, Stufen, Lektionen) für den Gitarren-Trainer.

Quellen:
  - CHORDS / Übungsgeneratoren / LIEDER: hier im Skript
  - lessons/ki-texte.json: Titel-/Tipp-Texte und eigene Riffs, von Gemini vorgeschlagen
    (tools/gen_ki_texte.py), werden hier geprüft und nur übernommen, wenn sie gültig sind.

Jede Lektion wird validiert (Saiten, Bünde, Akkorde, Dauern, Anschlagmuster). Ungültiges bricht ab.
Aufruf:  python3 tools/build_lessons.py
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SN = ["E", "A", "D", "G", "H", "e"]
OPEN = [40, 45, 50, 55, 59, 64]
NN = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "H"]

# ---------- Akkorde: Bünde (E A D G H e, -1 = stumm), Finger (1 Zeige … 4 kleiner), Tipp ----------
CHORDS = {
    "Em":   ([0, 2, 2, 0, 0, 0], [0, 2, 3, 0, 0, 0], "Mittelfinger (2) auf A, Ringfinger (3) auf D, beide im 2. Bund. Alle sechs Saiten anschlagen."),
    "Am":   ([-1, 0, 2, 2, 1, 0], [-1, 0, 2, 3, 1, 0], "Zeigefinger (1) H-Saite 1. Bund, Mittel (2) D und Ring (3) G im 2. Bund. Tiefe E-Saite auslassen."),
    "C":    ([-1, 3, 2, 0, 1, 0], [-1, 3, 2, 0, 1, 0], "Ring (3) A-Saite 3. Bund, Mittel (2) D 2. Bund, Zeige (1) H 1. Bund. Ab der A-Saite anschlagen."),
    "G":    ([3, 2, 0, 0, 0, 3], [2, 1, 0, 0, 0, 3], "Mittel (2) tiefe E 3. Bund, Zeige (1) A 2. Bund, Ring (3) hohe e 3. Bund. Alle Saiten."),
    "D":    ([-1, -1, 0, 2, 3, 2], [-1, -1, 0, 1, 3, 2], "Zeige (1) G 2. Bund, Mittel (2) e 2. Bund, Ring (3) H 3. Bund. Nur die vier dünnen Saiten."),
    "A":    ([-1, 0, 2, 2, 2, 0], [-1, 0, 1, 2, 3, 0], "Zeige, Mittel, Ring nebeneinander im 2. Bund auf D, G, H. Ab der A-Saite anschlagen."),
    "E":    ([0, 2, 2, 1, 0, 0], [0, 2, 3, 1, 0, 0], "Zeige (1) G 1. Bund, Mittel (2) A und Ring (3) D im 2. Bund. Alle Saiten."),
    "Dm":   ([-1, -1, 0, 2, 3, 1], [-1, -1, 0, 2, 3, 1], "Zeige (1) e 1. Bund, Mittel (2) G 2. Bund, Ring (3) H 3. Bund. Nur die vier dünnen Saiten."),
    "E7":   ([0, 2, 0, 1, 0, 0], [0, 2, 0, 1, 0, 0], "Wie E, nur der Ringfinger bleibt weg: Mittel (2) A 2. Bund, Zeige (1) G 1. Bund. Alle Saiten."),
    "A7":   ([-1, 0, 2, 0, 2, 0], [-1, 0, 2, 0, 3, 0], "Mittel (2) D 2. Bund, Ring (3) H 2. Bund, G-Saite bleibt leer. Ab der A-Saite."),
    "D7":   ([-1, -1, 0, 2, 1, 2], [-1, -1, 0, 2, 1, 3], "Zeige (1) H 1. Bund, Mittel (2) G 2. Bund, Ring (3) e 2. Bund. Nur die vier dünnen Saiten."),
    "G7":   ([3, 2, 0, 0, 0, 1], [3, 2, 0, 0, 0, 1], "Ring (3) tiefe E 3. Bund, Mittel (2) A 2. Bund, Zeige (1) hohe e 1. Bund. Alle Saiten."),
    "C7":   ([-1, 3, 2, 3, 1, 0], [-1, 3, 2, 4, 1, 0], "Wie C, dazu der kleine Finger (4) auf G im 3. Bund. Ab der A-Saite."),
    "H7":   ([-1, 2, 1, 2, 0, 2], [-1, 2, 1, 3, 0, 4], "Mittel (2) A 2. Bund, Zeige (1) D 1. Bund, Ring (3) G 2. Bund, kleiner Finger (4) e 2. Bund. H bleibt leer."),
    "Am7":  ([-1, 0, 2, 0, 1, 0], [-1, 0, 2, 0, 1, 0], "Wie Am ohne Ringfinger: Mittel (2) D 2. Bund, Zeige (1) H 1. Bund. Ab der A-Saite."),
    "Em7":  ([0, 2, 0, 0, 0, 0], [0, 2, 0, 0, 0, 0], "Nur ein Finger: Mittel (2) auf A im 2. Bund. Alle Saiten."),
    "Cmaj7": ([-1, 3, 2, 0, 0, 0], [-1, 3, 2, 0, 0, 0], "Wie C, aber der Zeigefinger geht weg, H bleibt leer. Klingt weich und verträumt."),
    "Dmaj7": ([-1, -1, 0, 2, 2, 2], [-1, -1, 0, 1, 2, 3], "Zeige, Mittel, Ring im 2. Bund auf G, H, e (Treppe nach rechts versetzt). Nur vier Saiten."),
    "Fmaj7": ([-1, -1, 3, 2, 1, 0], [-1, -1, 3, 2, 1, 0], "Ring (3) D 3. Bund, Mittel (2) G 2. Bund, Zeige (1) H 1. Bund, e leer. Die leichte Vorstufe zu F."),
    "Asus2": ([-1, 0, 2, 2, 0, 0], [-1, 0, 1, 2, 0, 0], "Wie A, aber H bleibt leer: Zeige (1) D, Mittel (2) G, beide 2. Bund."),
    "Asus4": ([-1, 0, 2, 2, 3, 0], [-1, 0, 1, 2, 3, 0], "Zeige (1) D und Mittel (2) G im 2. Bund, Ring (3) H im 3. Bund."),
    "Dsus2": ([-1, -1, 0, 2, 3, 0], [-1, -1, 0, 1, 3, 0], "Wie D, aber hohe e leer: Zeige (1) G 2. Bund, Ring (3) H 3. Bund."),
    "Dsus4": ([-1, -1, 0, 2, 3, 3], [-1, -1, 0, 1, 3, 4], "Wie D, dazu der kleine Finger (4) auf e im 3. Bund."),
    "Cadd9": ([-1, 3, 2, 0, 3, 0], [-1, 2, 1, 0, 3, 0], "Mittel (2) A 3. Bund, Zeige (1) D 2. Bund, Ring (3) H 3. Bund. Passt super zu G."),
    "F":    ([-1, -1, 3, 2, 1, 1], [-1, -1, 3, 2, 1, 1], "Kleines F: Zeigefinger (1) liegt flach über H und e im 1. Bund, Mittel (2) G 2. Bund, Ring (3) D 3. Bund."),
    "Hm":   ([-1, 2, 4, 4, 3, 2], [-1, 1, 3, 4, 2, 1], "Barré: Zeigefinger (1) flach über A bis e im 2. Bund, Mittel (2) H 3., Ring (3) D 4., kleiner Finger (4) G 4. Bund."),
    "Fbarre": ([1, 3, 3, 2, 1, 1], [1, 3, 4, 2, 1, 1], "Großes F (Barré): Zeigefinger flach über alle Saiten im 1. Bund, darauf die E-Form mit Mittel, Ring, kleinem Finger."),
    "Em7w": ([0, 2, 2, 0, 3, 3], [0, 1, 2, 0, 3, 4], "Em7 mit Anker: Zeige (1) A und Mittel (2) D im 2. Bund, Ring (3) H und kleiner Finger (4) e im 3. Bund. Ring und kleiner Finger bleiben bei den nächsten Griffen liegen."),
    "Gw":   ([3, 2, 0, 0, 3, 3], [2, 1, 0, 0, 3, 4], "G mit Anker: Mittel (2) tiefe E 3. Bund, Zeige (1) A 2. Bund, Ring (3) H und kleiner Finger (4) e im 3. Bund."),
    "Cadd9w": ([-1, 3, 2, 0, 3, 3], [-1, 2, 1, 0, 3, 4], "Cadd9 mit Anker: Mittel (2) A 3. Bund, Zeige (1) D 2. Bund, Ring (3) H und kleiner Finger (4) e im 3. Bund."),
    "A7sus4": ([-1, 0, 2, 0, 3, 3], [-1, 0, 2, 0, 3, 4], "Mittel (2) D 2. Bund, Ring (3) H und kleiner Finger (4) e im 3. Bund. Ab der A-Saite anschlagen."),
}
CHORD_LABEL = {"Fbarre": "F", "Em7w": "Em7", "Gw": "G", "Cadd9w": "Cadd9"}          # Anzeige-Name ≠ Schlüssel

STAGES = {
    1: "Stufe 1 · Leersaiten", 2: "Stufe 2 · Erste Töne", 3: "Stufe 3 · Melodien",
    4: "Stufe 4 · Erste Akkorde", 5: "Stufe 5 · Akkordwechsel", 6: "Stufe 6 · Rhythmus",
    7: "Stufe 7 · Riffs & Tonleitern", 8: "Stufe 8 · Neue Akkorde", 9: "Stufe 9 · Lieder begleiten",
    10: "Stufe 10 · Fingerpicking", 12: "Special · Im Stil von Tool", 13: "Songs mit Band",
}

# ---------- bisherige 15 Lektionen (IDs bleiben, damit Fortschritt erhalten bleibt) ----------
OLD = [
 dict(id='o1', stage=1, title='Leersaiten', bpm=60, seq='E0 E0 E0 E0 A0 A0 A0 A0 D0 D0 D0 D0 G0 G0 G0 G0 H0 H0 H0 H0 e0 e0 e0 e0', tip='Nichts greifen, nur anschlagen. Von der dicken tiefen E-Saite bis zur dünnen hohen e-Saite.'),
 dict(id='o2', stage=1, title='Saiten finden', bpm=60, seq='E0 A0 D0 G0 H0 e0 H0 G0 D0 A0 E0/2 e0 H0 e0 G0 e0 D0/2', tip='Saiten wechseln, möglichst ohne hinzuschauen.'),
 dict(id='f1', stage=2, title='e-Saite: E F G', bpm=60, seq='e0 e1 e3 e1 e0 e1 e3/2 e3 e1 e0 e1 e0/4', tip='Zeigefinger in den 1. Bund (F), Ringfinger in den 3. Bund (G). Knapp hinter dem Bundstäbchen drücken.'),
 dict(id='f2', stage=2, title='H-Saite: H C D', bpm=60, seq='H0 H1 H3 H1 H0 H1 H3/2 e0 e1 e3 e1 e0 H3 H1 H0/2', tip='Gleicher Griff wie auf der e-Saite, eine Saite tiefer. Danach wechselst du zwischen beiden.'),
 dict(id='m1', stage=3, title='Alle meine Entchen', bpm=80, seq='A3 D0 D2 D3 G0/2 G0/2 G2 G2 G2 G2 G0/4 G2 G2 G2 G2 G0/4 D3 D3 D3 D3 D2/2 D2/2 D0 D0 D0 D0 A3/4', tip='Deine erste Melodie. C = A-Saite 3. Bund, D und E auf der D-Saite, G und A auf der G-Saite.'),
 dict(id='m2', stage=3, title='Ode an die Freude', bpm=80, seq='D2 D2 D3 G0 G0 D3 D2 D0 A3 A3 D0 D2 D2/1.5 D0/0.5 D0/2', tip='Beethoven, mit denselben Tönen wie die Entchen.'),
 dict(id='c1', stage=4, title='Em ↔ Am', bpm=70, strum='D---D---', seq='[Em]/4 [Am]/4 [Em]/4 [Am]/4', tip='Die zwei einfachsten Akkorde. Die Finger behalten fast dieselbe Form und rutschen nur eine Saite weiter. Anschlag: zwei Abschläge pro Akkord, so bleibt Zeit zum Umgreifen.'),
 dict(id='c2', stage=4, title='A ↔ D', bpm=70, strum='D-D-D-D-', seq='[A]/4 [D]/4 [A]/4 [D]/4', tip='Bei D nur die vier dünnen Saiten anschlagen. Anschlag: auf jeder Zahl einmal runter.'),
 dict(id='c3', stage=5, title='C ↔ G', bpm=70, strum='D---D---', seq='[C]/4 [G]/4 [C]/4 [G]/4', tip='Der schwierigste Wechsel hier. Erst langsam im Warte-Modus.'),
 dict(id='c4', stage=5, title='G D Em C', bpm=70, strum='D-D-D-D-', seq='[G]/4 [D]/4 [Em]/4 [C]/4 [G]/4 [D]/4 [Em]/4 [C]/4', tip='Mit diesen vier Akkorden kannst du hunderte Popsongs begleiten.'),
 dict(id='c5', stage=6, title='Pop-Rhythmus', bpm=70, strum='D-DU-UDU', seq='[G]/4 [D]/4 [Em]/4 [C]/4 [G]/4 [D]/4 [Em]/4 [C]/4', tip='Das klassische Pop-Muster: ↓ · ↓↑ · ↑↓↑. Der Arm pendelt die ganze Zeit weiter, auch dort, wo er die Saiten nicht trifft.'),
 dict(id='r1', stage=7, title='Pentatonik-Treppe', bpm=70, seq='E0 E3 A0 A2 D0 D2 G0 G2 H0 H3 e0 e3/2 e3 e0 H3 H0 G2 G0 D2 D0 A2 A0 E3 E0/2', tip='Die E-Moll-Pentatonik: aus diesen Tönen sind fast alle Rock-Riffs gebaut. 2. Bund = Mittelfinger, 3. Bund = Ringfinger.'),
 dict(id='r2', stage=7, title='Nachtwanderer (Clean-Riff)', bpm=80, seq='E0/0.5 H0/0.5 G0/0.5 H0/0.5 E0/0.5 H0/0.5 G0/0.5 H0/0.5 A0/0.5 H0/0.5 G0/0.5 H0/0.5 A2/0.5 H0/0.5 G0/0.5 H0/0.5 E0/0.5 H0/0.5 G0/0.5 H0/0.5 D2/0.5 H0/0.5 G0/0.5 H0/0.5 A2/0.5 G0/0.5 D2/0.5 A0/0.5 E0/2', tip='Ein ruhiger, cleaner Riff: der Basston wechselt, dazwischen immer G- und H-Saite. Saiten ausklingen lassen, nur die rechte Hand arbeitet.'),
 dict(id='r3', stage=7, title='Galopp in E', bpm=70, seq='E0/0.5 E0/0.25 E0/0.25 E3/1 E0/0.5 E0/0.25 E0/0.25 A0/1 E0/0.5 E0/0.25 E0/0.25 A2/0.5 A3/0.5 A2/1 E0/0.5 E0/0.25 E0/0.25 E3/0.5 E0/0.5 E0/2', tip='Metal-Galopp: „lang-kurz-kurz“ auf der leeren E-Saite. Kurze, kontrollierte Schläge nah an der Saite, Handballen leicht auf den Saiten am Steg (Palm Mute).'),
 dict(id='r4', stage=7, title='Boogie in A', bpm=80, seq='A0/0.5 D2/0.5 A0/0.5 D2/0.5 A0/0.5 D4/0.5 A0/0.5 D4/0.5 A0/0.5 D2/0.5 A0/0.5 D2/0.5 A0/0.5 D4/0.5 A0/0.5 D4/0.5 D0/0.5 G2/0.5 D0/0.5 G2/0.5 D0/0.5 G4/0.5 D0/0.5 G4/0.5 A0/0.5 D2/0.5 A0/0.5 D2/0.5 A0/0.5 D4/0.5 A0/0.5 D4/0.5 E0/0.5 A2/0.5 E0/0.5 A2/0.5 E0/0.5 A4/0.5 E0/0.5 A4/0.5 A0/2', tip='Der klassische Blues-Boogie: leere Saite plus 2. und 4. Bund im Wechsel. Für den 4. Bund den kleinen Finger nehmen.'),
]


# ---------- Hilfen ----------
def note_midi(name):
    """'C4', 'F#3', 'H3' -> MIDI (C4 = 60)."""
    m = re.fullmatch(r"([A-H])(#|b)?(-?\d)", name)
    if not m:
        raise ValueError(f"Tonname? {name}")
    base = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "H": 11, "B": 10}[m.group(1)]
    acc = {"#": 1, "b": -1, None: 0}[m.group(2)]
    return 12 * (int(m.group(3)) + 1) + base + acc


def place(midi, prev=None):
    """Ton -> (Saite, Bund) in der ersten Lage (Bund 0–4). Bevorzugt die Saite nahe am vorigen Ton."""
    opts = [(s, midi - OPEN[s]) for s in range(6) if 0 <= midi - OPEN[s] <= 4]
    if not opts:
        raise ValueError(f"Ton {midi} liegt nicht in der ersten Lage")
    if prev is not None:
        opts.sort(key=lambda o: (abs(o[0] - prev[0]), o[1] == 4, -o[1]))
    else:
        opts.sort(key=lambda o: (o[1] == 4, -o[0]))
    # Leere Saite nur, wenn kein gegriffener Ton auf der tieferen Saite naheliegt – einfach halten:
    return opts[0]


def melody(spec, shift=0):
    """'C4 D4 E4/2 …' (Tonname/Dauer in Schlägen) -> Lektions-Sequenz in Tab-Notation."""
    out, prev = [], None
    for tok in spec.split():
        name, _, d = tok.partition("/")
        s, f = place(note_midi(name) + shift, prev)
        prev = (s, f)
        out.append(f"{SN[s]}{f}" + (f"/{d}" if d else ""))
    return " ".join(out)


def chords(*names, beats=4, rep=1):
    return " ".join(f"[{n}]/{beats}" for _ in range(rep) for n in names)


# ---------- Generierte Übungen ----------
def gen():
    L = []
    add = lambda **kw: L.append(kw)

    # Stufe 1
    add(id="o3", stage=1, title="Saiten-Pendel", bpm=60, seq="E0 e0 A0 H0 D0 G0 D0 G0 A0 H0 E0 e0/2 E0 A0 D0 G0 H0 e0/2",
        tip="Immer abwechselnd eine dicke und eine dünne Saite: so findet die rechte Hand die Saiten blind.")
    add(id="o4", stage=1, title="Ruhig zählen", bpm=60, seq="E0/2 E0/2 A0/2 A0/2 D0 D0 D0/2 G0 G0 G0/2 H0/4 e0/4",
        tip="Lange und kurze Töne: zähl laut „1, 2, 3, 4“ mit und lass die langen Töne klingen.")

    # Stufe 2: Töne auf jeder Saite, Spinne
    for sid, s, names in (("f3", "G", "A H C"), ("f4", "D", "E F G"), ("f5", "A", "H C D"), ("f6", "E", "F G A")):
        add(id=sid, stage=2, title=f"{s}-Saite: Bund 0–3", bpm=60,
            seq=f"{s}0 {s}2 {s}3 {s}2 {s}0 {s}2 {s}3/2 {s}3 {s}2 {s}0 {s}2 {s}0/4" if s in "GDA" else f"{s}0 {s}1 {s}3 {s}1 {s}0 {s}1 {s}3/2 {s}3 {s}1 {s}0 {s}1 {s}0/4",
            tip=f"Auf der {s}-Saite: {names}. Ein Finger pro Bund, Daumen hinten am Hals.")
    add(id="sp1", stage=2, title="Spinne 1-2-3-4 (hoch)", bpm=60,
        seq=" ".join(f"{s}{f}" for s in "EADGHe" for f in (1, 2, 3, 4)) + "/2",
        tip="Die Fingerübung schlechthin: jeder Finger hat seinen Bund (1 Zeige … 4 kleiner Finger). Langsam und sauber, nichts darf schnarren.")
    add(id="sp2", stage=2, title="Spinne 4-3-2-1 (runter)", bpm=60,
        seq=" ".join(f"{s}{f}" for s in "eHGDAE" for f in (4, 3, 2, 1)) + "/2",
        tip="Rückwärts von der hohen e-Saite: der kleine Finger zuerst. Finger, die gerade nicht spielen, bleiben dicht über den Saiten.")
    add(id="sp3", stage=2, title="Chromatik 1-3-2-4", bpm=60,
        seq=" ".join(f"{s}{f}" for s in "EADG" for f in (1, 3, 2, 4)) + "/2",
        tip="Gemischte Reihenfolge trainiert die Unabhängigkeit der Finger. Ziel: gleichmäßig, nicht schnell.")
    add(id="ln1", stage=2, title="Töne der ersten Lage", bpm=60,
        seq=melody("E2 F2 G2 A2 H2 C3 D3 E3 F3 G3 A3 H3 C4 D4 E4 F4 G4/2 F4 E4 D4 C4 H3 A3 G3 F3 E3 D3 C3 H2 A2 G2 F2 E2/2"),
        tip="Alle Stammtöne von der tiefen E- bis zur hohen e-Saite (H = englisch B). Sprich den Ton leise mit.")

    # Stufe 4: Akkorde einzeln
    for i, c in enumerate(["Em", "E", "Am", "A", "D", "G", "C", "Dm", "E7", "A7", "D7", "G7"]):
        add(id=f"a_{c}", stage=4, title=f"Akkord {c}", bpm=60, strum="D-------", seq=chords(c, rep=4),
            tip=CHORDS[c][2] + " Greifen, anschlagen, klingen lassen. Die KI sagt dir, welche Saite nicht sauber klingt.")

    # Stufe 5: Wechsel-Drills (je 4 Schläge, dann je 2 Schläge)
    pairs = [("Em", "G"), ("G", "C"), ("C", "Am"), ("Am", "Dm"), ("D", "G"), ("A", "E"), ("E", "Am"),
             ("D", "A7"), ("G", "D7"), ("E7", "A"), ("Am", "E7"), ("C", "G7")]
    for a, b in pairs:
        add(id=f"w_{a}_{b}", stage=5, title=f"{a} ↔ {b}", bpm=70, strum="D---D---", seq=chords(a, b, rep=4),
            tip=f"Wechsel {a} ↔ {b}. Erst die Finger, die gleich bleiben oder nur rutschen, dann der Rest. Kurz vor dem Wechsel schon lösen.")
    for a, b in (("G", "C"), ("C", "Am"), ("D", "G"), ("Em", "C")):
        add(id=f"ws_{a}_{b}", stage=5, title=f"{a} ↔ {b} schnell", bpm=70, strum="D-D-", seq=chords(a, b, beats=2, rep=6),
            tip=f"Jetzt nur zwei Schläge pro Akkord. Wenn es hakt: im Warte-Modus anfangen, dann im Takt mit 60 BPM.")
    add(id="w_1645", stage=5, title="C Am Dm G (50er-Folge)", bpm=70, strum="D-D-D-D-", seq=chords("C", "Am", "Dm", "G", rep=2),
        tip="Die „50er-Jahre“-Folge ohne F: C Am Dm G. Klingt nach alten Schlagern und Doo-Wop.")
    add(id="w_blues", stage=5, title="Blues in A (7er)", bpm=70, strum="D-D-D-D-",
        seq="[A7]/4 [A7]/4 [A7]/4 [A7]/4 [D7]/4 [D7]/4 [A7]/4 [A7]/4 [E7]/4 [D7]/4 [A7]/4 [E7]/4",
        tip="Der 12-Takt-Blues: vier Takte A7, zwei D7, zwei A7, dann E7 D7 A7 E7. Das Fundament von Rock ’n’ Roll.")

    # Stufe 6: Rhythmus-Muster
    pats = [("rh1", "D-D-D-D-", "Viertel", "Gleichmäßig auf jede Zahl runter. Fuß mitwippen."),
            ("rh2", "DUDUDUDU", "Achtel", "Runter auf der Zahl, hoch auf dem „+“. Locker aus dem Handgelenk, leichter Anschlag."),
            ("rh3", "D-DUD-DU", "Folk-Rhythmus", "↓ · ↓↑ ↓ · ↓↑: das Lagerfeuer-Muster. Die Pausen sind Luftschläge."),
            ("rh4", "D-DU-UDU", "Pop-Rhythmus 2", "Wie im Pop-Rhythmus, jetzt mit anderen Akkorden."),
            ("rh5", "D--UD-D-", "Synkope", "↓ · · ↑ ↓ · ↓ ·: der Aufschlag auf „2+“ gibt den Schwung."),
            ("rh6", "--D---D-", "Offbeat (Reggae)", "Nur auf 2 und 4 kurz anschlagen und sofort abdämpfen: Hand leicht auf die Saiten legen.")]
    progs = [("G", "C", "D", "G"), ("Am", "G", "C", "E"), ("C", "G", "Am", "Em"), ("D", "A", "Em", "G"), ("Em", "C", "G", "D"), ("A", "D", "E7", "A")]
    for (pid, pat, name, tip), prog in zip(pats, progs):
        add(id=pid, stage=6, title=f"{name}: {' '.join(prog)}", bpm=70, strum=pat, seq=chords(*prog, rep=2), tip=tip)

    # Stufe 7: Tonleitern
    add(id="sc1", stage=7, title="C-Dur-Tonleiter", bpm=70, seq=melody("C3 D3 E3 F3 G3 A3 H3 C4/2 C4 H3 A3 G3 F3 E3 D3 C3/2"),
        tip="Do Re Mi … in der ersten Lage. Grundlage für Melodien in C.")
    add(id="sc2", stage=7, title="G-Dur-Tonleiter", bpm=70, seq=melody("G2 A2 H2 C3 D3 E3 F#3 G3/2 G3 F#3 E3 D3 C3 H2 A2 G2/2"),
        tip="Wie C-Dur, nur mit F# statt F (D-Saite 4. Bund, kleiner Finger).")
    add(id="sc3", stage=7, title="A-Moll-Pentatonik", bpm=70, seq="A0 A3 D0 D2 G0 G2 H1 H3 e0 e3/2 e3 e0 H3 H1 G2 G0 D2 D0 A3 A0/2",
        tip="Die Blues- und Rock-Tonleiter in A. Fünf Töne, nichts klingt falsch.")
    add(id="sc4", stage=7, title="E-Blues-Tonleiter", bpm=70, seq="E0 E3 A0 A1 A2 D0 D2 G0 G2 G3 H0 H3 e0 e3/2",
        tip="Pentatonik plus „Blue Note“ (A1, G3): der Ton, der nach Blues klingt.")

    # Stufe 8: neue Akkorde
    for c in ["Am7", "Em7", "Cmaj7", "Fmaj7", "Asus2", "Asus4", "Dsus2", "Dsus4", "Cadd9", "C7", "H7", "F"]:
        add(id=f"a_{c}", stage=8, title=f"Akkord {c}", bpm=60, strum="D-------", seq=chords(c, rep=4),
            tip=CHORDS[c][2])
    add(id="n_dsus", stage=8, title="D Dsus4 D Dsus2", bpm=70, strum="D-D-D-D-", seq=chords("D", "Dsus4", "D", "Dsus2", beats=2, rep=3),
        tip="Nur ein Finger bewegt sich auf der hohen e-Saite: so klingen viele Gitarren-Intros.")
    add(id="n_gcadd9", stage=8, title="G ↔ Cadd9", bpm=70, strum="D-DU-UDU", seq=chords("G", "Cadd9", rep=4),
        tip="Mittel- und Zeigefinger rutschen als Paar eine Saite zur dünnen Seite, der Ringfinger geht von e3 auf H3. Klingt sofort nach Akustik-Pop.")
    add(id="n_cfmaj7", stage=8, title="C ↔ Fmaj7", bpm=70, strum="D-D-D-D-", seq=chords("C", "Fmaj7", rep=4),
        tip="Der weiche Weg zu F: alle drei Finger rutschen eine Saite höher.")
    add(id="n_amf", stage=8, title="Am ↔ F", bpm=60, strum="D---D---", seq=chords("Am", "F", rep=4),
        tip="Das kleine F: Zeigefinger flach über H und e. Wenn die e-Saite nicht klingt, den Zeigefinger etwas weiter rollen.")
    add(id="n_emh7", stage=8, title="Em ↔ H7", bpm=60, strum="D---D---", seq=chords("Em", "H7", rep=4),
        tip="Der typische Moll-Schluss in E. Der Mittelfinger bleibt auf der A-Saite im 2. Bund liegen.")
    add(id="a_Hm", stage=8, title="Akkord Hm (Barré)", bpm=60, strum="D-------", seq=chords("Hm", rep=4),
        tip=CHORDS["Hm"][2] + " Der erste Barré-Griff: nicht verzweifeln, das dauert ein paar Wochen.")
    add(id="n_dhm", stage=8, title="D ↔ Hm", bpm=60, strum="D---D---", seq=chords("D", "Hm", rep=4),
        tip="D und Hm teilen sich viel Klang. Zielübung für den ersten Barré.")
    return L


# ---------- Lieder (gemeinfrei) ----------
SONGS = [
    ("s_haenschen", "Hänschen klein", 90,
     "G3 E3 E3/2 F3 D3 D3/2 C3 D3 E3 F3 G3 G3 G3/2 G3 E3 E3/2 F3 D3 D3/2 C3 E3 G3 G3 C3/4",
     "Volkslied, mit G, E, F, D, C. Bei den halben Noten (lang) bis „2“ zählen."),
    ("s_jakob", "Bruder Jakob", 90,
     "C3 D3 E3 C3 C3 D3 E3 C3 E3 F3 G3/2 E3 F3 G3/2 G3/0.5 A3/0.5 G3/0.5 F3/0.5 E3 C3 G3/0.5 A3/0.5 G3/0.5 F3/0.5 E3 C3 C3 G2 C3/2 C3 G2 C3/2",
     "Kanon: Wenn du es kannst, spielt jemand anders zeitversetzt mit."),
    ("s_twinkle", "Morgen kommt der Weihnachtsmann", 90,
     "C3 C3 G3 G3 A3 A3 G3/2 F3 F3 E3 E3 D3 D3 C3/2 G3 G3 F3 F3 E3 E3 D3/2 G3 G3 F3 F3 E3 E3 D3/2 C3 C3 G3 G3 A3 A3 G3/2 F3 F3 E3 E3 D3 D3 C3/2",
     "Die Melodie kennt jeder (auch „Twinkle Twinkle“). Achtung beim Sprung von C hoch zum G."),
    ("s_mary", "Mary Had a Little Lamb", 100,
     "E3 D3 C3 D3 E3 E3 E3/2 D3 D3 D3/2 E3 G3 G3/2 E3 D3 C3 D3 E3 E3 E3 E3 D3 D3 E3 D3 C3/4",
     "Nur vier Töne: C, D, E, G. Gut zum Lockerwerden."),
    ("s_london", "London Bridge", 100,
     "G3/1.5 A3/0.5 G3 F3 E3 F3 G3/2 D3 E3 F3/2 E3 F3 G3/2 G3/1.5 A3/0.5 G3 F3 E3 F3 G3/2 D3/2 G3 E3 C3/2",
     "Punktierter Rhythmus am Anfang: lang-kurz („Lon-don“)."),
    ("s_saints", "When the Saints Go Marching In", 110,
     "C3 E3 F3 G3/4 C3 E3 F3 G3/4 C3 E3 F3 G3/2 E3/2 C3/2 E3/2 D3/4 E3 E3 D3 C3/3 C3 E3 G3/2 G3 F3/3 E3 F3 G3/2 E3/2 C3/2 D3/2 C3/4",
     "New-Orleans-Klassiker. Die langen Töne wirklich aushalten."),
    ("s_jingle", "Jingle Bells", 110,
     "E3 E3 E3/2 E3 E3 E3/2 E3 G3 C3/1.5 D3/0.5 E3/4 F3 F3 F3/1.5 F3/0.5 F3 E3 E3 E3/0.5 E3/0.5 E3 D3 D3 E3 D3/2 G3/2 E3 E3 E3/2 E3 E3 E3/2 E3 G3 C3/1.5 D3/0.5 E3/4 F3 F3 F3/1.5 F3/0.5 F3 E3 E3 E3/0.5 E3/0.5 G3 G3 F3 D3 C3/4",
     "Der Refrain. Drei gleiche Töne hintereinander: jeder Anschlag einzeln."),
    ("s_kumbaya", "Kumbaya", 90,
     "C3 E3 G3 G3/2 G3 A3 A3 G3/2 C3 E3 G3 G3/2 G3 F3 E3 D3/2 C3 E3 G3 G3/2 G3 A3 A3 G3/2 F3 E3 D3 D3 C3/4",
     "Ruhiges Lagerfeuerlied. Schön gebunden spielen."),
    ("s_yankee", "Yankee Doodle", 110,
     "C3 C3 D3 E3 C3 E3 D3 G2 C3 C3 D3 E3 C3/2 H2/2 C3 C3 D3 E3 F3 E3 D3 C3 H2 G2 A2 H2 C3/2 C3/2",
     "Flott und fröhlich. Das tiefe G und H liegen auf der E- und A-Saite."),
    ("s_auld", "Auld Lang Syne", 80,
     "G2 C3/1.5 C3/0.5 C3 E3 D3/1.5 C3/0.5 D3 E3 C3/1.5 C3/0.5 E3 G3 A3/3 A3 G3/1.5 E3/0.5 E3 C3 D3/1.5 C3/0.5 D3 E3/0.5 D3/0.5 C3/1.5 A2/0.5 A2 G2 C3/3",
     "Das Silvesterlied. Startet mit einem Auftakt auf dem tiefen G."),
    ("s_birthday", "Happy Birthday", 90,
     "G3/0.75 G3/0.25 A3 G3 C4 H3/2 G3/0.75 G3/0.25 A3 G3 D4 C4/2 G3/0.75 G3/0.25 G4 E4 C4 H3 A3/2 F4/0.75 F4/0.25 E4 C4 D4 C4/2",
     "Gemeinfrei seit 2017. Der hohe Ton auf „lie-ber“ ist das G auf der e-Saite (3. Bund)."),
    ("s_stille", "Stille Nacht", 70,
     "G3/1.5 A3/0.5 G3 E3/3 G3/1.5 A3/0.5 G3 E3/3 D4/2 D4 H3/3 C4/2 C4 G3/3 A3/2 A3 C4/1.5 H3/0.5 A3 G3/1.5 A3/0.5 G3 E3/3 A3/2 A3 C4/1.5 H3/0.5 A3 G3/1.5 A3/0.5 G3 E3/3 D4/2 D4 F4/1.5 D4/0.5 H3 C4/3 E4/3 C4/1.5 G3/0.5 E3 G3/1.5 F3/0.5 D3 C3/6",
     "Im Dreivierteltakt: „1-2-3“. Ruhig und getragen."),
    ("s_grace", "Amazing Grace", 80,
     "G2 C3/2 E3/0.5 C3/0.5 E3/2 D3 C3/2 A2 G2/2 G2 C3/2 E3/0.5 C3/0.5 E3/2 D3 G3/3 E3 G3/1.5 E3/0.5 G3/0.5 E3/2 C3 G2/2 A2/0.5 C3/0.5 C3/0.5 A2/0.5 G2/2 G2 C3/2 E3/0.5 C3/0.5 E3/2 D3 C3/3",
     "Dreivierteltakt, viele lange Töne. Lass sie richtig ausklingen."),
]

# Begleitungen (Akkorde gemeinfreier Lieder)
ACCOMP = [
    ("b_saints", "Saints: Begleitung in G", 90, "D-D-D-D-",
     "[G]/4 [G]/4 [G]/4 [D]/4 [G]/4 [G]/4 [G7]/2 [C]/2 [C]/4 [G]/4 [D]/4 [G]/4", "G, D, G7, C: mit G7 wird der Wechsel nach C fast unvermeidlich."),
    ("b_grace", "Amazing Grace: Begleitung", 70, "D-DUDU",
     "[G]/3 [G]/3 [C]/3 [G]/3 [G]/3 [G]/3 [D]/3 [D]/3 [G]/3 [G]/3 [C]/3 [G]/3 [G]/3 [D]/3 [G]/3 [G]/3",
     "Dreivierteltakt: ↓ · ↓↑ ↓↑. Ein Akkord pro Takt."),
    ("b_rising", "House of the Rising Sun", 80, "D-DUDU",
     "[Am]/3 [C]/3 [D]/3 [F]/3 [Am]/3 [C]/3 [E]/3 [E]/3 [Am]/3 [C]/3 [D]/3 [F]/3 [Am]/3 [E]/3 [Am]/3 [E]/3",
     "Traditional. Sechsachteltakt-Gefühl: ein Akkord pro Takt. Mit dem kleinen F."),
    ("b_stille", "Stille Nacht: Begleitung", 70, "D-DUDU",
     "[C]/6 [C]/6 [G]/6 [C]/6 [F]/6 [C]/6 [F]/6 [C]/6 [G]/6 [C]/6 [C]/3 [G]/3 [C]/6",
     "C, F und G: die drei Hauptakkorde in C-Dur. Ruhig im Dreiertakt."),
    ("b_kumbaya", "Kumbaya: Begleitung", 80, "D-D-D-D-",
     "[C]/4 [F]/4 [C]/4 [C]/4 [C]/4 [F]/4 [G]/4 [G]/4 [C]/4 [F]/4 [C]/4 [F]/4 [C]/4 [G]/4 [C]/4 [C]/4", "C, F, G im Wechsel."),
    ("b_jingle", "Jingle Bells: Begleitung", 100, "D-DUD-DU",
     "[G]/4 [G]/4 [G]/4 [G]/4 [C]/4 [G]/4 [A7]/4 [D7]/4 [G]/4 [G]/4 [G]/4 [G]/4 [C]/4 [G]/4 [D7]/4 [G]/4", "Mit A7 und D7 klingt es nach Weihnachtsmarkt."),
    ("b_auld", "Auld Lang Syne: Begleitung", 80, "D-D-D-D-",
     "[G]/4 [D]/4 [G]/4 [C]/4 [G]/4 [D]/4 [Em]/2 [C]/2 [D]/2 [G]/2", "G, D, C, Em: fast alle Grundakkorde in einem Lied."),
    ("b_birthday", "Happy Birthday: Begleitung", 90, "D-DUDU",
     "[G]/3 [D]/3 [D]/3 [G]/3 [G]/3 [C]/3 [G]/3 [D]/3 [G]/3",
     "Dreivierteltakt. Die Melodie singen und dazu begleiten, das ist das Ziel."),
]

PICKING = [
    ("p1", "Bass + Akkord (C)", 70, "A3/0.5 G0/0.5 H1/0.5 e0/0.5 A3/0.5 G0/0.5 H1/0.5 e0/0.5 A3/0.5 G0/0.5 H1/0.5 e0/0.5 A3/2",
     "Akkord C greifen und liegen lassen. Daumen spielt den Bass, Zeige-, Mittel-, Ringfinger G, H, e."),
    ("p2", "Arpeggio Am", 70, "A0/0.5 D2/0.5 G2/0.5 H1/0.5 e0/0.5 H1/0.5 G2/0.5 D2/0.5 A0/0.5 D2/0.5 G2/0.5 H1/0.5 e0/2",
     "Am greifen, Saite für Saite hoch und wieder runter. Alles ausklingen lassen."),
    ("p3", "Travis-Muster G", 70, "E3/0.5 H0/0.5 D0/0.5 H0/0.5 E3/0.5 H0/0.5 D0/0.5 H0/0.5 E3/0.5 e3/0.5 D0/0.5 H0/0.5 E3/2",
     "Daumen wechselt zwischen E- und D-Saite, die Finger zupfen dazwischen. Fingerstyle-Grundlage."),
    ("p4", "C – Am – F – G gezupft", 70,
     "A3/0.5 G0/0.5 H1/0.5 G0/0.5 A0/0.5 G2/0.5 H1/0.5 G2/0.5 D3/0.5 G2/0.5 H1/0.5 G2/0.5 E3/0.5 G0/0.5 H0/0.5 G0/0.5 A3/2",
     "Pro Akkord: Bass, dann G-H-G. Die Akkorde vorher als Griff üben."),
    ("p5", "Arpeggio E–Am", 70, "E0/0.5 D2/0.5 G1/0.5 H0/0.5 e0/0.5 H0/0.5 G1/0.5 D2/0.5 A0/0.5 D2/0.5 G2/0.5 H1/0.5 e0/0.5 H1/0.5 G2/0.5 D2/0.5 A0/2",
     "Wie ein spanisches Gitarrenstück: E, dann Am, Saite für Saite."),
]


# ---------- Special: Riffs im Stil von Tool (eigene Riffs, keine Song-Transkriptionen) ----------
# Drop D (tiefe E-Saite auf D), ungerade Takte. meter = Gruppen in Achteln, Takte mit | getrennt, wiederholt sich zyklisch.
# drums: rock | tribal | leicht  ·  tone: dist | clean  ·  pos = Lage der Greifhand (Bund des Zeigefingers)
# atmo/intro: Prompts für Lyria (Vertex AI) und Sprechtexte für Chirp 3 HD, erzeugt mit tools/gen_tool_assets.py
TOOL_STAGE = 12
def _rep(s, n):
    return " ".join([s] * n)
TOOL = [
 dict(id='t1', title='Tiefes D · 5/4', bpm=80, meter='2+2+2+2+2', drums='rock', tone='dist', pos=3,
      seq=_rep('E0/0.5 E0/0.5 E3 E0/0.5 E0/0.5 E5 E3 E0/0.5 E0/0.5 E3 E0/0.5 E0/0.5 E6 E5/0.5 E3/0.5', 2) + ' E0/5',
      tip='Erst stimmen: die tiefe E-Saite einen Ganzton runter auf D (Drop D). Fünf Schläge pro Takt statt vier: der Riff fühlt sich an, als käme er einen Schlag zu spät zurück. Zähl laut 1-2-3-4-5.',
      atmo='beatless dark ambient drone in the key of D minor, tonal center D, low D pedal tone, deep sustained bass tone, slow evolving distorted guitar feedback swells, distant cavern reverb, ominous and hypnotic',
      intro='Willkommen im Tool-Special. Stimm zuerst die tiefe E-Saite einen Ganzton runter auf D, das nennt man Drop D. Dieser Riff steht im Fünf-Viertel-Takt: Zähl eins, zwei, drei, vier, fünf und fang erst dann wieder vorne an.'),
 dict(id='t2', title='Sieben Schritte · 7/8', bpm=90, meter='2+2+3', drums='rock', tone='dist', pos=3,
      seq=_rep('E0/0.5 E0/0.5 E3/0.5 E0/0.5 E5/0.5 E3/0.5 E0/0.5 E0/0.5 E0/0.5 A0/0.5 E0/0.5 E6/0.5 E5/0.5 E3/0.5', 2) + ' E0/3.5',
      tip='Sieben Achtel, gezählt als 1-2 · 1-2 · 1-2-3. Der lange Schritt kommt immer am Ende des Takts. Die Akzente liegen auf jeder „1“.',
      atmo='beatless ambient drone in D minor, low droning bass, eerie metallic textures, reversed guitar swells, tense and mysterious, wide stereo reverb',
      intro='Sieben Achtel. Zähl nicht bis vier, sondern so: eins zwei, eins zwei, eins zwei drei. Der lange Schritt kommt immer zum Schluss. Spiel die Töne erst im Warte-Modus, dann mit dem Schlagzeug im Takt.'),
 dict(id='t3', title='Wechselbalg · 5/8 + 7/8', bpm=85, meter='3+2|2+2+3', drums='rock', tone='dist', pos=3,
      seq=_rep('E0/0.5 E0/0.5 E5/0.5 E3/0.5 E0/0.5 E0/0.5 E0/0.5 E6/0.5 E5/0.5 E3/0.5 A3/0.5 E0/0.5', 3) + ' E0/2.5',
      tip='Der Takt wechselt ständig: erst fünf Achtel (1-2-3 · 1-2), dann sieben (1-2 · 1-2 · 1-2-3). Zusammen zwölf Achtel: so wirkt der Riff gleichzeitig rund und verdreht.',
      atmo='beatless dark ambient soundscape in D, low cello-like drone, tibetan singing bowls, distant metallic shimmer, slowly breathing, hypnotic',
      intro='Jetzt wechselt der Takt: erst fünf Achtel, eins zwei drei, eins zwei. Dann sieben Achtel, eins zwei, eins zwei, eins zwei drei. Wenn du dich verzählst, hör auf die Snare: Sie kommt immer auf die letzte Gruppe.'),
 dict(id='t4', title='Drei gegen Vier', bpm=90, meter='2+2+2+2', drums='rock', tone='dist', pos=3,
      seq=' '.join(f'E0/0.5 E0/0.5 {x}/0.5' for x in ['E3', 'E5', 'E3', 'E6', 'E3', 'E5', 'A3', 'E6'] * 2) + ' E0/4',
      tip='Das Schlagzeug spielt einen normalen 4/4-Takt, der Riff aber Dreier-Gruppen (D-D-hoch). Erst nach drei Takten treffen sich beide wieder auf der „1“. Nicht vom Schlagzeug mitziehen lassen!',
      atmo='beatless brooding ambient drone in D, deep sub bass pedal tone, glassy harmonics, slowly pulsing pads, dark progressive atmosphere',
      intro='Drei gegen vier. Das Schlagzeug läuft ganz normal im Vierer-Takt, dein Riff besteht aber aus Dreier-Gruppen: tief, tief, hoch. Erst nach drei Takten landen beide wieder zusammen auf der Eins. Bleib bei deinen Dreiern.'),
 dict(id='t5', title='Spirale 3 · 5 · 8', bpm=80, meter='3|3+2|3+3+2', drums='tribal', tone='dist', pos=3,
      seq=_rep('E0/0.5 E0/0.5 E3/0.5 E0/0.5 E0/0.5 E5/0.5 E3/0.5 E0/0.5 E0/0.5 E0/0.5 E6/0.5 E5/0.5 E3/0.5 E5/0.5 E6/0.5 A0/0.5', 2) + ' E0/1.5',
      tip='Die Takte wachsen wie eine Spirale: 3, dann 5, dann 8 Achtel, jede Zahl die Summe der beiden davor (Fibonacci). Lies die Taktlinien auf dem Band mit.',
      atmo='beatless mystical ambient drone in D, deep didgeridoo-like drone, spiraling shimmering overtones, distant chant-like pads without words, meditative and dark',
      intro='Die Spirale. Die Takte wachsen: drei Achtel, dann fünf, dann acht. Jede Zahl ist die Summe der beiden davor, wie bei den Fibonacci-Zahlen. Achte auf die Taktstriche auf dem Laufband, sie zeigen dir, wann es von vorn losgeht.'),
 dict(id='t6', title='Kriechender Tritonus · 6/4', bpm=70, meter='2+2+2+2+2+2', drums='rock', tone='dist', pos=5,
      seq=_rep('E0 E0/0.5 E1/0.5 E0 E6/1.5 E5/1.5 E0 E0/0.5 E1/0.5 E0 A1 A0 E6', 2) + ' E0/6',
      tip='D und Gis: der Tritonus, das „Teufelsintervall“. Langsam, schwer und bedrohlich spielen. Den Halbton D–Dis mit dem Zeigefinger, Gis im 6. Bund mit dem Mittelfinger.',
      atmo='beatless sinister ambient drone in the key of D minor, tonal center D, low D pedal tone, low rumbling bass, dissonant tritone overtones, creaking metallic textures, distant thunder, menacing and slow',
      intro='Der kriechende Tritonus. D und Gis liegen genau ein halbe Oktave auseinander, das klingt unruhig und bedrohlich. Spiel langsam und schwer, im Sechs-Viertel-Takt. Lass die langen Töne richtig stehen.'),
 dict(id='t7', title='Glasklare Saiten · 6/8', bpm=70, meter='3+3', drums='leicht', tone='clean', pos=1,
      seq='E0/0.5 D0/0.5 G2/0.5 H3/0.5 e0/0.5 H3/0.5 A1/0.5 D0/0.5 G2/0.5 H3/0.5 e0/0.5 H3/0.5 '
          'A3/0.5 D0/0.5 G2/0.5 H3/0.5 e0/0.5 H3/0.5 A1/0.5 D0/0.5 G2/0.5 H1/0.5 e0/0.5 H1/0.5 '
          'E0/0.5 D0/0.5 G2/0.5 H3/0.5 e0/0.5 H3/0.5 A1/0.5 D0/0.5 G2/0.5 H3/0.5 e0/0.5 H3/0.5 E0/3',
      tip='Ein cleanes Intro in Drop D: Saite für Saite zupfen und alles ausklingen lassen. Der Bass wandert D – B – C – B, oben bleiben die leeren Saiten liegen.',
      atmo='beatless serene but melancholic ambient soundscape in D, clean shimmering guitar harmonics far away, soft warm pads, gentle rain, spacious reverb',
      intro='Glasklare Saiten. Jetzt ohne Verzerrung: ein ruhiges Intro im Sechs-Achtel-Takt, zwei Dreier-Gruppen pro Takt. Zupf Saite für Saite und lass alles ausklingen, die leeren Saiten oben bleiben wie ein Teppich liegen.'),
 dict(id='t8', title='Trommelkreis · 9/8', bpm=85, meter='2+2+2+3', drums='tribal', tone='dist', pos=3,
      seq=_rep('E0/0.5 E0/0.5 E0/0.5 E3/0.5 E0/0.5 E5/0.5 E0/0.5 E0/0.5 E6/0.5 E0/0.5 E0/0.5 E0/0.5 E3/0.5 E0/0.5 E5/0.5 E6/0.5 E5/0.5 E3/0.5', 2) + ' E0/4.5',
      tip='Neun Achtel als 2-2-2-3, mit Stammes-Trommeln wie in einem Ritual. Die Anschlaghand bleibt locker und gleichmäßig, die tiefen Ds kurz abdämpfen (Handballen auf die Saiten am Steg).',
      atmo='beatless ritual ambient drone in D, deep resonant gong swells, low throat-singing-like drone without words, dusty desert wind, primal and hypnotic',
      intro='Der Trommelkreis. Neun Achtel: eins zwei, eins zwei, eins zwei, eins zwei drei. Die Toms spielen wie bei einem Ritual. Dämpf die tiefen Ds mit dem Handballen am Steg ab, dann klingt es knackig.'),
]


# ---------- Songs mit Band (Stufe 13) ----------
# Nur die Akkordfolgen bekannter Songs: Akkordfolgen sind urheberrechtlich nicht geschützt. Keine Melodien, Texte, Riffs
# oder Aufnahmen; die Band (Schlagzeug, Bass, Keys, Chor) erzeugt der Browser selbst (js/gt-band.js).
# Eine gesungene Melodiestimme (sing) gibt es nur bei gemeinfreien Liedern.
# style: rock | pop | ballad | grunge | country | shuffle | waltz  ·  keys: organ | piano | pad  ·  bpb: Schläge pro Takt
SONG_STAGE = 13


def P(*parts):
    """("G:2 D:2 Am7:4", n) … -> Lektions-Sequenz; Akkord:Schläge, Abschnitt n-mal."""
    out = []
    for part in parts:
        spec, n = part if isinstance(part, tuple) else (part, 1)
        for _ in range(n):
            for tok in spec.split():
                c, _, b = tok.partition(":")
                out.append(f"[{c}]/{b or 4}")
    return " ".join(out)


def sing(spec, pickup=0):
    """'G4/1 -/1 …' (Ton/Schläge, - = Pause) -> [[Start, Dauer, MIDI], …], Start bei -pickup (Auftakt im Einzähler)."""
    out, t = [], -pickup
    for tok in spec.split():
        n, _, d = tok.partition("/")
        d = float(d or 1)
        if n != "-":
            out.append([round(t, 4), d, note_midi(n)])
        t += d
    return out, round(t, 4)


SAINTS_MEL = ("D5/4 -/1 G4 H4 C5 D5/4 -/1 G4 H4 C5 D5/2 H4/2 G4/2 H4/2 A4/4 -/1 H4 H4 A4 "
              "G4/3 G4 H4 D5/2 D5 C5/4 -/1 G4 H4 C5 D5/2 H4/2 G4/2 A4/2 G4/4")
GRACE_MEL = ("G4/2 H4/0.5 G4/0.5 H4/2 A4 G4/2 E4 D4/2 D4 G4/2 H4/0.5 G4/0.5 H4/2 A4 D5/5 H4 "
             "D5/2 H4/0.5 G4/0.5 H4/2 A4 G4/2 E4 D4/2 D4 G4/2 H4/0.5 G4/0.5 H4/2 A4 G4/3")

BAND = [
 dict(id='song_zombie', title='Zombie', artist='The Cranberries', bpm=84, strum='D-DU-UDU', style='grunge', keys='pad',
      seq=P(("Em C G D", 6), "Em:4"),
      tip='Vier Akkorde, je ein Takt, immer im Kreis: Em, C, G, D. Kräftig anschlagen, die Band spielt laut mit. Im Original klingen leicht andere Griffe (Cmaj7, D/F#), die Folge ist dieselbe.'),
 dict(id='song_knockin', title="Knockin' on Heaven's Door", artist='Bob Dylan', bpm=68, strum='D-DU-UDU', style='ballad', keys='organ',
      seq=P(("G:2 D:2 Am7:4 G:2 D:2 C:4", 4), "G:4"),
      tip='G und D je einen halben Takt, dann Am7 (oder Am) einen ganzen. Zweite Zeile: G, D, C. Der Klassiker für die ersten Wochen: langsam, und der Chor trägt dich.'),
 dict(id='song_whatsup', title="What's Up", artist='4 Non Blondes', bpm=96, strum='D-DU-UDU', style='pop', keys='organ',
      seq=P(("G Am C G", 6), "G:4"),
      tip='G, Am, C, G, ein Akkord pro Takt, das ganze Lied lang. Im Original einen Ganzton höher (A, Hm, D, A), die Griffe hier sind leichter.'),
 dict(id='song_boulevard', title='Boulevard of Broken Dreams', artist='Green Day', bpm=84, strum='DUDUDUDU', style='rock', keys='pad',
      seq=P(("Em G D A", 4), ("C G D Em", 2), ("Em G D A", 2), "Em:4"),
      tip='Strophe: Em, G, D, A. Refrain: C, G, D, Em. Gleichmäßige Achtel, locker aus dem Handgelenk. Im Original mit Powerchords, offene Akkorde klingen aber genauso passend.'),
 dict(id='song_riptide', title='Riptide', artist='Vance Joy', bpm=100, strum='D-DU-UDU', style='pop', keys='piano',
      seq=P(("Am G C:8", 6), "Am:4"),
      tip='Am, G, dann C für zwei Takte. Im Original eine Ukulele, auf der Gitarre klingt es genauso gut. Der schnelle Wechsel Am → G → C ist ein super Training.'),
 dict(id='song_standbyme', title='Stand By Me', artist='Ben E. King', bpm=100, strum='D-DU-UDU', style='pop', keys='pad',
      seq=P(("G:8 Em:8 C D G:8", 3), "G:4"),
      tip='G, Em, C, D, G: die berühmteste Akkordfolge der 50er. Im Original in A, hier in G mit leichten Griffen. Bei C und D wird es schnell, da je ein Takt.'),
 dict(id='song_countryroads', title='Take Me Home, Country Roads', artist='John Denver', bpm=82, strum='D-DU-UDU', style='country', keys='piano',
      seq=P(("G Em D C G", 2), ("G D Em C G D C G", 2), "G:4"),
      tip='Strophe: G, Em, D, C, G. Refrain: G, D, Em, C, G, D, C, G. Das Lagerfeuer-Lied schlechthin, hier mit Country-Schlagzeug.'),
 dict(id='song_goodriddance', title='Good Riddance (Time of Your Life)', artist='Green Day', bpm=95, strum='D-DU-UDU', style='ballad', keys='pad',
      seq=P(("G G C D", 3), ("Em D C G", 2), ("G G C D", 1), "G:4"),
      tip='Strophe: G, G, C, D. Refrain: Em, D, C, G. Im Original ganz allein mit Akustikgitarre und Streichern, die Streicher spielen hier mit.'),
 dict(id='song_alabama', title='Sweet Home Alabama', artist='Lynyrd Skynyrd', bpm=96, strum='D-DU-UDU', style='rock', keys='piano',
      seq=P(("D:2 Cadd9:2 G:4", 8), "D:4"),
      tip='D und Cadd9 je einen halben Takt, dann G einen ganzen. Diese Folge läuft durch das ganze Lied. Der berühmte Riff steckt in genau diesen Griffen, die Akkorde reichen für den Anfang.'),
 dict(id='song_heyjoe', title='Hey Joe', artist='Jimi Hendrix', bpm=80, strum='D-D-D-D-', style='rock', keys='organ',
      seq=P(("C:2 G:2 D:2 A:2 E:8", 4), "E:4"),
      tip='C, G, D, A je zwei Schläge, dann E zwei Takte lang. Die Folge wandert im Quintenzirkel rückwärts, darum klingt sie so unausweichlich.'),
 dict(id='song_badmoon', title='Bad Moon Rising', artist='Creedence Clearwater Revival', bpm=120, strum='D-DU-UDU', style='country', keys='piano',
      seq=P(("D A:2 G:2 D:8", 3), ("G:8 D:8 A:4 G:4 D:8", 1), ("D A:2 G:2 D:8", 1), "D:4"),
      tip='Strophe: D, dann A und G je einen halben Takt, wieder D. Refrain: G, D, A, G, D. Schnell und fröhlich; zum Üben erst 90 BPM.'),
 dict(id='song_browneyed', title='Brown Eyed Girl', artist='Van Morrison', bpm=130, strum='D-DU-UDU', style='pop', keys='organ',
      seq=P(("G C G D", 6), "G:4"),
      tip='G, C, G, D, ein Akkord pro Takt. Flott und gut gelaunt. Wenn der Wechsel zu C hakt: 100 BPM und hochsteigern.'),
 dict(id='song_wishyouwerehere', title='Wish You Were Here', artist='Pink Floyd', bpm=62, strum='D-DU-UDU', style='ballad', keys='piano',
      seq=P(("Em G Em G Em A Em A G", 1), ("C D Am G D C Am G", 2), "G:4"),
      tip='Zuerst das Intro: Em, G, Em, G, Em, A, Em, A, G. Dann die Strophe: C, D, Am, G, D, C, Am, G. Ruhig, viel Platz zum Umgreifen.'),
 dict(id='song_wonderwall', title='Wonderwall', artist='Oasis', bpm=84, strum='D-DU-UDU', style='pop', keys='pad',
      seq=P(("Em7w Gw Dsus4 A7sus4", 2), ("Cadd9w Dsus4 Em7w:8", 2), ("Cadd9w Em7w Gw Em7w", 2), "Em7w:4"),
      tip='Der Trick: Ring- und kleiner Finger bleiben auf H und e im 3. Bund liegen, nur Zeige- und Mittelfinger wandern. Strophe: Em7, G, Dsus4, A7sus4. Im Original mit Kapodaster im 2. Bund.'),
 dict(id='song_letitbe', title='Let It Be', artist='The Beatles', bpm=70, strum='D-D-D-D-', style='ballad', keys='piano',
      seq=P(("C:2 G:2 Am:2 F:2 C:2 G:2 F:2 C:2", 2), ("Am:2 G:2 F:2 C:2 C:2 G:2 F:2 C:2", 2), "C:4"),
      tip='C, G, Am, F je zwei Schläge, dann C, G, F, C. Refrain: Am, G, F, C. Mit dem kleinen F (Zeigefinger über H und e). Das Klavier spielt mit wie im Original.'),
 dict(id='song_saints', title='When the Saints Go Marching In (mit Gesang)', artist='Traditional', bpm=100, strum='D-DUD-DU', style='shuffle', keys='piano',
      seq=P(("G G G G G G D7 D7 G G7 C C G D7 G G", 2)),
      sing=("G4 H4 C5 " + SAINTS_MEL + " -/1 G4 H4 C5 " + SAINTS_MEL + " -/4", 3),
      tip='Gemeinfrei, darum singt hier eine Melodiestimme mit. G, D7, G7 und C im Shuffle-Rhythmus. Die Stimme setzt schon im Einzähler mit „Oh when the …“ ein.'),
 dict(id='song_grace', title='Amazing Grace (mit Gesang)', artist='Traditional', bpm=72, strum='D-DUDU', style='waltz', keys='organ', bpb=3,
      seq=P(("G:3 G:3 C:3 G:3 G:3 G:3 D:3 D:3 G:3 G:3 C:3 G:3 G:3 D:3 G:3 G:3", 2)),
      sing=("D4 " + GRACE_MEL + " -/2 D4 " + GRACE_MEL + " -/3", 1),
      tip='Gemeinfrei, mit Melodiestimme und Orgel. Dreivierteltakt: ↓ · ↓↑ ↓↑, ein Akkord pro Takt. Zähl „1-2-3“.'),
 dict(id='song_risingsun', title='House of the Rising Sun', artist='Traditional', bpm=80, strum='D-DUDU', style='waltz', keys='organ', bpb=3,
      seq=P(("Am:3 C:3 D:3 F:3 Am:3 C:3 E:3 E:3 Am:3 C:3 D:3 F:3 Am:3 E:3 Am:3 E:3", 3), "Am:3"),
      tip='Traditional, mit Orgel im Stil der 60er. Am, C, D, F, Am, C, E, E: ein Akkord pro Takt im Dreiertakt. Mit dem kleinen F.'),
]


def build():
    L = [dict(x) for x in OLD]
    L += gen()
    for sid, title, bpm, spec, tip in SONGS:
        L.append(dict(id=sid, stage=3, title=title, bpm=bpm, seq=melody(spec), tip=tip))
    for sid, title, bpm, pat, seq, tip in ACCOMP:
        L.append(dict(id=sid, stage=9, title=title, bpm=bpm, strum=pat, seq=seq, tip=tip))
    for sid, title, bpm, seq, tip in PICKING:
        L.append(dict(id=sid, stage=10, title=title, bpm=bpm, seq=seq, tip=tip))
    ki = ROOT / "lessons" / "ki-texte.json"
    if ki.exists():
        data = json.loads(ki.read_text())
        for r in data.get("riffs", []):
            r = dict(r, stage=7)
            try:
                validate(r)
                L.append(r)
            except ValueError as e:
                print("KI-Riff verworfen:", r.get("id"), e)
        tips = data.get("tips", {})
        for l in L:
            t = tips.get(l["id"])
            if t and 20 <= len(t) <= 300:
                l["tip"] = t
    # Reihenfolge: nach Stufe, innerhalb der Stufe wie erzeugt (alte Lektionen zuerst)
    L.sort(key=lambda l: l["stage"])
    seen = set()
    for l in L:
        if l["id"] in seen:
            raise ValueError("doppelte ID " + l["id"])
        seen.add(l["id"])
        validate(l)
    for t in TOOL:
        l = {k: v for k, v in t.items() if k not in ("atmo", "intro")}
        l.update(stage=TOOL_STAGE, tuning="dropD", atmo=f"assets/tool/{t['id']}-atmo.mp3", voice=f"assets/tool/{t['id']}-intro.mp3")
        if l["id"] in seen:
            raise ValueError("doppelte ID " + l["id"])
        seen.add(l["id"])
        validate(l)
        L.append(l)
    for b in BAND:
        l = {k: v for k, v in b.items() if k not in ("style", "keys", "bpb", "sing", "artist")}
        bpb = b.get("bpb", 4)
        l.update(stage=SONG_STAGE, artist=b["artist"], band=dict(style=b["style"], keys=b["keys"], bpb=bpb))
        if "sing" in b:
            mel, end = sing(*b["sing"])
            tot = sum(float(t.partition("/")[2] or 1) for t in l["seq"].split())
            if abs(end - tot) > 1e-6:
                raise ValueError(f"{l['id']}: Melodie endet bei {end}, Lied bei {tot}")
            l["band"]["sing"] = mel
        if l["id"] in seen:
            raise ValueError("doppelte ID " + l["id"])
        seen.add(l["id"])
        validate(l)
        tot = sum(float(t.partition("/")[2] or 1) for t in l["seq"].split())
        if abs(tot / bpb - round(tot / bpb)) > 1e-6:
            raise ValueError(f"{l['id']}: {tot} Schläge sind keine ganzen {bpb}er-Takte")
        L.append(l)
    return L


def validate(l):
    for k in ("id", "stage", "title", "bpm", "seq", "tip"):
        if k not in l:
            raise ValueError(f"{l.get('id')}: Feld {k} fehlt")
    if l["stage"] not in STAGES or not (40 <= l["bpm"] <= 160):
        raise ValueError(f"{l['id']}: Stufe/BPM")
    if "strum" in l and not re.fullmatch(r"[DU-]{4,8}", l["strum"]):
        raise ValueError(f"{l['id']}: Anschlagmuster {l['strum']}")
    toks = l["seq"].split()
    if not 4 <= len(toks) <= 140:
        raise ValueError(f"{l['id']}: Länge {len(toks)}")
    for tok in toks:
        a, _, d = tok.partition("/")
        if d and not (re.fullmatch(r"\d+(\.\d+)?", d) and 0.25 <= float(d) <= 8):
            raise ValueError(f"{l['id']}: Dauer {tok}")
        if a.startswith("["):
            if not (a.endswith("]") and a[1:-1] in CHORDS):
                raise ValueError(f"{l['id']}: Akkord {tok}")
        elif not re.fullmatch(r"[EADGHe](\d|1[0-2])", a) or int(a[1:]) > (9 if l["stage"] == TOOL_STAGE else 5):
            raise ValueError(f"{l['id']}: Ton {tok} (erlaubt: Saite E A D G H e, Bund 0–5)")
    if "meter" in l:
        bars = [[int(g) for g in b.split("+")] for b in l["meter"].split("|")]
        if not all(bars) or any(g < 1 or g > 4 for b in bars for g in b):
            raise ValueError(f"{l['id']}: Takt {l['meter']}")
        tot = round(sum(float(t.partition("/")[2] or 1) for t in toks) * 2, 6)   # in Achteln
        pos, k = 0, 0
        while pos < tot:
            pos += sum(bars[k % len(bars)]); k += 1
        if abs(pos - tot) > 1e-6:
            raise ValueError(f"{l['id']}: Länge {tot} Achtel passt nicht auf den Takt {l['meter']} (Taktende bei {pos})")


def main():
    L = build()
    chords = {k: v[0] for k, v in CHORDS.items()}
    fingers = {k: v[1] for k, v in CHORDS.items()}
    tips = {k: v[2] for k, v in CHORDS.items()}
    for k, (fr, fi, _) in CHORDS.items():
        assert len(fr) == 6 and len(fi) == 6 and all((f < 0) == (g < 0) and (f == 0) == (g == 0) for f, g in zip(fr, fi)), k
    data = {"stages": STAGES, "chords": chords, "fingers": fingers, "chordTips": tips, "labels": CHORD_LABEL, "lessons": L}
    out = ROOT / "js" / "gt-data.js"
    out.write_text("/* Erzeugt von tools/build_lessons.py – nicht von Hand ändern. */\nwindow.GT_DATA=" +
                   json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
    per = {}
    for l in L:
        per[l["stage"]] = per.get(l["stage"], 0) + 1
    print(f"{len(L)} Lektionen ->", out.relative_to(ROOT), "| pro Stufe:", per)


if __name__ == "__main__":
    try:
        main()
    except ValueError as e:
        sys.exit(f"FEHLER: {e}")
