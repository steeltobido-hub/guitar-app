#!/usr/bin/env python3
"""Lässt Gemini (Vertex AI, GCP-Projekt phoebe) Tipps und eigene Riffs vorschlagen -> lessons/ki-texte.json.

Läuft auf dem Pi mit der Python-Umgebung des Ganapati-Bots (enthält google-genai):
    ~/pi-automation/bot/venv/bin/python3 tools/gen_ki_texte.py
Danach: python3 tools/build_lessons.py (prüft alles; ungültige Riffs werden verworfen).
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
sys.path.insert(0, str(pathlib.Path.home() / "pi-automation" / "bot"))
import build_lessons as B  # noqa: E402
import gem  # noqa: E402

FORMAT = (
    "Notation (Tab-Laufband): Leerzeichen-getrennte Tokens. Ton = Saitenbuchstabe + Bund, Saiten von tief nach hoch "
    "E A D G H e (deutsch: H statt B, kleine e = hohe Saite), Bund 0–5, z. B. 'A3' = A-Saite 3. Bund. Optional "
    "'/Dauer' in Schlägen (0.25, 0.5, 1, 1.5, 2, 3, 4), Standard 1. Keine Akkorde in Riffs."
)


def main():
    lessons = B.build()
    want = [l for l in lessons if l["id"].startswith(("w_", "ws_", "rh", "p", "n_", "sc"))]
    prompt = (
        "Du bist ein erfahrener, freundlicher Gitarrenlehrer und schreibst Texte für eine deutsche Lern-App "
        "für erwachsene Anfänger (per Du, knapp, konkret, keine Floskeln, keine Emojis).\n\n"
        "AUFGABE 1: Schreibe für jede Lektion unten einen besseren Tipp (1–2 Sätze, max. 220 Zeichen): "
        "konkrete Hinweise zur Greifhand/Anschlaghand, typische Fehler, worauf man hört. Bei Akkordwechseln: "
        "welche Finger liegen bleiben oder als Anker dienen (Griffe: " +
        json.dumps({k: v[0] for k, v in B.CHORDS.items()}) + ", Reihenfolge E A D G H e, -1 = stumm).\n\n"
        "AUFGABE 2: Erfinde 8 EIGENE kurze Riffs/Licks für Anfänger bis leicht Fortgeschrittene (Rock, Blues, Folk, "
        "Pop, Metal, Funk, Surf, Country – gemischt). Keine Kopien bekannter Songs! Je 12–32 Töne. " + FORMAT +
        " Felder: id ('k_' + kurzer Name, nur a-z0-9_), title (kreativer deutscher Titel mit Stil in Klammern), "
        "bpm (60–110), seq, tip (1–2 Sätze).\n\n"
        "Antworte als JSON: {\"tips\": {\"<id>\": \"...\"}, \"riffs\": [ {...} ]}\n\n"
        "Lektionen: " + json.dumps([{"id": l["id"], "title": l["title"], "seq": l["seq"][:120],
                                     "strum": l.get("strum"), "bisher": l["tip"]} for l in want], ensure_ascii=False))
    raw = gem._gen([prompt], json_out=True, timeout_s=180)
    data = gem._json(raw)
    ok_riffs = []
    for r in data.get("riffs", []):
        r = {k: r.get(k) for k in ("id", "title", "bpm", "seq", "tip")}
        r["stage"] = 7
        try:
            B.validate(r)
            ok_riffs.append(r)
        except Exception as e:
            print("verworfen:", r.get("id"), e)
    tips = {k: v for k, v in data.get("tips", {}).items() if any(l["id"] == k for l in want)}
    out = ROOT / "lessons" / "ki-texte.json"
    out.write_text(json.dumps({"quelle": f"Gemini ({gem.MODEL}) via Vertex AI, geprüft von tools/build_lessons.py",
                               "tips": tips, "riffs": ok_riffs}, ensure_ascii=False, indent=1))
    print(f"{len(tips)} Tipps, {len(ok_riffs)} Riffs -> {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
