/* Gitarren-Trainer · KI-Lehrer (Phase 3) und Aufnahmen spenden (Phase 4), Dezember 2026
 *
 * Verbindung: Ganapati schickt per /gitarre einen Link …gitarren-trainer.html#coach=TOKEN.
 * Die App merkt sich das Token (nur auf diesem Gerät) und schickt danach jedes Übungsergebnis
 * an den Pi. Dort wertet Gemini die Statistik aus und schlägt Lektionen + eigene Übungen vor.
 * Ohne Verbindung bleibt alles wie vorher (rein lokal).
 */
(function () {
  'use strict';
  const API = 'https://plan.tobiaskuehnel.org/api/gitarre';
  const KEY = 'gitarrentrainer.coach', QKEY = 'gitarrentrainer.queue', AKEY = 'gitarrentrainer.advice';
  let C = null, token = null, lastClip = 0, busy = false;

  const ls = {
    get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  async function api(path, opt = {}) {
    const r = await fetch(API + path, { ...opt, headers: { Authorization: 'Bearer ' + token, ...(opt.headers || {}) } });
    if (r.status === 403) { status('Verbindung abgelaufen. Schreib Ganapati <b>/gitarre neu</b>.'); throw new Error('auth'); }
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Fehler ' + r.status);
    return r.json();
  }
  function status(html) { const e = C && C.$('coachst'); if (e) e.innerHTML = html; }

  function init(ctx) {
    C = ctx;
    const m = location.hash.match(/coach=([\w-]{20,})/);
    if (m) {
      ls.set(KEY, { token: m[1], since: new Date().toISOString().slice(0, 10) });
      history.replaceState(null, '', location.pathname + location.search);
    }
    token = (ls.get(KEY, {}) || {}).token || null;
    const don = C.$('donate');
    don.checked = !!C.S.donate;
    don.onchange = (e) => { C.S.donate = e.target.checked; C.save(); };
    if (!token) { don.disabled = true; return; }
    status('Verbunden ✓ · <button class="b" id="coachoff" style="min-height:32px;padding:0 10px">Trennen</button>');
    C.$('coachoff').onclick = () => { localStorage.removeItem(KEY); token = null; C.$('coach').hidden = true; status('Getrennt. Mit /gitarre in Ganapati neu verbinden.'); };
    if (m) C.msg('🎸 Mit dem KI-Lehrer verbunden. Deine Ergebnisse gehen ab jetzt an deinen Pi.');
    const cached = ls.get(AKEY, null);
    if (cached) { inject(cached.uebungen || []); render(cached); }
    flush().finally(() => refresh(false));
  }

  // ---------- eigene Übungen des KI-Lehrers als Stufe 11 ----------
  function inject(drills) {
    const L = C.LESSONS;
    for (let i = L.length - 1; i >= 0; i--) if (L[i].id.startsWith('ki_')) L.splice(i, 1);
    if (!drills.length) return;
    window.GT_DATA.stages[11] = 'Für dich · KI-Lehrer';
    drills.forEach((d) => L.push({ ...d, stage: 11 }));
    C.renderList();
  }

  function render(a) {
    const box = C.$('coach');
    if (!a) { box.hidden = true; return; }
    const idx = (id) => C.LESSONS.findIndex((l) => l.id === id);
    const recs = (a.empfehlungen || []).filter((r) => idx(r.id) >= 0);
    const meta = [a.serie_tage ? `🔥 ${a.serie_tage} Tage in Folge` : '', a.minuten_7_tage != null ? `${a.minuten_7_tage} min in 7 Tagen` : '',
      a.ziel_minuten ? `Ziel: ${a.ziel_minuten} min` : ''].filter(Boolean).join(' · ');
    box.innerHTML = `<h3>🎸 ${esc(a.ueberschrift)}</h3>${meta ? `<p class="note">${meta}</p>` : ''}<p>${esc(a.text)}</p>` +
      (a.fokus && a.fokus.length ? `<ul>${a.fokus.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : '') +
      `<div class="recs">${recs.map((r) => `<button class="chip" data-id="${esc(r.id)}" title="${esc(r.warum)}"><span>${esc(C.LESSONS[idx(r.id)].title)}</span><span class="stars" style="color:var(--mute)">${esc(r.warum || '')}</span></button>`).join('')}` +
      `${(a.uebungen || []).map((d) => `<button class="chip" data-id="${esc(d.id)}"><span>✨ ${esc(d.title)}</span><span class="stars" style="color:var(--mute)">eigene Übung</span></button>`).join('')}</div>` +
      `<p class="note" style="margin-top:8px">Stand ${esc((a.erstellt || '').replace('T', ' '))} · <a href="#" id="coachnew">neu auswerten</a></p>`;
    box.hidden = false;
    box.querySelectorAll('[data-id]').forEach((b) => (b.onclick = () => { const i = idx(b.dataset.id); if (i >= 0) C.select(i); }));
    C.$('coachnew').onclick = (e) => { e.preventDefault(); refresh(true); };
  }

  async function refresh(force) {
    if (!token || busy) return;
    busy = true;
    const box = C.$('coach');
    if (box.hidden) { box.innerHTML = '<p class="note">🎸 KI-Lehrer schaut sich deine Übungen an …</p>'; box.hidden = false; }
    try {
      const a = await api('/coach' + (force ? '?neu=1' : ''));
      ls.set(AKEY, a);
      inject(a.uebungen || []);
      render(a);
    } catch (e) {
      if (e.message !== 'auth' && !ls.get(AKEY, null)) box.innerHTML = '<p class="note">KI-Lehrer gerade nicht erreichbar.</p>';
    } finally { busy = false; }
  }

  // ---------- Ergebnisse senden (mit Warteschlange, falls offline) ----------
  function session(s) {
    if (!token) return;
    const q = ls.get(QKEY, []);
    q.push(s);
    ls.set(QKEY, q.slice(-50));
    flush().then((n) => { if (n) refresh(false); });
  }
  async function flush() {
    const q = ls.get(QKEY, []);
    let sent = 0;
    while (q.length) {
      try { await api('/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(q[0]) }); }
      catch (e) { break; }
      q.shift(); sent++; ls.set(QKEY, q);
    }
    return sent;
  }

  // ---------- Phase 4: Akkord-Aufnahmen spenden ----------
  function wav16(x, sr) {
    const b = new ArrayBuffer(44 + x.length * 2), v = new DataView(b);
    const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true);
    v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, x.length * 2, true);
    for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true);
    return b;
  }
  async function donate(r, it, accepted) {
    if (!token || !C.S.donate || !r || !r.audio || performance.now() - lastClip < 4000) return;
    lastClip = performance.now();
    try {
      const x = await window.GTKI.resample(r.audio, r.sr);
      const meta = { chord: it.c, frets: window.GT_DATA.chords[it.c] || null, accepted, codes: r.codes,
        strings: r.strings.map((s) => [s.s, s.st, Math.round(s.v * 100) / 100]),
        on: Array.from(r.on, (v) => Math.round(v * 100) / 100), lesson: C.LESSONS[C.cur ? C.cur() : 0]?.id };
      await api('/clip', { method: 'POST', headers: { 'Content-Type': 'audio/wav', 'X-Clip-Meta': JSON.stringify(meta) }, body: wav16(x, 22050) });
    } catch (e) { /* still */ }
  }

  window.GTCOACH = { init, session, donate, refresh };
})();
