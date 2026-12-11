#!/usr/bin/env python3
"""Phase 4: Wertet die gespendeten Akkord-Aufnahmen aus (~/pi-automation/gitarre/clips).

Jede Aufnahme hat ein Label: welcher Akkord verlangt war, ob er angenommen wurde, und für jede Saite
den Anschlag-Wert der KI. Daraus:
  1. Wie gut trennt die KI „Saite klingt“ von „Saite fehlt“ bei DEINER Gitarre / deinem Raum?
  2. Vorschlag für eigene Schwellen (model/kalibrierung.json) – das ist die günstige Anpassung ohne GPU.
  3. Ob sich ein echtes Nachtraining (Fine-Tuning von Basic Pitch auf einer GCP-GPU) lohnt:
     erst bei genug Daten (≥ 300 Aufnahmen) und nur, wenn die Trennung trotz Kalibrierung schlecht bleibt.

  python3 tools/ki_auswertung.py [--telegram] [--schreiben]
    --telegram   Bericht über tg-notify schicken
    --schreiben  Vorschlag nach model/kalibrierung.json schreiben (danach committen + pushen)
"""
import json
import pathlib
import statistics
import subprocess
import sys

CLIPS = pathlib.Path.home() / "pi-automation" / "gitarre" / "clips"
OUT = pathlib.Path(__file__).resolve().parent.parent / "model" / "kalibrierung.json"
MIN_CLIPS, TRAIN_CLIPS = 30, 300


def q(xs, p):
    xs = sorted(xs)
    return xs[min(len(xs) - 1, max(0, int(p * (len(xs) - 1))))] if xs else None


def main():
    metas = [json.loads(f.read_text()) for f in sorted(CLIPS.glob("*/*.json"))] if CLIPS.exists() else []
    n = len(metas)
    acc = [m for m in metas if m.get("accepted")]
    played, flagged = [], 0
    for m in acc:
        for s, st, v in m.get("strings") or []:
            if st in ("ok", "fehlt", "unklar", "bund"):
                played.append(v)
                flagged += st in ("fehlt", "bund")
    chords = {}
    for m in metas:
        c = chords.setdefault(m.get("chord"), {"n": 0, "ok": 0})
        c["n"] += 1
        c["ok"] += bool(m.get("accepted"))
    lines = [f"🎸 KI-Erkennung: {n} Aufnahmen ({len(acc)} angenommen)"]
    vorschlag = None
    if n < MIN_CLIPS:
        lines.append(f"Noch zu wenig für eine Auswertung (ab {MIN_CLIPS}). In der App unter „Mikro & Einstellungen“ "
                     "das Spenden der Aufnahmen einschalten und Akkord-Lektionen spielen.")
    else:
        q05, med = q(played, 0.05), statistics.median(played)
        rate = flagged / max(1, len(played))
        lines.append(f"Gespielte Saiten (angenommene Akkorde): Median {med:.2f}, 5 %-Wert {q05:.2f}")
        lines.append(f"Als „fehlt“ markiert, obwohl der Akkord angenommen wurde: {rate:.0%}")
        present = round(min(0.6, max(0.3, q05 - 0.03)), 2)
        missing = round(min(present - 0.1, 0.35), 2)
        vorschlag = {"present": present, "missing": missing, "missingDup": round(min(0.2, missing - 0.1), 2), "extra": 0.6, "wrong": 0.65}
        lines.append("Vorschlag Schwellen: " + json.dumps(vorschlag))
        if n >= TRAIN_CLIPS and rate > 0.15:
            lines.append("➡️ Genug Daten und die Trennung bleibt unscharf: Nachtraining auf einer GPU lohnt sich (Claude fragen).")
        elif n >= TRAIN_CLIPS:
            lines.append("✅ Erkennung passt gut zu deiner Gitarre, kein Nachtraining nötig.")
    worst = sorted(((c, d) for c, d in chords.items() if d["n"] >= 5), key=lambda x: x[1]["ok"] / x[1]["n"])[:3]
    if worst:
        lines.append("Schwierigste Akkorde: " + ", ".join(f"{c} ({d['ok']}/{d['n']} angenommen)" for c, d in worst))
    rep = "\n".join(lines)
    print(rep)
    if "--schreiben" in sys.argv and vorschlag:
        OUT.write_text(json.dumps({"_info": f"aus {n} eigenen Aufnahmen kalibriert (tools/ki_auswertung.py)", **vorschlag}, ensure_ascii=False))
        print("geschrieben:", OUT)
    if "--telegram" in sys.argv and n:
        subprocess.run(["tg-notify", rep], check=False)


if __name__ == "__main__":
    main()
