/* Das Klangtal · Gitarren-Abenteuer, Region 1 (Dezember 2026)
 *
 * Pixel-Abenteuer, gesteuert mit der echten Gitarre: Einzeltöne zünden Laternen und bauen
 * Brücken, Akkorde brechen Schilde, der Endgegner greift im Takt an. Erkennung: gt-hoeren.js
 * (schnell, entscheidet), gt-ki.js (nur Bonus „sauber gegriffen“). Fortschritt und Übungszeit
 * landen in localStorage, die Übungen zählen auch für den Lehrer im Trainer.
 */
(function () {
  'use strict';
  const H = window.GTHOER, D = window.GT_DATA, CH = D.chords, CF = D.fingers;
  const { SN, SI, OPEN } = H;
  const $ = (id) => document.getElementById(id);
  const W = 240, HH = 135, GY = 104;                 // Pixel-Auflösung, Boden-Oberkante
  const SAVE = 'gitarrentrainer.abenteuer', SESS = 'gitarrentrainer.sessions';
  const DEBUG = /[?&]debug\b/.test(location.search);
  const ls = {
    get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };

  // ---------- Farben & Sprites ----------
  const P = { k: '#1b1b2a', w: '#f4f1e8', s: '#f0c39a', h: '#c8413b', H: '#8f2b2b', b: '#3f63c8', B: '#2b437f', g: '#b7773a', d: '#6b4226',
    y: '#f6d55c', Y: '#e09b2d', G: '#4fae55', J: '#2f7a46', n: '#9aa0b4', N: '#5a5f78', r: '#b5562f', o: '#e0823d', l: '#8fd3ff', m: '#7a5c8e', M: '#4e3a63' };
  function spr(rows, pal = P) {
    const c = document.createElement('canvas'); c.width = rows[0].length; c.height = rows.length;
    const g = c.getContext('2d');
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') { g.fillStyle = pal[ch]; g.fillRect(x, y, 1, 1); } }));
    return c;
  }
  const HERO_TOP = [
    '....kkkk....',
    '...khhhHk...',
    '..khhhhhHk..',
    '.kkHHHHHHkk.',
    '...kssssk...',
    '...ksskskk..',
    '...kssssk...',
    '..kbbbbbbk..',
    '.kbbbbbbbbk.',
    '.ksbgggbbsk.',
    '.kbgyygdddd.',
    '.kbbgggbbk..',
    '..kbbbbbbk..',
  ];
  const LEGS = [['..kBBkkBBk..', '..kdk..kdk..', '.kkkk..kkkk.'], ['..kBBkkBBk..', '.kdk....kdk.', 'kkkk....kkkk']];
  const hero = [spr(HERO_TOP.concat(LEGS[0])), spr(HERO_TOP.concat(LEGS[1]))];
  const BARD = spr([
    '....kkkk....', '...knnnNk...', '..knnnnnNk..', '.kkNNNNNNkk.', '...kssssk...', '...ksskskk..', '...kwwwwk...',
    '..kmwwwwmk..', '.kmmwwwwmmk.', '.ksmmwwmmsk.', '.kmmmmmmmmk.', '.kmmmmmmmmk.', '..kmmmmmmk..', '..kMMMMMMk..', '..kdk..kdk..', '.kkkk..kkkk.',
  ]);
  const BUG_TOP = [
    '......kkkkkk....',
    '....kkrrrrrrkk..',
    '...krroorrrrrrk.',
    '..krroorrrrrrrrk',
    '..krrrrrrrrrrrrk',
    'kkkrrrrrrrrrrrrk',
    'kykkkkkkkkkkkkkk',
    'kkkkNNNNNNNNNNk.',
  ];
  const bug = [spr(BUG_TOP.concat(['.k.k..k..k..k...', 'k..k..k..k..k...'])), spr(BUG_TOP.concat(['..k..k..k..k.k..', '..k..k..k..k..k.']))];
  const PEBBLE = spr(['..kkkk..', '.knnnnk.', 'knykynnk', 'knnnnnNk', 'knNkkNNk', '.kNNNNk.', '..kkkk..']);

  // ---------- Ziele ----------
  const N = (t) => { const s = SI[t[0]], f = +t.slice(1); return { k: 'n', s, f, m: OPEN[s] + f, lab: t }; };
  const C = (c) => ({ k: 'c', c, lab: c });
  const sName = (s) => (s === 0 ? 'tiefe E' : s === 5 ? 'hohe e' : SN[s]) + '-Saite';
  const tShort = (T) => (T.k === 'c' ? (D.labels[T.c] || T.c) : SN[T.s] + (T.f ? T.f : ''));
  const tLong = (T) => (T.k === 'c' ? 'Akkord ' + (D.labels[T.c] || T.c) + ', einmal über alle erlaubten Saiten' : sName(T.s) + ', ' + (T.f ? T.f + '. Bund' : 'leer') + ' · Ton ' + H.nameOf(T.m));

  // ---------- Lehrer-Daten: langsamster Wechsel ----------
  function slowChange(a, b) {
    const ss = ls.get(SESS, []), v = [];
    ss.filter((s) => s.mode === 'wait').forEach((s) => { let prev = null; (s.log || []).forEach((e) => { if (e.k !== 'c') return; if (prev && prev !== e.x && ((prev === a && e.x === b) || (prev === b && e.x === a))) v.push(e.dt); prev = e.x; }); });
    if (v.length < 2) return 0;
    v.sort((x, y) => x - y); return v[v.length >> 1];
  }

  // ---------- Welt ----------
  const ENC = [
    { type: 'talk', x: 30, lines: [
      ['', 'Das Klangtal war einmal voller Musik. Dann kam der Brummer und hat alle Töne verschluckt.'],
      ['', 'Jetzt ist alles grau und still. Nur du hast noch eine Gitarre.'],
      ['', 'Spiel die Töne zurück ins Tal! Zum Weiterlesen tippst du hier oder schlägst irgendeine Saite an.'] ] },
    { type: 'lampen', x: 80, tg: ['E0', 'A0', 'D0', 'G0', 'H0', 'e0'].map(N), lines: [
      ['', 'Sechs Laternen, sechs Saiten. Zünde sie der Reihe nach an, von der tiefen E-Saite bis zur hohen e-Saite.'],
      ['', 'Du musst nichts greifen. Einfach die Saite einzeln anschlagen und klingen lassen.'] ],
      after: [['', 'Die Laternen leuchten. Das Tal bekommt ein wenig Farbe zurück.']] },
    { type: 'bruecke', x: 300, tg: ['E0', 'A0', 'D0', 'A0', 'E0'].map(N), lines: [
      ['', 'Der Steg über den Bach ist weg. Jeder richtige Ton legt einen Stein.'] ] },
    { type: 'kaefer', x: 420, bugs: [['e0', 'e1', 'e3'].map(N)], lines: [
      ['', 'Ein Rostkäfer! Sein Schild bricht nur beim richtigen Ton.'],
      ['', 'Spiel den Ton auf dem Schild, bevor er dich erreicht. Auf der hohen e-Saite: leer, dann 1. Bund, dann 3. Bund.'] ],
      after: [['', 'Der Käfer rollt sich ein und kullert davon.']] },
    { type: 'bruecke', x: 600, tg: ['H0', 'H1', 'H3', 'H1', 'H0'].map(N), lines: [
      ['', 'Noch ein Bach. Diesmal auf der H-Saite: leer, 1. Bund mit dem Zeigefinger, 3. Bund mit dem Ringfinger.'] ] },
    { type: 'tuer', x: 740, tg: ['D2', 'D2', 'D3', 'G0', 'G0', 'D3', 'D2', 'D0'].map(N), lines: [
      ['', 'Ein Liedtor. Es öffnet sich nur für eine Melodie: den Anfang der „Ode an die Freude“.'],
      ['', 'Jede Rune leuchtet bei ihrem Ton. Tipp auf „Vorhören“, wenn du nicht weißt, wie es klingt.'] ],
      after: [['', 'Das Tor knarrt und gleitet nach oben.']] },
    { type: 'feuer', x: 890, tg: [C('Em'), C('Em'), C('Em'), C('Am'), C('Am'), C('Am')] },
    { type: 'kaefer', x: 1050, bugs: [[C('Em'), C('Am')], [C('Am'), C('Em')]], lines: [
      ['', 'Zwei Rostkäfer, diesmal mit Akkord-Schilden. Jeder hat zwei Schichten.'] ],
      after: [['', 'Beide Käfer sind weg. Hinter dem Hügel brummt es tief und laut …']] },
    { type: 'boss', x: 1230 },
    { type: 'ende', x: 1370 },
  ];
  const WORLD = 1520;
  const BX0 = 122;                                   // Startabstand der Käfer
  const gapOf = (e) => [e.x + 14, e.x + 14 + e.tg.length * 12];
  const GAPS = ENC.filter((e) => e.type === 'bruecke').map((e) => ({ e, g: gapOf(e) }));

  // ---------- Zustand ----------
  let save = ls.get(SAVE, { done: -1, diff: 1, finished: false, clean: 0 });
  let state = 'title', ei = 0, heroX = 10, walkT = 0, face = 1, hearts = 3, hurtT = 0, shake = 0, sat = 0.12, satGoal = 0.12;
  let dlg = null, dlgQ = [], dlgShown = 0, dlgDone = null, pend = null, stable = 0, lastAcc = null;
  let parts = [], flash = null, tStart = 0, encT0 = 0, encLog = [], encWrong = 0, lastHitT = 0, kiNote = '', t = 0, cleanRun = 0;
  const diff = () => save.diff || 1;

  function reset(e) {
    e.i = 0; e.done = false; e.t = 0;
    if (e.type === 'kaefer') { e.b = 0; e.layer = 0; e.bx = BX0; e.anim = 0; e.gone = []; }
    if (e.type === 'boss') { e.phase = 0; e.hp = 1; e.sc = 1; e.win = null; e.hits = 0; e.n = 0; e.atk = 0; }
    if (e.type === 'tuer') e.open = 0;
  }
  ENC.forEach(reset);
  function markDone(e) {
    e.done = true; e.i = e.tg ? e.tg.length : 0;
    if (e.type === 'tuer') e.open = 1;
    if (e.type === 'kaefer') e.gone = e.bugs.map(() => 1);
    if (e.type === 'boss') { e.phase = 3; e.sc = 0; }
  }
  const progressSat = () => 0.12 + 0.88 * Math.min(1, (save.done + 1) / (ENC.length - 1));

  // ---------- Ziel & Ablauf ----------
  function target() {
    if (state !== 'enc' || dlg) return null;
    const e = ENC[ei];
    if (e.type === 'kaefer') { const L = e.bugs[e.b]; return L ? L[e.layer] : null; }
    if (e.type === 'boss') return e.cur || null;
    return e.tg && e.i < e.tg.length ? e.tg[e.i] : null;
  }
  function say(lines, then) {
    dlgQ = lines.map(([who, text]) => ({ who, text })); dlgDone = then || null; nextLine();
  }
  function nextLine() {
    if (!dlgQ.length) { dlg = null; lastHitT = performance.now(); $('dlg').style.display = 'none'; const f = dlgDone; dlgDone = null; if (f) f(); hud(); return; }
    dlg = dlgQ.shift(); dlgShown = performance.now();
    $('who').textContent = dlg.who; $('who').style.display = dlg.who ? '' : 'none';
    $('say').textContent = dlg.text; $('dlg').style.display = 'block'; hud();
  }
  function advance() { if (dlg && performance.now() - dlgShown > 900) nextLine(); }

  function startEnc() {
    const e = ENC[ei]; state = 'enc'; encT0 = performance.now(); encLog = []; encWrong = 0; lastHitT = performance.now(); reset(e);
    const go = () => { if (e.type === 'boss') bossPhase(e, 0); hud(); };
    if (e.type === 'talk') return say(e.lines, () => finishEnc());
    if (e.type === 'feuer') return say(fireLines(), go);
    if (e.type === 'boss') return say([['Brummer', 'BRRRRUMMM! Wer stört hier meine Ruhe?'], ['Brummer', 'Die Töne gehören jetzt mir. Und ich gebe sie nicht mehr her!'],
      ['', 'Er schlägt im Takt auf den Boden. Spiel den Akkord, bevor die vier Schläge vorbei sind. Jeder Treffer tut ihm weh.']], go);
    if (e.type === 'ende') return say([['Kiesel', 'Brumm … Entschuldigung. Eigentlich mag ich Musik ja auch.'], ['', 'Das Klangtal klingt wieder! Der kleine Kiesel will mit dir weiterziehen.'],
      ['', 'Region 1 geschafft. Die nächste Region, den Akkordwald, gibt es bald.']], () => { save.finished = true; ls.set(SAVE, save); state = 'fertig'; summary(); });
    say(e.lines || [], go);
  }
  function fireLines() {
    const L = [['Rune', 'Ah, jemand mit Gitarre! Setz dich ans Feuer, ich bin Rune.'], ['Rune', 'Gegen den Brummer helfen keine Einzeltöne. Dafür brauchst du Akkorde.'],
      ['Rune', 'Das erste heißt Em. Mittelfinger auf die A-Saite, Ringfinger auf die D-Saite, beide im 2. Bund. Dann über alle Saiten schlagen. Spiel es dreimal.']];
    return L;
  }
  function finishEnc() {
    const e = ENC[ei]; e.done = true; if (e.type === 'boss') { e.sc = 0; e.cur = null; }
    if (e.type !== 'talk' && e.type !== 'ende') logSession(e);
    save.done = Math.max(save.done, ei); ls.set(SAVE, save); satGoal = progressSat();
    const go = () => { ei++; state = ei < ENC.length ? 'walk' : 'fertig'; hud(); };
    if (e.after) say(e.after, go); else go();
  }
  function logSession(e) {
    const hits = encLog.length; if (!hits) return;
    const ss = ls.get(SESS, []), d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    ss.push({ lesson: 'abenteuer_1_' + ei, title: 'Abenteuer: Klangtal', stage: 0, mode: 'wait', score: Math.round((100 * hits) / (hits + encWrong)), wrong: encWrong,
      items: hits, secs: Math.round((performance.now() - encT0) / 1000), log: encLog, ki: {}, ts: d.toISOString(), day });
    ls.set(SESS, ss.slice(-300));
  }

  // Treffer / Fehlversuch
  function onHit(T, onsetT) {
    const e = ENC[ei], now = performance.now();
    const t0 = e.type === 'boss' && e.win ? Math.max(e.win.t0, lastHitT) : lastHitT;   // beim Endgegner: ab Beginn des Takts
    encLog.push({ k: T.k, x: T.k === 'c' ? T.c : SN[T.s] + ':' + T.f, w: 0, dt: Math.round(now - t0) }); lastHitT = now;
    lastAcc = T.k === 'n' ? T.m : null; stable = 0; pend = null;
    msg('', '');
    if (T.k === 'c' && window.GTKI && GTKI.ready() && onsetT != null) {
      const myEi = ei;
      GTKI.checkChord(onsetT, CH[T.c], T.c).then((r) => {
        if (!r || myEi !== ei) return;
        if (r.ok) { save.clean = (save.clean || 0) + 1; ls.set(SAVE, save); cleanRun++; kiNote = '✨ sauber gegriffen'; sparkle(heroSX() + 6, GY - 22, '#8fd3ff', 10); }
        else if (r.hints.length) kiNote = '💡 ' + r.hints.join(' · ');
        msg(kiNote, r.ok ? 'ok' : ''); setTimeout(() => { if ($('tmsg').textContent === kiNote) msg('', ''); }, 3500);
      }).catch(() => {});
    }
    H.sfx('tick');
    if (e.type === 'lampen') { sparkle(lampX(e, e.i) - camX(), GY - 30, '#f6d55c', 14); e.i++; if (e.i >= e.tg.length) finishEnc(); }
    else if (e.type === 'bruecke') { const [g0] = gapOf(e); sparkle(g0 + e.i * 12 + 6 - camX(), GY, '#9aa0b4', 10); e.i++; if (e.i >= e.tg.length) finishEnc(); }
    else if (e.type === 'tuer') { sparkle(e.x + 44 - camX(), GY - 40 + e.i * 4, '#8fd3ff', 8); e.i++; if (e.i >= e.tg.length) finishEnc(); }
    else if (e.type === 'feuer') {
      sparkle(heroSX() + 6, GY - 18, '#f6d55c', 12); e.i++;
      if (e.i === 3) say([['Rune', 'Schön! Jetzt Am. Mittel- und Ringfinger rutschen je eine Saite weiter Richtung Boden, auf D- und G-Saite im 2. Bund. Dazu der Zeigefinger auf die H-Saite, 1. Bund.'],
        ['Rune', 'Die tiefe E-Saite bleibt still, schlag erst ab der A-Saite an. Dreimal, bitte.']]);
      else if (e.i >= e.tg.length) {
        const sl = slowChange('Em', 'Am'), L = [];
        if (sl > 2500) L.push(['Rune', `Mein Büchlein sagt, dein Wechsel zwischen Em und Am dauert noch ${(sl / 1000).toFixed(1).replace('.', ',')} Sekunden. Der Brummer geht deshalb erst etwas langsamer auf dich los.`]);
        L.push(['Rune', 'Gut so. Der Brummer greift im Takt an. Wechsle zwischen Em und Am, bevor seine Schläge dich treffen. Viel Glück!']);
        say(L, () => finishEnc());
      }
    }
    else if (e.type === 'kaefer') {
      shake = 4; H.sfx('hit'); sparkle(heroSX() + 20 + e.bx, GY - 10, '#9aa0b4', 12);
      e.layer++; e.bx = Math.min(BX0, e.bx + 30);
      if (e.layer >= e.bugs[e.b].length) { e.gone[e.b] = 1; e.b++; e.layer = 0; e.bx = BX0; if (e.b >= e.bugs.length) finishEnc(); }
    }
    else if (e.type === 'boss') bossHit(e);
    hud();
  }
  function onWrong(text) { encWrong++; msg(text, 'bad'); flash = { t: performance.now() }; }
  function hurt() {
    hearts--; hurtT = 0.6; shake = 6; H.sfx('hit'); hud();
    if (hearts <= 0) {
      const e = ENC[ei];
      say([['', 'Uff. Du sinkst kurz ins Gras, holst Luft und stehst wieder auf. Noch einmal!']], () => { hearts = 3; msg('', ''); reset(e); if (e.type === 'boss') bossPhase(e, e.lastPhase || 0); hud(); });
    }
  }

  // ---------- Endgegner ----------
  function bossPlan(e, ph) {
    const slow = slowChange('Em', 'Am') > 2500 ? 0.85 : 1;
    if (ph === 0) return { bpm: 60 * diff() * slow, beats: 4, seq: ['Em', 'Am', 'Em', 'Am', 'Em', 'Am', 'Em', 'Am'], need: 6 };
    if (ph === 1) return { bpm: 76 * diff() * slow, beats: 4, seq: ['Am', 'Em', 'Am', 'Em', 'Am', 'Em', 'Am', 'Em'], need: 6 };
    return { seq: ['E0', 'A0', 'D0', 'G0', 'H0', 'e0'] };
  }
  function bossPhase(e, ph) {
    msg('', ''); e.phase = ph; e.lastPhase = ph; e.plan = bossPlan(e, ph); e.n = 0; e.hits = 0; e.hp = ph === 0 ? 1 : ph === 1 ? 0.6 : 0.25;
    if (ph < 2) { e.win = { t0: performance.now() + 1500, hit: false }; e.cur = C(e.plan.seq[0]); }
    else { e.win = null; e.cur = N(e.plan.seq[0]); }
  }
  function bossHit(e) {
    if (e.phase < 2) { e.win.hit = true; e.hits++; e.hp = Math.max(0, e.hp - (e.phase === 0 ? 0.4 : 0.35) / e.plan.need); e.hurtT = 0.4; shake = 5; H.sfx('hit'); e.cur = null; }
    else {
      e.n++; e.hp = 0.25 * (1 - e.n / 6); e.sc = 1 - (0.85 * e.n) / 6; sparkle(bossSX(e), GY - 30, '#f6d55c', 16);
      satGoal = Math.min(1, satGoal + 0.03);
      if (e.n >= 6) { e.cur = null; finishEnc(); } else e.cur = N(e.plan.seq[e.n]);
    }
  }
  function bossUpdate(e) {
    if (e.phase >= 2 || !e.win || dlg) return;
    const bd = 60000 / e.plan.bpm, now = performance.now(), el = now - e.win.t0;
    if (el < 0) { if (e.cur) { e.cur = null; hud(); } return; }
    if (!e.win.hit && !e.cur) { e.cur = C(e.plan.seq[e.n]); hud(); }
    if (el >= bd * e.plan.beats) {
      if (!e.win.hit) { e.atk = 0.5; hurt(); if (hearts <= 0) return; }
      e.n++;
      if (e.n >= e.plan.seq.length) {
        if (e.hits >= e.plan.need) {
          e.win = null; e.cur = null;
          if (e.phase === 0) say([['Brummer', 'BRUMM?! Na warte. Jetzt werde ich schneller!']], () => bossPhase(e, 1));
          else say([['Brummer', 'Brrr … mir wird ganz schwindelig …'], ['', 'Er wankt! Spiel alle sechs Saiten leer, von tief nach hoch. Dann bekommt das Tal seine Töne zurück.']], () => bossPhase(e, 2));
        } else {
          const ph = e.phase; e.win = null; e.cur = null;
          say([['Brummer', `Hah! Nur ${e.hits} von ${e.plan.seq.length} getroffen.`], ['', `Du brauchst ${e.plan.need} Treffer. Greif den nächsten Akkord schon, während der alte noch klingt. Noch einmal!`]], () => bossPhase(e, ph));
        }
        return;
      }
      e.win = { t0: e.win.t0 + bd * e.plan.beats, hit: false }; e.cur = C(e.plan.seq[e.n]); lastAcc = null; msg('', ''); hud();
    }
  }

  // ---------- Hören ----------
  function listen() {
    const a = H.analyze(); if (!a) return;
    const lv = Math.min(1, a.rms * 12); $('lvl').firstChild.style.width = Math.round(lv * 100) + '%';
    const now = H.now();
    if (dlg) { if (a.onset != null) advance(); pend = null; return; }
    const T = target();
    if (a.onset != null) pend = { t: a.onset, frames: 0, start: now, ch: new Float32Array(12) };
    if (!T) { pend = null; return; }
    if (T.k === 'n') {
      if (pend) {
        pend.frames++;
        if (a.pitch && Math.abs(a.pitch.m - T.m) < 0.5) return onHit(T, pend.t);
        if (a.pitch && pend.frames >= 6) {
          const oct = H.nameOf(a.pitch.m) === H.nameOf(T.m);
          onWrong(oct ? `Richtiger Ton, aber eine Oktave zu ${a.pitch.m > T.m ? 'hoch' : 'tief'}. Gesucht: ${tLong(T)}.` : `Das war ${H.nameOf(a.pitch.m)}, gesucht ist ${H.nameOf(T.m)} (${tLong(T)}).`);
          pend = null;
        }
        else if (pend.frames > 20) pend = null;
      } else if (a.pitch && Math.abs(a.pitch.m - T.m) < 0.5 && lastAcc !== T.m) { if (++stable >= 3) onHit(T, null); }
      else stable = 0;
    } else if (pend) {
      H.chroma(pend.ch);
      if (now - pend.start >= 0.3) {
        const j = H.judge(pend.ch, T.c), on = pend.t; pend = null;
        if (j.ok) onHit(T, on); else onWrong(`Klang nach ${D.labels[j.best] || j.best}, gesucht ist ${D.labels[T.c] || T.c}. Alle Finger fest und steil?`);
      }
    }
  }

  // ---------- Zeichnen ----------
  const px = $('px'), g = px.getContext('2d'), tx = $('tx'), gt = tx.getContext('2d');
  let K = 1;
  function fit() {
    const r = tx.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    tx.width = Math.round(r.width * dpr); tx.height = Math.round(r.height * dpr);
    K = r.width / W; gt.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  addEventListener('resize', fit);
  const camX = () => Math.max(0, Math.min(WORLD - W, heroX - 70));
  const heroSX = () => Math.round(heroX - camX());
  const lampX = (e, i) => e.x + 34 + i * 22;
  const bossSX = (e) => e.x + 120 - camX();
  const hash = (n) => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
  function sparkle(x, y, col, n) { for (let i = 0; i < n; i++) parts.push({ x, y, vx: (Math.random() - 0.5) * 60, vy: -Math.random() * 60 - 10, life: 0.7 + Math.random() * 0.4, col }); }

  function bg(cx) {
    // Himmel in Bändern
    const sky = ['#5f87c9', '#6e97d4', '#7fa6dc', '#93b6e3', '#a9c5e8'];
    sky.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * 14, W, 14); });
    g.fillStyle = '#bdd3ee'; g.fillRect(0, 70, W, 40);
    // Wolken
    g.fillStyle = '#e8f0fa';
    for (let i = 0; i < 6; i++) { const x = ((i * 97 - cx * 0.1 + t * 3) % 340 + 340) % 340 - 50, y = 12 + hash(i + 7) * 30; g.fillRect(x, y, 26, 4); g.fillRect(x + 5, y - 3, 14, 3); }
    // Berge
    for (let layer = 0; layer < 2; layer++) {
      const f = layer ? 0.45 : 0.2, base = layer ? 96 : 84, col = layer ? '#4f8a5b' : '#7186ad';
      g.fillStyle = col;
      for (let x = 0; x < W; x++) {
        const wx = x + cx * f, h = layer ? 10 + 7 * Math.sin(wx / 23) + 5 * Math.sin(wx / 9.7) : 22 + 14 * Math.sin(wx / 41) + 6 * Math.sin(wx / 15.3);
        g.fillRect(x, Math.round(base - h), 1, GY - base + h + 1);
      }
    }
    // Bäume (Mittelgrund)
    for (let i = Math.floor(cx * 0.75 / 38) - 1; i < (cx * 0.75 + W) / 38 + 1; i++) {
      if (hash(i * 3 + 1) < 0.35) continue;
      const x = Math.round(i * 38 + hash(i) * 20 - cx * 0.75), hgt = 14 + Math.round(hash(i + 99) * 10);
      g.fillStyle = '#5a3c25'; g.fillRect(x + 6, GY - hgt + 4, 3, hgt - 4);
      g.fillStyle = '#2f7a46'; circ(x + 7, GY - hgt, 8);
      g.fillStyle = '#3f9655'; circ(x + 5, GY - hgt - 2, 5);
    }
  }
  function circ(cx, cy, r) { for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r - y * y)); g.fillRect(cx - w, cy + y, 2 * w + 1, 1); } }
  function ground(cx) {
    for (let x = 0; x < W; x++) {
      const wx = Math.floor(x + cx), gap = GAPS.find(({ g: [a, b] }) => wx >= a && wx < b);
      if (gap) {
        g.fillStyle = '#2b5fa8'; g.fillRect(x, GY + 6, 1, HH - GY - 6);
        if (((wx + Math.floor(t * 8)) % 9) < 2) { g.fillStyle = '#8fd3ff'; g.fillRect(x, GY + 9 + ((wx >> 2) % 3) * 6, 1, 1); }
        continue;
      }
      g.fillStyle = '#4fae55'; g.fillRect(x, GY, 1, 3);
      g.fillStyle = '#3a8b44'; g.fillRect(x, GY + 3, 1, 2);
      g.fillStyle = '#7a5233'; g.fillRect(x, GY + 5, 1, HH - GY - 5);
      const h = hash(wx);
      if (h < 0.08) { g.fillStyle = '#5c3c24'; g.fillRect(x, GY + 10 + Math.floor(h * 200) % 18, 2, 1); }
      if (h > 0.93) { g.fillStyle = '#6fc66f'; g.fillRect(x, GY - 2, 1, 2); }
      if (h > 0.985) { g.fillStyle = ['#f6d55c', '#e5484d', '#f4f1e8'][wx % 3]; g.fillRect(x, GY - 3, 1, 1); }
    }
  }
  function drawEnc(e, cx) {
    const sx = (x) => Math.round(x - cx);
    if (e.type === 'lampen') e.tg.forEach((T, i) => {
      const x = sx(lampX(e, i)); if (x < -10 || x > W + 10) return;
      const lit = i < e.i;
      g.fillStyle = '#3b3245'; g.fillRect(x, GY - 26, 2, 26); g.fillRect(x - 2, GY - 1, 6, 1);
      g.fillStyle = '#1b1b2a'; g.fillRect(x - 3, GY - 34, 8, 9);
      g.fillStyle = lit ? '#f6d55c' : '#5a5f78'; g.fillRect(x - 2, GY - 33, 6, 7);
      if (lit) { g.globalAlpha = 0.25 + 0.08 * Math.sin(t * 6 + i); g.fillStyle = '#f6d55c'; circ(x + 1, GY - 30, 9); g.globalAlpha = 1; }
    });
    if (e.type === 'bruecke') {
      const [g0, g1] = gapOf(e);
      g.fillStyle = '#5a3c25'; g.fillRect(sx(g0) - 2, GY, 2, 8); g.fillRect(sx(g1), GY, 2, 8);
      for (let i = 0; i < e.tg.length; i++) {
        const x = sx(g0 + i * 12);
        if (i < e.i) { g.fillStyle = '#1b1b2a'; g.fillRect(x, GY, 12, 7); g.fillStyle = '#9aa0b4'; g.fillRect(x + 1, GY, 10, 5); g.fillStyle = '#c2c7d6'; g.fillRect(x + 2, GY, 6, 1); }
        else if (i === e.i && !e.done && state === 'enc' && ENC[ei] === e) { g.fillStyle = 'rgba(246,213,92,' + (0.35 + 0.25 * Math.sin(t * 6)) + ')'; g.fillRect(x + 1, GY, 10, 2); }
      }
    }
    if (e.type === 'tuer') {
      const x = sx(e.x + 40), lift = Math.round((e.open || 0) * 44);
      g.fillStyle = '#5a5f78'; g.fillRect(x - 6, GY - 56, 30, 6); g.fillRect(x - 6, GY - 56, 6, 56); g.fillRect(x + 18, GY - 56, 6, 56);
      g.fillStyle = '#1b1b2a'; g.fillRect(x - 6, GY - 57, 30, 1);
      g.fillStyle = '#7a5233'; g.fillRect(x, GY - 50 - lift, 18, 50);
      g.fillStyle = '#5c3c24'; for (let k = 0; k < 3; k++) g.fillRect(x + 5 * k + 3, GY - 50 - lift, 1, 50);
      e.tg.forEach((T, i) => { g.fillStyle = i < e.i ? '#8fd3ff' : '#3b3245'; g.fillRect(x + 7, GY - 46 + i * 5 - lift, 4, 3); });
    }
    if (e.type === 'feuer') {
      const x = sx(e.x + 34);
      g.fillStyle = '#5c3c24'; g.fillRect(x - 6, GY - 2, 14, 2); g.fillRect(x - 4, GY - 3, 10, 1);
      for (let k = 0; k < 5; k++) { const h = 4 + Math.round(4 * Math.abs(Math.sin(t * 9 + k * 1.7))); g.fillStyle = k % 2 ? '#e0823d' : '#f6d55c'; g.fillRect(x - 3 + k * 2, GY - 3 - h, 2, h); }
      g.globalAlpha = 0.15; g.fillStyle = '#f6d55c'; circ(x + 1, GY - 6, 14); g.globalAlpha = 1;
      g.drawImage(BARD, sx(e.x + 50), GY - 16);
    }
    if (e.type === 'kaefer') e.bugs.forEach((L, b) => {
      if (e.gone && e.gone[b]) return;
      if (!(ENC[ei] === e && state === 'enc' && b === e.b)) return;
      const x = Math.round(heroSX() + 14 + e.bx), fr = Math.floor(t * 6) % 2;
      g.drawImage(bug[fr], x + 6, GY - 10);
      if (e.layer < L.length) {
        g.fillStyle = '#1b1b2a'; g.fillRect(x, GY - 17, 9, 16);
        g.fillStyle = ['#9aa0b4', '#c2c7d6', '#8fd3ff'][e.layer % 3]; g.fillRect(x + 1, GY - 16, 7, 14);
        g.fillStyle = '#f4f1e8'; g.fillRect(x + 2, GY - 15, 2, 4);
      }
    });
    if (e.type === 'boss' && (e.sc || 0) > 0.01 && e.phase !== undefined) drawBoss(e, cx);
  }
  function drawBoss(e, cx) {
    const bx = Math.round(e.x + 120 - cx), s = e.sc ?? 1, rw = Math.round(26 * s), rh = Math.round(22 * s);
    const cy = GY - rh, wob = e.phase === 2 ? Math.round(Math.sin(t * 10)) : 0, hit = (e.hurtT || 0) > 0;
    if (e.atk > 0) { g.fillStyle = 'rgba(246,213,92,.7)'; const r = Math.round((0.5 - e.atk) * 160); g.fillRect(bx - r, GY - 2, 4, 2); }
    for (let y = -rh; y <= rh; y++) for (let x = -rw; x <= rw; x++) {
      if ((x * x) / (rw * rw) + (y * y) / (rh * rh) > 1 || y > rh - 2) continue;
      const h = hash((x + 50) * 131 + (y + 50) * 7);
      g.fillStyle = hit ? '#f4f1e8' : (x * x) / (rw * rw) + (y * y) / (rh * rh) > 0.86 ? '#1b1b2a' : h < 0.12 ? '#3f4458' : y < -rh * 0.4 ? '#8a90a6' : '#6b7189';
      g.fillRect(bx + x + wob, cy + y, 1, 1);
    }
    if (s > 0.3) {
      const ey = cy - Math.round(rh * 0.25), ex = Math.round(rw * 0.4);
      g.fillStyle = '#f6d55c'; g.fillRect(bx - ex - 3 + wob, ey, 5, 3); g.fillRect(bx + ex - 2 + wob, ey, 5, 3);
      g.fillStyle = '#1b1b2a'; g.fillRect(bx - ex - 2 + wob, ey + 1, 2, 2); g.fillRect(bx + ex - 1 + wob, ey + 1, 2, 2);
      g.fillStyle = '#1b1b2a'; g.fillRect(bx - Math.round(rw * 0.45) + wob, cy + Math.round(rh * 0.25), Math.round(rw * 0.9), 4);
      g.fillStyle = '#f4f1e8'; for (let k = 0; k < 4; k++) g.fillRect(bx - Math.round(rw * 0.35) + k * Math.round(rw * 0.22) + wob, cy + Math.round(rh * 0.25), 2, 2);
    }
  }
  function render() {
    const cx = camX(), sh = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0;
    g.save(); g.translate(sh, 0);
    bg(cx); ground(cx);
    ENC.forEach((e) => { if (e.x - cx < W + 80 && e.x - cx > -260) drawEnc(e, cx); });
    // Held
    const hx = heroSX(), moving = state === 'walk', fr = moving ? Math.floor(walkT * 8) % 2 : 0, bob = !moving && Math.floor(t * 2) % 2 ? 1 : 0;
    if (!(hurtT > 0 && Math.floor(t * 20) % 2)) g.drawImage(hero[fr], hx, GY - 16 + bob - (moving && fr ? 1 : 0));
    if (save.finished || (ENC[ENC.length - 2].done)) g.drawImage(PEBBLE, hx - 10, GY - 7 + (moving ? Math.floor(walkT * 8) % 2 : 0));
    if (flash && performance.now() - flash.t < 900) { g.fillStyle = '#1b1b2a'; g.fillRect(hx + 3, GY - 27, 6, 8); g.fillStyle = '#f4f1e8'; g.fillRect(hx + 4, GY - 26, 4, 6); g.fillStyle = '#e5484d'; g.fillRect(hx + 5, GY - 25, 2, 2); g.fillRect(hx + 6, GY - 23, 1, 1); g.fillRect(hx + 5, GY - 21, 2, 1); }
    parts.forEach((p) => { g.globalAlpha = Math.max(0, Math.min(1, p.life * 1.5)); g.fillStyle = p.col; g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); });
    g.globalAlpha = 1; g.restore();
    px.style.filter = `saturate(${sat.toFixed(2)})`;
    labels(cx);
  }
  // Texte in voller Auflösung über dem Pixelbild
  function lbl(text, x, y, size, col, bgc) {
    gt.font = `700 ${size}px "Courier New",ui-monospace,monospace`; gt.textAlign = 'center'; gt.textBaseline = 'bottom';
    const X = x * K, Y = y * K;
    if (bgc) { const w = gt.measureText(text).width + 10; gt.fillStyle = bgc; gt.fillRect(X - w / 2, Y - size - 4, w, size + 6); }
    gt.lineWidth = 3; gt.strokeStyle = '#1b1b2a'; gt.strokeText(text, X, Y); gt.fillStyle = col; gt.fillText(text, X, Y);
  }
  function labels(cx) {
    const r = tx.getBoundingClientRect(); gt.clearRect(0, 0, r.width, r.height);
    const e = ENC[ei], fs = Math.max(11, Math.round(5.2 * K)), T = target();
    if (!e || state !== 'enc') return;
    if (e.type === 'lampen') e.tg.forEach((T2, i) => lbl(SN[T2.s], lampX(e, i) - cx + 1, GY - 36, fs, i < e.i ? '#f6d55c' : i === e.i ? '#ffffff' : '#a8a3c2', i === e.i && !dlg ? 'rgba(27,27,42,.6)' : null));
    if (e.type === 'bruecke' && T) lbl(tShort(T), gapOf(e)[0] + e.i * 12 + 6 - cx, GY - 4, fs + 2, '#f6d55c', 'rgba(27,27,42,.6)');
    if (e.type === 'tuer' && T) lbl(tShort(T), e.x + 49 - cx, GY - 60, fs + 2, '#8fd3ff', 'rgba(27,27,42,.6)');
    if (e.type === 'feuer' && T) lbl(tShort(T), heroSX() + 6, GY - 22, fs + 4, '#f6d55c', 'rgba(27,27,42,.6)');
    if (e.type === 'kaefer' && T) lbl(tShort(T), heroSX() + 18 + e.bx, GY - 20, fs + 4, '#ffffff', 'rgba(27,27,42,.7)');
    if (e.type === 'boss' && !e.done && e.phase !== undefined) {
      const bx = e.x + 120 - cx;
      // Lebensbalken
      const w = 60 * K, X = (bx - 30) * K, Y = (GY - 56) * K;
      gt.fillStyle = '#1b1b2a'; gt.fillRect(X - 2, Y - 2, w + 4, 8 + 4); gt.fillStyle = '#e5484d'; gt.fillRect(X, Y, w * e.hp, 8);
      if (T) lbl(tShort(T), bx, GY - 60, fs + 6, '#f6d55c', 'rgba(27,27,42,.7)');
      if (e.win && e.phase < 2) {          // Takt-Anzeige: vier Schläge
        const bd = 60000 / e.plan.bpm, el = performance.now() - e.win.t0, beat = el < 0 ? -1 : Math.floor(el / bd);
        for (let k = 0; k < e.plan.beats; k++) {
          const x0 = (heroSX() - 4 + k * 7) * K, y0 = (GY - 32) * K, sz = 5 * K;
          gt.fillStyle = '#1b1b2a'; gt.fillRect(x0 - 1, y0 - 1, sz + 2, sz + 2);
          gt.fillStyle = e.win.hit ? '#4fae55' : k < beat ? '#5a5f78' : k === beat ? (k === e.plan.beats - 1 ? '#e5484d' : '#f6d55c') : '#f4f1e8';
          gt.fillRect(x0, y0, sz, sz);
        }
      }
    }
  }

  // ---------- Takt ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    if (state === 'walk') {
      const e = ENC[ei], stopX = e.x;
      if (heroX < stopX) { heroX = Math.min(stopX, heroX + (DEBUG && /fast/.test(location.search) ? 200 : 38) * dt); walkT += dt; } else startEnc();
    }
    if (state === 'enc') {
      const e = ENC[ei];
      if (e.type === 'kaefer' && !dlg && e.b < e.bugs.length) {
        const speed = (BX0 * diff()) / 12;               // 12 s vom Rand bis zum Helden (Tempo normal)
        e.bx -= speed * dt;
        if (e.bx <= 0) { e.bx = BX0; hurt(); }
      }
      if (e.type === 'boss') { bossUpdate(e); if (e.atk > 0) e.atk -= dt; if (e.hurtT > 0) e.hurtT -= dt; }
    }
    ENC.forEach((e) => { if (e.type === 'tuer' && e.done) e.open = Math.min(1, (e.open || 0) + dt * 0.8); });
    if (hurtT > 0) hurtT -= dt; if (shake > 0) shake = Math.max(0, shake - dt * 20);
    sat += (satGoal - sat) * Math.min(1, dt * 1.5);
    parts.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt; p.life -= dt; }); parts = parts.filter((p) => p.life > 0);
    if (H.ready() && state !== 'title') listen();
    render();
    requestAnimationFrame(frame);
  }

  // ---------- Anzeige unten ----------
  function msg(text, cls) { $('tmsg').textContent = text; $('tmsg').className = cls || ''; }
  function hud() {
    $('hearts').innerHTML = [0, 1, 2].map((i) => `<span class="${i < hearts ? '' : 'off'}">♥</span>`).join('');
    if (state === 'fertig') return;
    const T = target(), e = ENC[ei];
    if (!T && !dlg && state === 'enc' && e.type === 'boss' && e.win && e.phase < 2 && e.n + 1 < e.plan.seq.length) {
      const nx = C(e.plan.seq[e.n + 1]);
      $('tname').textContent = tShort(nx); $('tsub').textContent = 'Treffer! Als Nächstes kommt ' + tShort(nx) + '. Schon mal greifen.'; $('tdia').innerHTML = diagram(nx); $('bhear').disabled = false; return;
    }
    $('tname').textContent = T ? tShort(T) : dlg ? '…' : '♪';
    $('tsub').textContent = T ? tLong(T) : dlg ? 'Tippe oder schlag eine Saite an.' : state === 'walk' ? 'Unterwegs …' : '';
    $('tdia').innerHTML = T ? diagram(T) : '';
    $('bhear').disabled = !T;
  }
  function diagram(T) {
    const X0 = 40, FW = 46, Y0 = 12, G = 14, w = X0 + 4 * FW + 8, h = Y0 + 5 * G + 14, y = (s) => Y0 + (5 - s) * G;
    let o = `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" font-family="Courier New,monospace" font-weight="700">`;
    o += `<rect x="${X0}" y="${Y0}" width="${4 * FW}" height="${5 * G}" fill="#2c2840"/>`;
    for (let f = 0; f <= 4; f++) o += `<line x1="${X0 + f * FW}" y1="${Y0}" x2="${X0 + f * FW}" y2="${Y0 + 5 * G}" stroke="${f ? '#8b86a8' : '#f4f1e8'}" stroke-width="${f ? 2 : 5}"/>`;
    for (let s = 0; s < 6; s++) o += `<line x1="${X0}" y1="${y(s)}" x2="${X0 + 4 * FW}" y2="${y(s)}" stroke="#d8cfb4" stroke-width="${1 + (5 - s) * 0.35}"/><text x="4" y="${y(s) + 5}" fill="#a8a3c2" font-size="13">${SN[s]}</text>`;
    for (let f = 1; f <= 4; f++) o += `<text x="${X0 + (f - 0.5) * FW}" y="${h - 1}" fill="#a8a3c2" font-size="11" text-anchor="middle">${f}</text>`;
    const dot = (s, f, fg) => (o += `<circle cx="${X0 + (f - 0.5) * FW}" cy="${y(s)}" r="7" fill="#f6d55c"/><text x="${X0 + (f - 0.5) * FW}" y="${y(s) + 4}" fill="#1b1b2a" font-size="11" text-anchor="middle">${fg || ''}</text>`);
    const open = (s) => (o += `<circle cx="${X0 - 12}" cy="${y(s)}" r="5" fill="none" stroke="#8be08f" stroke-width="2"/>`);
    const mute = (s) => (o += `<text x="${X0 - 12}" y="${y(s) + 5}" fill="#ff8a8d" font-size="14" text-anchor="middle">×</text>`);
    if (T.k === 'n') { if (T.f) dot(T.s, T.f, Math.min(4, T.f)); else open(T.s); }
    else CH[T.c].forEach((f, s) => (f < 0 ? mute(s) : f === 0 ? open(s) : dot(s, f, CF[T.c][s])));
    return o + '</svg>';
  }
  function summary() {
    const s = $('sum'); s.style.display = 'block';
    s.innerHTML = `<b style="color:var(--gold)">Region 1 geschafft!</b><br>Spielzeit: ${Math.max(1, Math.round((performance.now() - tStart) / 60000))} min${cleanRun ? ` · sauber gegriffene Akkorde (laut KI): ${cleanRun}` : ''}.<br>Deine Übungszeit zählt auch im Trainer beim Lehrer mit.<br><button class="btn s" id="again" style="margin-top:8px">Region neu spielen</button>`;
    $('again').onclick = () => { save = { done: -1, diff: diff(), finished: false, clean: save.clean }; ls.set(SAVE, save); location.reload(); };
    document.querySelector('.ctl').style.display = 'none';
    $('tname').textContent = '★'; $('tsub').textContent = 'Das Klangtal klingt wieder.'; $('tdia').innerHTML = '';
  }

  // ---------- Start ----------
  function placeFromSave() {
    ei = Math.min(ENC.length - 1, save.done + 1);
    for (let i = 0; i < ei; i++) markDone(ENC[i]);
    heroX = ei ? ENC[ei - 1].x + (ENC[ei - 1].type === 'bruecke' ? gapOf(ENC[ei - 1])[1] - ENC[ei - 1].x + 4 : 50) : 10;
    if (heroX > ENC[ei].x) heroX = ENC[ei].x;
    sat = satGoal = progressSat();
  }
  async function begin() {
    $('terr').textContent = '';
    save.diff = +$('bdiff').value; ls.set(SAVE, save);
    const ok = DEBUG && /nomic/.test(location.search) ? (H.audio(), true) : await H.mic();
    if (!ok) { $('terr').textContent = 'Kein Mikro-Zugriff. Bitte im Browser das Mikrofon erlauben.'; return; }
    try { if (navigator.wakeLock) await navigator.wakeLock.request('screen'); } catch (e) {}
    $('title').style.display = 'none'; tStart = performance.now(); state = 'walk'; hud();
  }
  $('bgo').onclick = begin;
  $('bnew').onclick = () => { save = { done: -1, diff: +$('bdiff').value, finished: false, clean: save.clean || 0 }; ls.set(SAVE, save); ENC.forEach(reset); placeFromSave(); begin(); };
  $('dlg').onclick = () => advance();
  $('bhear').onclick = () => { const T = target(); if (T) H.play(T.k === 'c' ? T.c : T.m); };
  $('bdiff').value = String(save.diff || 1);
  if (save.done >= 0 && !save.finished) { $('bgo').textContent = '▶ Weiterspielen'; $('bnew').hidden = false; }
  if (save.finished) { save.done = -1; }
  placeFromSave(); fit(); hud(); requestAnimationFrame(frame);

  if (DEBUG) window.ADV = {
    hit: () => { const T = target(); if (T) onHit(T, null); else advance(); },
    wrong: () => onWrong('Test'), state: () => ({ state, ei, type: ENC[ei] && ENC[ei].type, T: target() && tShort(target()), dlg: dlg && dlg.text, hearts, heroX: Math.round(heroX) }),
    skipDlg: () => { if (dlg) { dlgShown = 0; nextLine(); } },
  };
})();
