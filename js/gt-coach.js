/* Gitarren-Trainer · Lehrer + Kalibrierung, komplett auf dem Gerät (Dezember 2026)
 *
 * Lehrer: merkt sich jede Übung (localStorage), erkennt Schwachstellen – langsame Akkordwechsel,
 * Saiten, die laut KI-Erkennung nicht klingen, Timing zu früh/spät, Lektionen unter 85 % – und
 * schlägt Lektionen vor bzw. baut daraus eigene Übungen (Stufe „Für dich“).
 * Kalibrierung: sammelt die KI-Werte der Saiten bei angenommenen Akkorden und passt die
 * Schwellen der Erkennung an deine Gitarre und deinen Raum an. Nichts verlässt das Gerät.
 */
(function () {
  'use strict';
  const SKEY = 'gitarrentrainer.sessions', KKEY = 'gitarrentrainer.kalib';
  const SN = ['E', 'A', 'D', 'G', 'H', 'e'], SNAME = { E: 'tiefe E', A: 'A', D: 'D', G: 'G', H: 'H', e: 'hohe e' };
  const KAL_MIN = 30;
  let C = null;

  const ls = {
    get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
  const quant = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * (s.length - 1))))]; };

  function init(ctx) {
    C = ctx;
    applyKalib();
    renderKalib();
    C.$('kalreset').onclick = () => { localStorage.removeItem(KKEY); if (window.GTKI) GTKI.resetThresholds(); renderKalib(); C.msg('Kalibrierung zurückgesetzt.'); };
    show();
  }

  // ---------- Übungen merken ----------
  function session(s) {
    const all = ls.get(SKEY, []);
    s.ts = new Date().toISOString(); s.day = day();
    all.push(s);
    ls.set(SKEY, all.slice(-300));
    show();
  }

  function stats() {
    const ss = ls.get(SKEY, []), cut = day(new Date(Date.now() - 30 * 864e5));
    const recent = ss.filter((s) => s.day >= cut);
    const mins = {};
    recent.forEach((s) => (mins[s.day] = (mins[s.day] || 0) + (s.secs || 0) / 60));
    let streak = 0, d = new Date();
    if (!mins[day(d)]) d = new Date(d - 864e5);
    while (mins[day(d)]) { streak++; d = new Date(d - 864e5); }
    const week = Object.entries(mins).filter(([k]) => k >= day(new Date(Date.now() - 6 * 864e5))).reduce((a, [, v]) => a + v, 0);
    const trans = {}, dev = { c: [], n: [] }, ki = {}, per = {};
    recent.forEach((s) => {
      const p = (per[s.lesson] ??= { n: 0, best: 0, last: 0, day: '' });
      p.n++; p.best = Math.max(p.best, s.score); p.last = s.score; p.day = s.day;
      if (s.mode === 'wait') {
        let prev = null;
        (s.log || []).forEach((e) => { if (e.k !== 'c') return; if (prev && prev !== e.x) (trans[prev + '→' + e.x] ??= []).push(e.dt); prev = e.x; });
      } else (s.log || []).forEach((e) => { if (e.dev != null) dev[e.k].push(e.dev); });
      Object.entries(s.ki || {}).forEach(([c, v]) => {
        const k = (ki[c] ??= { n: 0, codes: {} }); k.n += v.n;
        Object.entries(v.codes || {}).forEach(([code, n]) => (k.codes[code] = (k.codes[code] || 0) + n));
      });
    });
    return { n: recent.length, today: mins[day()] || 0, week, streak, trans, dev, ki, per };
  }

  // ---------- Rat ----------
  function lessonIdx(id) { return C.LESSONS.findIndex((l) => l.id === id); }
  function codeText(chord, code, n, total) {
    const [kind, s, g] = code.split(/[:>]/);
    const str = SNAME[s] || s, part = `${n} von ${total}`;
    if (kind === 'fehlt') return `Bei ${C.lab(chord)} klingt die ${str}-Saite oft nicht (${part} Anschlägen): Finger steiler aufsetzen, damit kein Finger sie berührt, und knapp hinter dem Bundstäbchen drücken.`;
    if (kind === 'extra') return `Bei ${C.lab(chord)} klingt die ${str}-Saite mit, obwohl sie stumm bleiben soll (${part}): gezielter anschlagen` + (s === 'E' ? ', erst ab der A-Saite.' : '.');
    if (kind === 'bund') return `Bei ${C.lab(chord)} landet ein Finger auf der ${str}-Saite im falschen Bund (${part}): Griffbild ansehen und langsam greifen.`;
    return null;
  }
  function advice() {
    const st = stats(), L = C.LESSONS, prog = C.store.progress;
    if (!st.n) return { h: 'Dein Lehrer', text: 'Spiel ein paar Lektionen. Danach siehst du hier, wo es hakt, und bekommst passende Übungen.', fokus: [], recs: [], drills: [], st };
    const fokus = [], recs = [], drills = [];
    // 1) langsamster Akkordwechsel
    const slow = Object.entries(st.trans).filter(([, v]) => v.length >= 2).map(([k, v]) => [k, median(v)]).sort((a, b) => b[1] - a[1]);
    if (slow.length && slow[0][1] > 2500) {
      const [a, b] = slow[0][0].split('→'), sec = (slow[0][1] / 1000).toFixed(1).replace('.', ',');
      fokus.push(`Der Wechsel ${C.lab(a)} → ${C.lab(b)} dauert noch ${sec} s. Übe ihn ohne Anschlag: greifen, lösen, greifen – zehnmal, dann im Warte-Modus.`);
      const id = ['w_' + a + '_' + b, 'w_' + b + '_' + a].find((x) => lessonIdx(x) >= 0);
      if (id) recs.push({ id, why: `Wechsel ${C.lab(a)}↔${C.lab(b)} (${sec} s)` });
      drills.push({ id: 'ki_w_' + a + '_' + b, stage: 11, title: `Für dich: ${C.lab(a)} ↔ ${C.lab(b)}`, bpm: 60, strum: 'D---D---',
        seq: Array(4).fill(`[${a}]/4 [${b}]/4`).join(' ') + ' ' + Array(4).fill(`[${a}]/2 [${b}]/2`).join(' '),
        tip: `Dein langsamster Wechsel (${sec} s). Erst vier Schläge pro Akkord, dann nur noch zwei.` });
    }
    // 2) häufigstes Saitenproblem laut KI
    const probs = [];
    Object.entries(st.ki).forEach(([c, v]) => Object.entries(v.codes).forEach(([code, n]) => { if (v.n >= 3 && n / v.n >= 0.3) probs.push([c, code, n, v.n]); }));
    probs.sort((x, y) => y[2] / y[3] - x[2] / x[3]);
    probs.slice(0, 2).forEach(([c, code, n, tot]) => {
      const t = codeText(c, code, n, tot);
      if (t) fokus.push(t);
      const id = 'a_' + c;
      if (lessonIdx(id) >= 0 && !recs.some((r) => r.id === id)) recs.push({ id, why: `${C.lab(c)} sauber greifen` });
    });
    if (probs.length && !drills.some((d) => d.id === 'ki_g_' + probs[0][0])) {
      const c = probs[0][0];
      drills.push({ id: 'ki_g_' + c, stage: 11, title: `Für dich: ${C.lab(c)} sauber`, bpm: 60, strum: 'D-------', seq: Array(6).fill(`[${c}]/4`).join(' '),
        tip: 'Greifen, einmal langsam von der tiefsten erlaubten Saite nach unten anschlagen, hinhören, Finger nachkorrigieren.' });
    }
    // 3) Timing
    const all = st.dev.c.concat(st.dev.n);
    if (all.length >= 8) {
      const m = all.reduce((a, b) => a + b, 0) / all.length, sd = Math.sqrt(all.reduce((a, b) => a + (b - m) ** 2, 0) / all.length);
      if (m < -40) fokus.push(`Im Takt bist du im Schnitt ${Math.round(-m)} ms zu früh. Atme mit dem Klick und warte auf ihn.`);
      else if (m > 40) fokus.push(`Im Takt bist du im Schnitt ${Math.round(m)} ms zu spät. Bereite den nächsten Griff schon vor dem Schlag vor (oder in den Einstellungen die Verzögerung prüfen).`);
      else if (sd > 90) fokus.push(`Dein Timing schwankt noch (±${Math.round(sd)} ms). 5 BPM langsamer üben hilft mehr als schneller.`);
    }
    // 4) Lektionen unter 85 % wiederholen
    Object.entries(st.per).filter(([id, p]) => p.best < 85 && lessonIdx(id) >= 0 && !id.startsWith('ki_'))
      .sort((a, b) => b[1].day.localeCompare(a[1].day)).slice(0, 2)
      .forEach(([id, p]) => { if (!recs.some((r) => r.id === id) && recs.length < 4) recs.push({ id, why: `noch ${p.best} %` }); });
    // 5) nächster Schritt: erste Lektion ohne 2 Sterne
    const next = L.find((l) => !l.id.startsWith('ki_') && ((prog[l.id] || {}).stars || 0) < 2 && !recs.some((r) => r.id === l.id));
    if (next && recs.length < 4) recs.push({ id: next.id, why: 'nächster Schritt' });
    const good = Object.values(st.per).filter((p) => p.best >= 85).length;
    const h = st.streak >= 3 ? `${st.streak} Tage in Folge – stark!` : fokus.length ? 'Daran arbeiten wir' : 'Läuft gut!';
    const text = `${st.n} Übungen in den letzten 30 Tagen, ${good} Lektionen mit mindestens 85 %. Heute ${Math.round(st.today)} min, diese Woche ${Math.round(st.week)} min.`;
    return { h, text, fokus: fokus.slice(0, 3), recs: recs.slice(0, 4), drills, st };
  }

  function show() {
    if (!C) return;
    const a = advice();
    const L = C.LESSONS;
    const old = JSON.stringify(L.filter((l) => l.id.startsWith('ki_')));
    if (old !== JSON.stringify(a.drills) && !(C.running && C.running())) {     // nur bei Änderung, nie mitten im Spiel
      for (let i = L.length - 1; i >= 0; i--) if (L[i].id.startsWith('ki_')) L.splice(i, 1);
      if (a.drills.length) { window.GT_DATA.stages[11] = 'Für dich'; a.drills.forEach((d) => L.push(d)); } else delete window.GT_DATA.stages[11];
      C.renderList();
    }
    const box = C.$('coach');
    box.innerHTML = `<h3>🎸 ${esc(a.h)}</h3><p>${esc(a.text)}</p>` +
      (a.fokus.length ? `<ul>${a.fokus.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : '') +
      `<div class="recs">${a.recs.map((r) => `<button class="chip" data-id="${esc(r.id)}"><span>${esc(L[lessonIdx(r.id)].title)}</span><span class="stars" style="color:var(--mute)">${esc(r.why)}</span></button>`).join('')}` +
      a.drills.map((d) => `<button class="chip" data-id="${esc(d.id)}"><span>✨ ${esc(d.title.replace('Für dich: ', ''))}</span><span class="stars" style="color:var(--mute)">eigene Übung</span></button>`).join('') + '</div>';
    box.hidden = false;
    box.querySelectorAll('[data-id]').forEach((b) => (b.onclick = () => { const i = lessonIdx(b.dataset.id); if (i >= 0) C.select(i); }));
  }

  // ---------- Kalibrierung auf deine Gitarre ----------
  function kiResult(r, it, accepted) {
    if (!accepted || !r || !r.strings) return;
    const k = ls.get(KKEY, { chords: 0, v: [] });
    r.strings.forEach((s) => { if (s.st !== 'stumm' && s.st !== 'extra') k.v.push(Math.round(s.v * 100) / 100); });
    k.chords++; k.v = k.v.slice(-600);
    if (k.chords >= KAL_MIN) {
      const present = Math.min(0.6, Math.max(0.3, quant(k.v, 0.05) - 0.03)), missing = Math.min(present - 0.1, 0.35);
      k.t = { present: +present.toFixed(2), missing: +missing.toFixed(2), missingDup: +Math.min(0.2, missing - 0.1).toFixed(2) };
    }
    ls.set(KKEY, k);
    applyKalib(); renderKalib();
  }
  function applyKalib() { const k = ls.get(KKEY, null); if (k && k.t && window.GTKI) GTKI.setThresholds(k.t); }
  function renderKalib() {
    const k = ls.get(KKEY, { chords: 0 }), e = C.$('kalst');
    e.textContent = k.t ? `Auf deine Gitarre abgestimmt (aus ${k.chords} Akkorden, wird laufend nachgeführt).`
      : `Sammelt noch: ${k.chords} von ${KAL_MIN} sauberen Akkorden. Danach passt sich die Erkennung an deine Gitarre und deinen Raum an.`;
  }

  window.GTCOACH = { init, session, kiResult, show };
})();
