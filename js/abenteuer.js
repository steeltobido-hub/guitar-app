/* Hanumans Reise · Gitarren-Abenteuer nach dem Ramayana (Dezember 2026)
 *
 * Zehn Kapitel, eines pro Stufe des Trainers. Gesteuert mit der echten Gitarre: Einzeltöne zünden
 * Lampen, bauen Steine in Flüsse und öffnen Tore, Akkorde brechen Schilde, Endgegner greifen im Takt an.
 * Geschichte, Übungen, Sprecher: js/epos-data.js (aus tools/epos.py). Bilder und Stimmen wurden einmalig
 * mit Google Cloud erzeugt (tools/gen_assets.py, tools/gen_voice.py) und liegen als Dateien in assets/.
 * Erkennung: gt-hoeren.js (entscheidet), gt-ki.js (nur Bonus „sauber gegriffen“). Alles läuft auf dem Gerät.
 */
(function () {
  'use strict';
  const H = window.GTHOER, D = window.GT_DATA, CH = D.chords, CF = D.fingers, EP = window.EPOS;
  const { SN, SI, OPEN } = H;
  const $ = (id) => document.getElementById(id);
  const W = 480, HH = 270, GY = 234, HERO_SX = 110;
  const SAVE = 'gitarrentrainer.reise', SESS = 'gitarrentrainer.sessions';
  const DEBUG = /[?&]debug\b/.test(location.search), FAST = DEBUG && /fast/.test(location.search);
  const ls = {
    get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };

  // ---------- Bilder ----------
  const IMG = {};
  const img = (src) => { if (!IMG[src]) { const i = new Image(); i.src = src; IMG[src] = i; } return IMG[src]; };
  const spr = (n) => img('assets/spr/' + n + '.png'), bgi = (n) => img('assets/bg/' + n + '.webp');
  const okImg = (i) => i && i.complete && i.naturalWidth > 0;
  function preload(kap) {
    const names = new Set(['hanuman', 'hanuman_flug', 'hanuman_rama', 'mainaka', 'diya', 'diya_aus', 'stein', 'kraut', 'dach', 'tor', 'vanara', 'eichhorn']);
    kap.enc.forEach((e) => { if (e.npc) names.add(e.npc); if (e.spr) names.add(e.spr); (e.foes || []).forEach((f) => names.add(f.spr)); });
    const list = [...names].map(spr).concat([bgi(kap.bg)]);
    return Promise.all(list.map((i) => (okImg(i) ? 1 : new Promise((r) => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); setTimeout(r, 8000); }))));
  }

  // ---------- Ziele ----------
  const T = (t) => {
    if (t[0] === '[') return { k: 'c', c: t.slice(1, -1) };
    const s = SI[t[0]], f = +t.slice(1); return { k: 'n', s, f, m: OPEN[s] + f };
  };
  const sName = (s) => (s === 0 ? 'tiefe E' : s === 5 ? 'hohe e' : SN[s]) + '-Saite';
  const lab = (c) => D.labels[c] || c;
  const tShort = (X) => (X.k === 'c' ? lab(X.c) : SN[X.s] + X.f);
  const tLong = (X) => (X.k === 'c' ? 'Akkord ' + lab(X.c) + ', einmal über alle erlaubten Saiten' : sName(X.s) + ', ' + (X.f ? X.f + '. Bund' : 'leer') + ' · Ton ' + H.nameOf(X.m));

  // ---------- Lehrer-Daten: langsamste Wechsel ----------
  function slowChange(a, b) {
    const v = [];
    ls.get(SESS, []).filter((s) => s.mode === 'wait').forEach((s) => { let prev = null; (s.log || []).forEach((e) => { if (e.k !== 'c') return; if (prev && ((prev === a && e.x === b) || (prev === b && e.x === a))) v.push(e.dt); prev = e.x; }); });
    if (v.length < 2) return 0;
    v.sort((x, y) => x - y); return v[v.length >> 1];
  }

  // ---------- Speicher ----------
  let save = ls.get(SAVE, { kap: {}, diff: 1, voice: true, clean: 0 });
  save.kap = save.kap || {};
  const diff = () => save.diff || 1;

  // ---------- Zustand ----------
  let KAP = null, ENC = [], WORLD = 1000, state = 'title', ei = 0, heroX = 10, walkT = 0, hearts = 3, hurtT = 0, shake = 0;
  let heroScale = 1, heroScaleGoal = 1, lunge = 0;
  let dlg = null, dlgQ = [], dlgShown = 0, dlgDone = null, voice = null, voiceEnd = 0, pend = null, stable = 0, lastAcc = null;
  let parts = [], flash = null, tStart = 0, encT0 = 0, encLog = [], encWrong = 0, lastHitT = 0, t = 0, cleanRun = 0;

  const setuStones = (e) => e.phases.reduce((a, p) => a + p.seq.length, 0);
  const WID = { talk: (e) => (e.npc ? 170 : 70), lichter: (e) => 120 + e.tg.length * 30, steine: (e) => 80 + e.tg.length * 16, feind: () => 150,
    tor: () => 230, lehrer: () => 210, boss: () => 300, setu: (e) => (e.skin === 'berg' ? 200 : 90 + setuStones(e) * 12) };
  const BX0 = 300;
  const total = (e) => e.phases.reduce((a, p) => a + (p.notes ? p.seq.length : p.need), 0);

  function loadKap(id) {
    KAP = EP.kapitel.find((k) => k.id === id);
    let x = 40;
    ENC = KAP.enc.map((e0) => {
      const e = JSON.parse(JSON.stringify(e0));
      e.x = x; x += WID[e.typ](e);
      if (e.tg) e.tgs = e.tg.map(T);
      if (e.steps) e.steps.forEach((s) => (s.tgs = s.tg.map(T)));
      if (e.foes) e.foes.forEach((f) => (f.tgs = f.tg.map(T)));
      reset(e); return e;
    });
    WORLD = x + 160;
    const sv = save.kap[id] || {};
    ei = sv.fertig ? 0 : Math.min(ENC.length - 1, (sv.done ?? -1) + 1);
    for (let i = 0; i < ei; i++) markDone(ENC[i]);
    heroX = ei ? ENC[ei].x - 30 : 10;
    hearts = 3; heroScale = heroScaleGoal = 1; parts = []; msg('', '');
    $('kt').textContent = KAP.titel;
  }
  function reset(e) {
    e.i = 0; e.done = false; e.step = 0;
    if (e.steps) e.steps.forEach((s) => (s.started = false));
    if (e.typ === 'feind') { e.b = 0; e.layer = 0; e.bx = BX0; e.gone = e.foes.map(() => 0); }
    if (e.typ === 'boss' || e.typ === 'setu') { e.ph = -1; e.win = null; e.cur = null; e.prog = 0; e.prog0 = 0; e.hits = 0; e.hurtT = 0; e.atk = 0; e.stones = 0; }
    if (e.typ === 'tor') e.open = 0;
  }
  function markDone(e) {
    e.done = true; if (e.tgs) e.i = e.tgs.length;
    if (e.typ === 'tor') e.open = 1;
    if (e.typ === 'feind') e.gone = e.foes.map(() => 1);
    if (e.typ === 'boss') e.prog = 1;
    if (e.typ === 'setu') e.stones = setuStones(e);
    if (e.typ === 'lehrer') e.step = e.steps.length;
  }

  // ---------- Ziel ----------
  function target() {
    if (state !== 'enc' || dlg) return null;
    const e = ENC[ei];
    if (e.typ === 'feind') { const f = e.foes[e.b]; return f ? f.tgs[e.layer] : null; }
    if (e.typ === 'boss' || e.typ === 'setu') return e.cur || null;
    if (e.typ === 'lehrer') { const s = e.steps[e.step]; return s && s.started ? s.tgs[e.i] : null; }
    return e.tgs && e.i < e.tgs.length ? e.tgs[e.i] : null;
  }

  // ---------- Dialog & Stimmen ----------
  function say(lines, then) { dlgQ = (lines || []).map(([who, text, vid]) => ({ who, text, vid })); dlgDone = then || null; nextLine(); }
  function stopVoice() { if (voice) { voice.onended = null; voice.onerror = null; voice.pause(); voice = null; } H.hold(false); }
  function nextLine() {
    stopVoice();
    if (!dlgQ.length) { dlg = null; lastHitT = performance.now(); $('dlg').style.display = 'none'; const f = dlgDone; dlgDone = null; if (f) f(); hud(); return; }
    dlg = dlgQ.shift(); dlgShown = performance.now(); voiceEnd = 0;
    const nm = EP.namen[dlg.who] || dlg.who;
    $('who').textContent = nm; $('who').style.display = nm ? '' : 'none';
    $('say').textContent = dlg.text; $('dlg').style.display = 'block';
    $('dlg').querySelector('.more').textContent = save.voice !== false ? '▶ tippen zum Überspringen' : '▶ tippen oder Saite anschlagen';
    if (save.voice !== false && dlg.vid && !FAST) {
      const me = dlg, a = new Audio('assets/voice/' + dlg.vid + '.mp3');
      voice = a; H.hold(true);
      a.onended = () => { if (dlg !== me) return; H.hold(false); voice = null; voiceEnd = performance.now(); };
      a.onerror = a.onended;
      a.play().catch(() => a.onended && a.onended());
    }
    hud();
  }
  function advance(byTap) { if (!dlg) return; if (byTap || (!voice && performance.now() - dlgShown > 900)) nextLine(); }

  // ---------- Ablauf ----------
  function startEnc() {
    const e = ENC[ei]; state = 'enc'; encT0 = performance.now(); encLog = []; encWrong = 0; lastHitT = performance.now();
    reset(e);
    if (e.typ === 'talk') return say(e.lines, () => finishEnc());
    if (e.typ === 'lehrer') return lehrerStep(e);
    if (e.typ === 'boss' || e.typ === 'setu') return say(e.lines, () => taktPhase(e, 0));
    say(e.lines, () => hud());
  }
  function lehrerStep(e) {
    const s = e.steps[e.step];
    if (!s) return finishEnc();
    e.i = 0; say(s.lines, () => { s.started = true; hud(); });
  }
  function finishEnc() {
    const e = ENC[ei]; e.done = true; e.cur = null; e.win = null;
    if (e.typ !== 'talk') logSession(e);
    save.kap[KAP.id] = { ...(save.kap[KAP.id] || {}), done: ei }; ls.set(SAVE, save);
    const go = () => {
      ei++;
      if (ei >= ENC.length) { kapFertig(); return; }
      state = 'walk'; if (!e.wachsen) heroScaleGoal = 1; hud();
    };
    if (e.after) say(e.after, go); else go();
  }
  function kapFertig() {
    state = 'kapfertig';
    save.kap[KAP.id] = { done: ENC.length - 1, fertig: true }; ls.set(SAVE, save);
    const idx = EP.kapitel.indexOf(KAP), next = EP.kapitel[idx + 1];
    $('ovh').textContent = next ? `Kapitel ${idx + 1} geschafft!` : 'Hanumans Reise ist vollendet!';
    $('ovp').textContent = `${KAP.titel} · ${Math.max(1, Math.round((performance.now() - tStart) / 60000))} min gespielt` + (cleanRun ? ` · ${cleanRun} Akkorde laut KI sauber gegriffen` : '') + '. Die Übungszeit zählt auch beim Lehrer im Trainer.';
    $('ovnext').hidden = !next; $('ovnext').textContent = next ? `▶ Kapitel ${idx + 2}: ${next.titel}` : '';
    $('ovnext').onclick = () => next && startKap(next.id);
    $('fertig').hidden = false; hud();
  }
  function logSession(e) {
    const hits = encLog.length; if (!hits) return;
    const ss = ls.get(SESS, []), d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    ss.push({ lesson: `reise_${KAP.id}_${ei}`, title: 'Hanumans Reise: ' + KAP.titel, stage: KAP.stufe, mode: 'wait', score: Math.round((100 * hits) / (hits + encWrong)), wrong: encWrong,
      items: hits, secs: Math.round((performance.now() - encT0) / 1000), log: encLog, ki: {}, ts: d.toISOString(), day });
    ls.set(SESS, ss.slice(-300));
  }

  // ---------- Treffer ----------
  function onHit(X, onsetT) {
    const e = ENC[ei], now = performance.now();
    const t0 = (e.typ === 'boss' || e.typ === 'setu') && e.win ? Math.max(e.win.t0, lastHitT) : lastHitT;
    encLog.push({ k: X.k, x: X.k === 'c' ? X.c : SN[X.s] + ':' + X.f, w: 0, dt: Math.round(now - t0) }); lastHitT = now;
    lastAcc = X.k === 'n' ? X.m : null; stable = 0; pend = null;
    msg('', ''); lunge = 1; H.sfx('tick');
    if (X.k === 'c' && window.GTKI && GTKI.ready() && onsetT != null) {
      const myEi = ei;
      GTKI.checkChord(onsetT, CH[X.c], X.c).then((r) => {
        if (!r || myEi !== ei) return;
        let note = '';
        if (r.ok) { save.clean = (save.clean || 0) + 1; ls.set(SAVE, save); cleanRun++; note = '✨ sauber gegriffen'; sparkle(HERO_SX + 16, GY - 50, '#8fd3ff', 12); }
        else if (r.hints.length) note = '💡 ' + r.hints.join(' · ');
        if (note) { msg(note, r.ok ? 'ok' : ''); setTimeout(() => { if ($('tmsg').textContent === note) msg('', ''); }, 3500); }
      }).catch(() => {});
    }
    const sx = (x) => x - camX();
    if (e.typ === 'lichter') { sparkle(sx(lampX(e, e.i)) + 6, GY - 20, e.skin === 'dach' ? '#ff8a3d' : '#f6d55c', 16); e.i++; if (e.i >= e.tgs.length) finishEnc(); }
    else if (e.typ === 'steine') { sparkle(sx(gapOf(e)[0] + e.i * 16 + 8), GY, '#c2c7d6', 10); e.i++; if (e.i >= e.tgs.length) finishEnc(); }
    else if (e.typ === 'tor') {
      e.i++; const p = e.i / e.tgs.length;
      if (e.skin === 'schrumpfen') heroScaleGoal = 1 - 0.75 * p;
      sparkle(sx(e.x + 170), GY - 60 - Math.random() * 40, '#8fd3ff', 10);
      if (e.i >= e.tgs.length) { if (e.skin === 'schrumpfen') setTimeout(() => (heroScaleGoal = 1), 2500); finishEnc(); }
    }
    else if (e.typ === 'lehrer') {
      const s = e.steps[e.step]; e.i++;
      sparkle(HERO_SX + 16, GY - 40, '#f6d55c', 12);
      if (e.wachsen) heroScaleGoal = 1 + 0.9 * (e.i / s.tgs.length);
      if (e.i >= s.tgs.length) { e.step++; lehrerStep(e); }
    }
    else if (e.typ === 'feind') {
      shake = 4; H.sfx('hit'); sparkle(HERO_SX + 30 + e.bx, GY - 40, '#f4f1e8', 14);
      e.layer++; e.bx = Math.min(BX0, e.bx + 40);
      if (e.layer >= e.foes[e.b].tgs.length) { e.gone[e.b] = 1; e.b++; e.layer = 0; e.bx = BX0; if (e.b >= e.foes.length) finishEnc(); }
    }
    else if (e.typ === 'boss' || e.typ === 'setu') taktHit(e);
    hud();
  }
  function onWrong(text) { encWrong++; msg(text, 'bad'); flash = { t: performance.now() }; }
  function hurt() {
    hearts--; hurtT = 0.6; shake = 6; H.sfx('hit'); hud();
    if (hearts <= 0) {
      const e = ENC[ei], ph = e.ph;
      e.win = null; e.cur = null;
      say([['', 'Hanuman sinkt kurz zu Boden, sammelt seine Kraft und steht wieder auf. Noch einmal!']], () => {
        hearts = 3; msg('', '');
        if (e.typ === 'boss') taktPhase(e, Math.max(0, ph)); else { reset(e); hud(); }
      });
    }
  }

  // ---------- Takt (Endgegner & Brücke) ----------
  function taktPhase(e, ph) {
    msg('', '');
    if (ph >= e.phases.length) { e.cur = null; e.win = null; e.prog = 1; finishEnc(); return; }
    const p = e.phases[ph];
    e.ph = ph; e.n = 0; e.hits = 0; e.plan = p;
    e.prog0 = e.phases.slice(0, ph).reduce((a, q) => a + (q.notes ? q.seq.length : q.need), 0) / total(e); e.prog = e.prog0;
    if (p.notes) { e.win = null; e.cur = T(p.seq[0]); hud(); return; }
    let slow = 1;
    for (let i = 1; i < p.seq.length; i++) { const a = p.seq[i - 1].slice(1, -1), b = p.seq[i].slice(1, -1); if (a !== b && slowChange(a, b) > 2500) slow = 0.85; }
    e.bpm = p.bpm * diff() * slow;
    e.win = { t0: performance.now() + 1500, hit: false }; e.cur = null; hud();
  }
  function taktHit(e) {
    const p = e.plan;
    if (p.notes) {
      e.n++; e.prog = e.prog0 + e.n / total(e); e.hurtT = 0.3; shake = 3;
      sparkle(bossSX(e), GY - 70, '#f6d55c', 16);
      if (e.n >= p.seq.length) { e.cur = null; nextPhase(e); } else e.cur = T(p.seq[e.n]);
      return;
    }
    e.win.hit = true; e.hits++; e.cur = null;
    if (e.typ === 'boss') { e.prog = Math.min(e.prog0 + e.hits / total(e), 1); e.hurtT = 0.4; shake = 5; H.sfx('hit'); }
    else { e.stones++; if (e.skin !== 'berg') sparkle(stoneX(e, e.stones - 1) - camX() + 6, GY, '#c2c7d6', 10); }
  }
  function nextPhase(e) {
    e.win = null; e.cur = null;
    const b = (e.between || [])[e.ph];
    if (b && e.ph + 1 < e.phases.length) say(b, () => taktPhase(e, e.ph + 1)); else taktPhase(e, e.ph + 1);
  }
  function taktUpdate(e) {
    if (!e.win || dlg || !e.plan || e.plan.notes) return;
    const bd = 60000 / e.bpm, now = performance.now(), el = now - e.win.t0;
    if (el < 0) { if (e.cur) { e.cur = null; hud(); } return; }
    if (!e.win.hit && !e.cur) { e.cur = T(e.plan.seq[e.n]); hud(); }
    if (el >= bd * 4) {
      if (!e.win.hit) {
        if (e.typ === 'boss') { e.atk = 0.5; hurt(); if (hearts <= 0) return; }
        else msg('Dieser Stein ist versunken. Weiter im Takt!', '');
      }
      e.n++;
      if (e.n >= e.plan.seq.length) {
        if (e.hits >= e.plan.need) nextPhase(e);
        else {
          const ph = e.ph, hits = e.hits; e.win = null; e.cur = null;
          if (e.typ === 'setu') e.stones = Math.max(0, e.stones - hits);
          say([['', `${hits} von ${e.plan.seq.length} getroffen, nötig sind ${e.plan.need}. Greif den nächsten Akkord schon, während der alte noch klingt. Noch einmal!`]], () => taktPhase(e, ph));
        }
        return;
      }
      e.win = { t0: e.win.t0 + bd * 4, hit: false }; e.cur = T(e.plan.seq[e.n]); lastAcc = null; msg('', ''); hud();
    }
  }

  // ---------- Hören ----------
  function listen() {
    const a = H.analyze(); if (!a) return;
    $('lvl').firstChild.style.width = Math.round(Math.min(1, a.rms * 12) * 100) + '%';
    const now = H.now();
    if (dlg) { if (a.onset != null) advance(false); pend = null; return; }
    const X = target();
    if (a.onset != null) pend = { t: a.onset, frames: 0, start: now, ch: new Float32Array(12) };
    if (!X) { pend = null; return; }
    if (X.k === 'n') {
      if (pend) {
        pend.frames++;
        if (a.pitch && Math.abs(a.pitch.m - X.m) < 0.5) return onHit(X, pend.t);
        if (a.pitch && pend.frames >= 6) {
          const oct = H.nameOf(a.pitch.m) === H.nameOf(X.m);
          onWrong(oct ? `Richtiger Ton, aber eine Oktave zu ${a.pitch.m > X.m ? 'hoch' : 'tief'}. Gesucht: ${tLong(X)}.` : `Das war ${H.nameOf(a.pitch.m)}, gesucht ist ${H.nameOf(X.m)} (${tLong(X)}).`);
          pend = null;
        } else if (pend.frames > 20) pend = null;
      } else if (a.pitch && Math.abs(a.pitch.m - X.m) < 0.5 && lastAcc !== X.m) { if (++stable >= 3) onHit(X, null); }
      else stable = 0;
    } else if (pend) {
      H.chroma(pend.ch);
      if (now - pend.start >= 0.3) {
        const j = H.judge(pend.ch, X.c), on = pend.t; pend = null;
        if (j.ok) onHit(X, on); else onWrong(`Klang nach ${lab(j.best)}, gesucht ist ${lab(X.c)}. Alle Finger fest und steil?`);
      }
    }
  }

  // ---------- Zeichnen ----------
  const px = $('px'), g = px.getContext('2d'), tx = $('tx'), gt = tx.getContext('2d');
  g.imageSmoothingEnabled = false;
  let K = 1;
  function fit() {
    const r = tx.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    tx.width = Math.round(r.width * dpr); tx.height = Math.round(r.height * dpr);
    K = r.width / W; gt.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  addEventListener('resize', fit);
  const camX = () => Math.max(0, Math.min(WORLD - W, heroX - HERO_SX));
  const heroSX = () => Math.round(heroX - camX());
  const lampX = (e, i) => e.x + 70 + i * 30;
  const gapOf = (e) => [e.x + 34, e.x + 34 + e.tgs.length * 16];
  const stoneX = (e, i) => e.x + 40 + i * 12;
  const bossSX = (e) => e.x + 280 - camX();
  const hash = (n) => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
  function sparkle(x, y, col, n) { for (let i = 0; i < n; i++) parts.push({ x, y, vx: (Math.random() - 0.5) * 80, vy: -Math.random() * 80 - 10, life: 0.7 + Math.random() * 0.5, col }); }
  function circ(cx, cy, r) { for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r - y * y)); g.fillRect(cx - w, cy + y, 2 * w + 1, 1); } }
  const FLIP = new Set(['angada']);                   // Bilder, die nach rechts statt nach links schauen
  function drawSpr(name, x, yFeet, scale = 1, alpha = 1, flipX = false) {
    const i = spr(name); if (!okImg(i)) return null;
    if (FLIP.has(name)) flipX = !flipX;
    const w = Math.round(i.naturalWidth * scale), h = Math.round(i.naturalHeight * scale);
    g.globalAlpha = alpha;
    if (flipX) { g.save(); g.translate(Math.round(x) + w, 0); g.scale(-1, 1); g.drawImage(i, 0, Math.round(yFeet - h), w, h); g.restore(); }
    else g.drawImage(i, Math.round(x), Math.round(yFeet - h), w, h);
    g.globalAlpha = 1;
    return { w, h };
  }
  const BODEN = {
    erde: ['#5d8a3a', '#3f6b2c', '#6b4a2e', '#553a24'], gras: ['#4f9e4a', '#2f7a46', '#3d3026', '#2e241c'],
    stein: ['#8d8a96', '#6a6775', '#4a4753', '#3a3842'], sand: ['#e3c98f', '#c9ab6d', '#b8955a', '#a07f48'],
    schnee: ['#f2f6fb', '#c9d6e6', '#8da2bd', '#6e83a0'],
  };
  function ground(cx) {
    const fly = KAP.flug, cols = BODEN[KAP.boden] || BODEN.erde, gaps = [];
    ENC.forEach((e) => { if (e.typ === 'steine') gaps.push(gapOf(e)); if (e.typ === 'setu' && e.skin !== 'berg') gaps.push([e.x + 40, e.x + 40 + setuStones(e) * 12]); });
    for (let x = 0; x < W; x++) {
      const wx = Math.floor(x + cx);
      if (fly || gaps.some(([a, b]) => wx >= a && wx < b)) {
        g.fillStyle = fly ? '#1f4e8c' : '#245a9e'; g.fillRect(x, GY + 4, 1, HH - GY - 4);
        if (((wx + Math.floor(t * 10)) % 11) < 2) { g.fillStyle = '#9fd8ff'; g.fillRect(x, GY + 7 + ((wx >> 2) % 4) * 7, 1, 1); }
        continue;
      }
      g.fillStyle = cols[0]; g.fillRect(x, GY, 1, 3);
      g.fillStyle = cols[1]; g.fillRect(x, GY + 3, 1, 3);
      g.fillStyle = cols[2]; g.fillRect(x, GY + 6, 1, HH - GY - 6);
      const h = hash(wx);
      if (KAP.boden === 'stein' && wx % 24 === 0) { g.fillStyle = cols[3]; g.fillRect(x, GY + 6, 1, HH - GY - 6); }
      if (h < 0.06) { g.fillStyle = cols[3]; g.fillRect(x, GY + 12 + Math.floor(h * 300) % 22, 2, 1); }
    }
  }
  function background(cx) {
    const b = bgi(KAP.bg);
    if (okImg(b)) {
      const bw = b.naturalWidth * (HH / b.naturalHeight), f = Math.max(0, Math.min(1, cx / Math.max(1, WORLD - W)));
      g.drawImage(b, -Math.round((bw - W) * f), 0, Math.round(bw), HH);
    } else { g.fillStyle = '#2a2140'; g.fillRect(0, 0, W, HH); }
  }
  function drawEnc(e, cx) {
    const sx = (x) => Math.round(x - cx), here = ENC[ei] === e && state === 'enc';
    if (e.typ === 'talk' && e.npc && (here || !e.done)) drawSpr(e.npc, sx(e.x + 110), GY);
    if (e.typ === 'lehrer' && e.npc && (here || !e.done)) {
      const vis = e.vision, a = vis ? 0.55 + 0.1 * Math.sin(t * 3) : 1;
      if (vis) { g.globalAlpha = 0.18; g.fillStyle = '#bfe3ff'; circ(sx(e.x + 155), GY - 34, 36); g.globalAlpha = 1; }
      drawSpr(e.npc, sx(e.x + 130), GY, 1, a);
    }
    if (e.typ === 'lichter') e.tgs.forEach((X, i) => {
      const x = sx(lampX(e, i)); if (x < -40 || x > W + 40) return;
      const lit = i < e.i;
      if (e.skin === 'dach') {
        drawSpr('dach', x - 12, GY);
        if (lit) for (let k = 0; k < 6; k++) { const h = 6 + Math.round(8 * Math.abs(Math.sin(t * 9 + k * 1.7 + i))); g.fillStyle = k % 2 ? '#ff7b2e' : '#ffd23f'; g.fillRect(x - 6 + k * 4, GY - 38 - h, 3, h); }
      } else if (e.skin === 'kraut') {
        if (lit) { g.globalAlpha = 0.3 + 0.1 * Math.sin(t * 5 + i); g.fillStyle = '#ffe680'; circ(x + 6, GY - 10, 12); g.globalAlpha = 1; }
        drawSpr('kraut', x - 4, GY, 1, lit ? 1 : 0.4);
      } else {
        if (lit) { g.globalAlpha = 0.25 + 0.08 * Math.sin(t * 6 + i); g.fillStyle = '#f6d55c'; circ(x + 7, GY - 12, 12); g.globalAlpha = 1; }
        drawSpr(lit ? 'diya' : 'diya_aus', x, GY);
      }
    });
    if (e.typ === 'steine') {
      const [g0] = gapOf(e);
      for (let i = 0; i < e.tgs.length; i++) {
        const x = sx(g0 + i * 16);
        if (i < e.i) drawSpr('stein', x - 1, GY + 10, 0.9);
        else if (i === e.i && here) { g.fillStyle = `rgba(246,213,92,${0.35 + 0.25 * Math.sin(t * 6)})`; g.fillRect(x + 1, GY + 1, 14, 3); }
      }
    }
    if (e.typ === 'setu' && e.skin !== 'berg') for (let i = 0; i < e.stones; i++) drawSpr('stein', sx(stoneX(e, i)) - 3, GY + 10, 0.75);
    if (e.typ === 'setu' && here && !e.done) {
      if (e.skin === 'berg') {
        const p = Math.min(1, (e.prog0 || 0) + (e.hits || 0) / total(e)), my = GY - 70 - p * 40, mx = heroSX() + 20;
        g.fillStyle = '#5a4a3a'; for (let y = 0; y < 50; y++) { const w = Math.round(y * 0.9); g.fillRect(mx - w, my + y - 50, 2 * w, 1); }
        g.fillStyle = '#e8eef7'; for (let y = 0; y < 12; y++) { const w = Math.round(y * 0.9); g.fillRect(mx - w, my + y - 50, 2 * w, 1); }
        for (let k = 0; k < 7; k++) { g.fillStyle = '#ffe680'; g.fillRect(mx - 30 + hash(k) * 60, my - 20 + hash(k + 9) * 18, 2, 2); }
      } else { drawSpr('vanara', sx(e.x) + 330, GY); if (KAP.id === 'k6' && e.ph >= 1) drawSpr('eichhorn', sx(e.x) + 300, GY); }
    }
    if (e.typ === 'tor') {
      if (e.skin === 'berg') {
        const x = sx(e.x + 120), d = drawSpr('mainaka', x, GY + 26);
        if (d) { g.globalAlpha = 0.12 + 0.05 * e.i; g.fillStyle = '#fff2a8'; circ(Math.round(x + d.w / 2), Math.round(GY - d.h / 2 + 10), Math.round(d.w / 2)); g.globalAlpha = 1; }
      } else if (e.skin === 'schrumpfen') { if (here || !e.done) drawSpr(e.npc, sx(e.x + 180), GY + 24); }
      else if (e.skin === 'ruf') { for (let k = 0; k < Math.min(e.i >> 1, 6); k++) drawSpr('vanara', heroSX() - 40 - k * 26, GY, 0.85, 1, true); }
      else { const o = Math.min(1, e.open || 0); drawSpr('tor', sx(e.x + 120), GY - o * 100, 1, 1 - o * 0.7); }
    }
    if (e.typ === 'feind' && here) {
      const f = e.foes[e.b];
      if (f) {
        const x = heroSX() + 36 + e.bx, d = drawSpr(f.spr, x, KAP.flug ? GY + 24 : GY);
        if (d && e.layer < f.tgs.length) {             // Schild mit der Aufgabe
          const shx = x - 6, shy = GY - Math.min(d.h, 70) * 0.6;
          g.fillStyle = '#1b1b2a'; circ(shx, shy, 11);
          g.fillStyle = ['#d8b44a', '#c2c7d6', '#8fd3ff', '#e88a5a'][e.layer % 4]; circ(shx, shy, 9);
          g.fillStyle = '#fff7d6'; g.fillRect(shx - 4, shy - 6, 3, 3);
        }
      }
    }
    if (e.typ === 'boss' && (here || !e.done) && e.prog < 1) {
      const x = bossSX(e), i = spr(e.spr), hurtA = (e.hurtT || 0) > 0 && Math.floor(t * 20) % 2;
      if (okImg(i)) drawSpr(e.spr, x - i.naturalWidth / 2, GY, 1, hurtA ? 0.45 : 1);
      if (e.atk > 0) { g.fillStyle = 'rgba(246,213,92,.75)'; const r = Math.round((0.5 - e.atk) * 300); g.fillRect(x - r, GY - 3, 6, 3); }
    }
  }
  function render() {
    if (!KAP) return;
    const cx = camX(), sh = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0;
    g.save(); g.translate(sh, 0);
    background(cx); ground(cx);
    ENC.forEach((e) => { if (e.x - cx < W + 120 && e.x - cx > -440) drawEnc(e, cx); });
    const moving = state === 'walk', fly = KAP.flug, hs = heroScale, hx = heroSX();
    const bob = fly ? Math.round(Math.sin(t * 3) * 3) : moving ? -Math.abs(Math.round(Math.sin(walkT * 9) * 2)) : 0;
    if (!(hurtT > 0 && Math.floor(t * 20) % 2)) drawSpr(fly ? 'hanuman_flug' : KAP.traegt ? 'hanuman_rama' : 'hanuman', hx - 16 * (hs - 1) + Math.round(lunge * 10), (fly ? GY - 50 : GY) + bob, hs);
    if (flash && performance.now() - flash.t < 900) {
      const fx = hx + 14, fy = (fly ? GY - 50 : GY) - 64 * hs - 14;
      g.fillStyle = '#1b1b2a'; g.fillRect(fx, fy, 10, 12); g.fillStyle = '#f4f1e8'; g.fillRect(fx + 1, fy + 1, 8, 10);
      g.fillStyle = '#e5484d'; g.fillRect(fx + 3, fy + 2, 4, 2); g.fillRect(fx + 6, fy + 4, 1, 2); g.fillRect(fx + 4, fy + 6, 2, 1); g.fillRect(fx + 4, fy + 9, 2, 2);
    }
    parts.forEach((p) => { g.globalAlpha = Math.max(0, Math.min(1, p.life * 1.5)); g.fillStyle = p.col; g.fillRect(Math.round(p.x), Math.round(p.y), 2, 2); });
    g.globalAlpha = 1; g.restore();
    labels(cx);
  }
  function lbl(text, x, y, size, col, bgc) {
    gt.font = `700 ${size}px "Courier New",ui-monospace,monospace`; gt.textAlign = 'center'; gt.textBaseline = 'bottom';
    const X = x * K, Y = y * K;
    if (bgc) { const w = gt.measureText(text).width + 12; gt.fillStyle = bgc; gt.fillRect(X - w / 2, Y - size - 5, w, size + 8); }
    gt.lineWidth = 3; gt.strokeStyle = '#1b1b2a'; gt.strokeText(text, X, Y); gt.fillStyle = col; gt.fillText(text, X, Y);
  }
  function labels(cx) {
    const r = tx.getBoundingClientRect(); gt.clearRect(0, 0, r.width, r.height);
    const e = ENC[ei], fs = Math.max(12, Math.round(3.6 * K)), X = target(), BG = 'rgba(20,16,36,.72)';
    if (!e || state !== 'enc') return;
    const hx = heroSX(), heroTop = (KAP.flug ? GY - 50 : GY) - (KAP.traegt ? 84 : 64) * heroScale;
    if (e.typ === 'lichter') e.tgs.forEach((Y, i) => { if (i >= e.i && i < e.i + 3) lbl(tShort(Y), lampX(e, i) - cx + 7, GY - (e.skin === 'dach' ? 46 : 24), i === e.i ? fs + 3 : fs, i === e.i ? '#ffe680' : '#b9b3d6', i === e.i && !dlg ? BG : null); });
    if (e.typ === 'steine' && X) lbl(tShort(X), gapOf(e)[0] + e.i * 16 + 8 - cx, GY - 6, fs + 3, '#ffe680', BG);
    if (e.typ === 'tor' && X) lbl(tShort(X), e.x + 175 - cx, GY - 118, fs + 4, '#8fd3ff', BG);
    if (e.typ === 'lehrer' && X) lbl(tShort(X), hx + 16, Math.max(24, heroTop - 6), fs + 6, '#ffe680', BG);
    if (e.typ === 'feind' && X) lbl(tShort(X), hx + 30 + e.bx, GY - 82, fs + 6, '#ffffff', BG);
    if ((e.typ === 'boss' || e.typ === 'setu') && e.ph >= 0 && !e.done) {
      if (e.typ === 'boss') {
        const bx = bossSX(e), i = spr(e.spr), top = Math.max(40, GY - (okImg(i) ? i.naturalHeight : 80) - 14);
        const w = 80 * K, x0 = (bx - 40) * K, y0 = top * K;
        gt.fillStyle = '#1b1b2a'; gt.fillRect(x0 - 2, y0 - 2, w + 4, 12); gt.fillStyle = '#e5484d'; gt.fillRect(x0, y0, w * (1 - e.prog), 8);
        if (X) lbl(tShort(X), bx, top - 6, fs + 8, '#ffe680', BG);
      } else if (X) lbl(tShort(X), hx + 130, GY - 80, fs + 8, '#ffe680', BG);
      if (e.win && e.plan && !e.plan.notes) {
        const bd = 60000 / e.bpm, el = performance.now() - e.win.t0, beat = el < 0 ? -1 : Math.floor(el / bd);
        for (let k = 0; k < 4; k++) {
          const x0 = (hx - 4 + k * 10) * K, y0 = Math.max(4, heroTop - 16) * K, sz = 7 * K;
          gt.fillStyle = '#1b1b2a'; gt.fillRect(x0 - 1, y0 - 1, sz + 2, sz + 2);
          gt.fillStyle = e.win.hit ? '#4fae55' : k < beat ? '#5a5f78' : k === beat ? (k === 3 ? '#e5484d' : '#f6d55c') : '#f4f1e8';
          gt.fillRect(x0, y0, sz, sz);
        }
      }
    }
  }

  // ---------- Takt der Welt ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    if (state === 'walk') {
      const e = ENC[ei];
      if (heroX < e.x) { heroX = Math.min(e.x, heroX + (FAST ? 260 : 46) * dt); walkT += dt; } else startEnc();
    }
    if (state === 'enc') {
      const e = ENC[ei];
      if (e.typ === 'feind' && !dlg && e.b < e.foes.length) {
        e.bx -= ((BX0 * diff()) / 13) * dt;
        if (e.bx <= 0) {
          e.bx = BX0;
          if (e.freund) { msg('Angada tippt dich mit dem Schild an. Nochmal!', ''); shake = 3; } else hurt();
        }
      }
      if (e.typ === 'boss' || e.typ === 'setu') { taktUpdate(e); if (e.atk > 0) e.atk -= dt; if (e.hurtT > 0) e.hurtT -= dt; }
    }
    ENC.forEach((e) => { if (e.typ === 'tor' && e.done) e.open = Math.min(1, (e.open || 0) + dt * 0.8); });
    if (dlg && !voice && voiceEnd && performance.now() - voiceEnd > 900) advance(true);
    if (hurtT > 0) hurtT -= dt; if (shake > 0) shake = Math.max(0, shake - dt * 20); if (lunge > 0) lunge = Math.max(0, lunge - dt * 5);
    heroScale += (heroScaleGoal - heroScale) * Math.min(1, dt * 3);
    parts.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 140 * dt; p.life -= dt; }); parts = parts.filter((p) => p.life > 0);
    if (H.ready() && state !== 'title') listen();
    render();
    requestAnimationFrame(frame);
  }

  // ---------- Anzeige unten ----------
  function msg(text, cls) { $('tmsg').textContent = text; $('tmsg').className = cls || ''; }
  function hud() {
    $('hearts').innerHTML = [0, 1, 2].map((i) => `<span class="${i < hearts ? '' : 'off'}">♥</span>`).join('');
    const X = target(), e = ENC[ei];
    if (!X && !dlg && state === 'enc' && e && (e.typ === 'boss' || e.typ === 'setu') && e.win && e.plan && !e.plan.notes && e.n + 1 < e.plan.seq.length) {
      const nx = T(e.plan.seq[e.n + 1]);
      $('tname').textContent = tShort(nx); $('tsub').textContent = (e.win.hit ? 'Treffer! ' : '') + 'Als Nächstes kommt ' + tShort(nx) + '. Schon mal greifen.';
      $('tdia').innerHTML = diagram(nx); $('bhear').disabled = false; $('bhear').dataset.t = JSON.stringify(nx); return;
    }
    $('tname').textContent = X ? tShort(X) : dlg ? '…' : '॥';
    $('tsub').textContent = X ? tLong(X) : dlg ? (save.voice !== false ? 'Hör zu …' : 'Tippe oder schlag eine Saite an.') : state === 'walk' ? 'Hanuman ist unterwegs …' : '';
    $('tdia').innerHTML = X ? diagram(X) : '';
    $('bhear').disabled = !X; $('bhear').dataset.t = X ? JSON.stringify(X) : '';
  }
  function diagram(X) {
    const X0 = 40, FW = 46, Y0 = 12, G = 14, w = X0 + 4 * FW + 8, h = Y0 + 5 * G + 14, y = (s) => Y0 + (5 - s) * G;
    let o = `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" font-family="Courier New,monospace" font-weight="700">`;
    o += `<rect x="${X0}" y="${Y0}" width="${4 * FW}" height="${5 * G}" fill="#2c2238"/>`;
    for (let f = 0; f <= 4; f++) o += `<line x1="${X0 + f * FW}" y1="${Y0}" x2="${X0 + f * FW}" y2="${Y0 + 5 * G}" stroke="${f ? '#8b7aa8' : '#f4e8c8'}" stroke-width="${f ? 2 : 5}"/>`;
    for (let s = 0; s < 6; s++) o += `<line x1="${X0}" y1="${y(s)}" x2="${X0 + 4 * FW}" y2="${y(s)}" stroke="#e3cf9b" stroke-width="${1 + (5 - s) * 0.35}"/><text x="4" y="${y(s) + 5}" fill="#b9a8d6" font-size="13">${SN[s]}</text>`;
    for (let f = 1; f <= 4; f++) o += `<text x="${X0 + (f - 0.5) * FW}" y="${h - 1}" fill="#b9a8d6" font-size="11" text-anchor="middle">${f}</text>`;
    const dot = (s, f, fg) => (o += `<circle cx="${X0 + (f - 0.5) * FW}" cy="${y(s)}" r="7" fill="#f6c94c"/><text x="${X0 + (f - 0.5) * FW}" y="${y(s) + 4}" fill="#1b1b2a" font-size="11" text-anchor="middle">${fg || ''}</text>`);
    const open = (s) => (o += `<circle cx="${X0 - 12}" cy="${y(s)}" r="5" fill="none" stroke="#8be08f" stroke-width="2"/>`);
    const mute = (s) => (o += `<text x="${X0 - 12}" y="${y(s) + 5}" fill="#ff8a8d" font-size="14" text-anchor="middle">×</text>`);
    if (X.k === 'n') { if (X.f) dot(X.s, X.f, Math.min(4, X.f)); else open(X.s); }
    else CH[X.c].forEach((f, s) => (f < 0 ? mute(s) : f === 0 ? open(s) : dot(s, f, CF[X.c][s])));
    return o + '</svg>';
  }

  // ---------- Kapitelauswahl & Start ----------
  function renderMenu() {
    $('kaps').innerHTML = EP.kapitel.map((k, i) => {
      const sv = save.kap[k.id] || {}, st = sv.fertig ? '✓' : sv.done >= 0 ? '…' : '';
      return `<button class="kap${sv.fertig ? ' done' : ''}" data-id="${k.id}"><b>${i + 1}. ${k.titel} <i>${st}</i></b><span>${k.sub}</span></button>`;
    }).join('');
    $('kaps').querySelectorAll('.kap').forEach((b) => (b.onclick = () => startKap(b.dataset.id)));
    // Großer Start-Knopf: das zuletzt begonnene, noch nicht fertige Kapitel, sonst das erste offene
    const last = EP.kapitel.find((k) => (save.kap[k.id] || {}).done >= 0 && !(save.kap[k.id] || {}).fertig)
      || EP.kapitel.find((k) => !(save.kap[k.id] || {}).fertig) || EP.kapitel[0];
    const idx = EP.kapitel.indexOf(last), begun = (save.kap[last.id] || {}).done >= 0;
    $('bstart').textContent = begun ? `▶ Weiterspielen: ${idx + 1}. ${last.titel}` : idx ? `▶ Weiter mit Kapitel ${idx + 1}: ${last.titel}` : "▶ Los geht's: Kapitel 1";
    $('bstart').onclick = () => startKap(last.id);
    $('bdiff').value = String(save.diff || 1); $('bvoice').checked = save.voice !== false;
  }
  let starting = false;
  function startErr(text) {
    starting = false; $('bstart').disabled = false; renderMenu();
    $('terr').textContent = text; $('terr').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  async function startKap(id) {
    if (starting) return;
    starting = true; $('terr').textContent = '';
    save.diff = +$('bdiff').value; save.voice = $('bvoice').checked; ls.set(SAVE, save);
    const btn = $('bstart'); btn.disabled = true; btn.textContent = '🎤 Mikro wird gestartet …';
    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
      return startErr('Dieser Browser gibt dem Spiel kein Mikrofon. Öffne die Seite direkt in Chrome (Android) oder Safari (iPhone), nicht im Telegram- oder Instagram-Browser.');
    const slow = setTimeout(() => { if (starting) $('terr').textContent = 'Warte auf die Mikrofon-Erlaubnis … Falls keine Abfrage zu sehen ist: oben in der Adresszeile auf das Schloss tippen und das Mikrofon erlauben.'; }, 4000);
    let okMic;
    try { okMic = DEBUG && /nomic/.test(location.search) ? (H.audio(), true) : await H.mic(); } catch (e) { okMic = false; }
    clearTimeout(slow);
    if (!okMic) return startErr('Das Mikrofon ist blockiert. Tipp in der Adresszeile auf das Schloss, erlaube das Mikrofon und versuch es nochmal.');
    starting = false; btn.disabled = false;
    try { if (navigator.wakeLock) await navigator.wakeLock.request('screen'); } catch (e) {}
    stopVoice(); dlg = null; dlgQ = []; $('dlg').style.display = 'none';
    $('title').style.display = 'none'; $('fertig').hidden = true; $('lade').hidden = false;
    loadKap(id); await preload(KAP); $('lade').hidden = true;
    fit(); tStart = performance.now(); cleanRun = 0; state = 'walk'; hud();
  }
  $('dlg').onclick = () => advance(true);
  $('bhear').onclick = () => { const d = $('bhear').dataset.t; if (!d) return; const X = JSON.parse(d); H.play(X.k === 'c' ? X.c : X.m); };
  $('bmenu').onclick = () => { stopVoice(); dlg = null; dlgQ = []; $('dlg').style.display = 'none'; state = 'title'; $('fertig').hidden = true; renderMenu(); $('title').style.display = 'flex'; };
  $('ovmenu').onclick = $('bmenu').onclick;
  renderMenu(); loadKap(EP.kapitel[0].id); preload(KAP); fit(); hud(); requestAnimationFrame(frame);

  if (DEBUG) window.ADV = {
    hit: () => { const X = target(); if (X) onHit(X, null); else advance(true); },
    wrong: () => onWrong('Test'),
    state: () => ({ state, kap: KAP && KAP.id, ei, typ: ENC[ei] && ENC[ei].typ, T: target() && tShort(target()), dlg: dlg && dlg.text, hearts, heroX: Math.round(heroX) }),
    skipDlg: () => { if (dlg) nextLine(); },
    start: (id) => startKap(id),
  };
})();
