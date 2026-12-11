/* Gitarren-Trainer · Hören für das Abenteuer (Dezember 2026)
 *
 * Dieselbe Erkennung wie im Trainer (YIN für Einzeltöne, Chroma-Muster für Akkorde), als
 * eigenständiges Modul. Liest die Mikro-Empfindlichkeit aus den Trainer-Einstellungen.
 * Alles läuft auf dem Gerät.
 */
(function () {
  'use strict';
  const KEY = 'gitarrentrainer.v1';
  const NN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'H'];
  const SN = ['E', 'A', 'D', 'G', 'H', 'e'], SI = { E: 0, A: 1, D: 2, G: 3, H: 4, e: 5 }, OPEN = [40, 45, 50, 55, 59, 64];
  const D = window.GT_DATA, CH = D.chords;
  let S = { sens: 50, ki: true };
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.settings) S = { ...S, ...s.settings }; } catch (e) {}

  const TPL = [], QUAL = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus2: [0, 2, 7], sus4: [0, 5, 7], add9: [0, 2, 4, 7] };
  for (let r = 0; r < 12; r++) for (const [q, iv] of Object.entries(QUAL)) TPL.push({ n: NN[r] + q, p: iv.map((x) => (r + x) % 12) });
  const cosT = (ch, p) => { let dot = 0, nn = 0; for (let i = 0; i < 12; i++) nn += ch[i] * ch[i]; p.forEach((i) => (dot += ch[i])); return nn ? dot / Math.sqrt(nn * p.length) : 0; };
  const pcsOf = (c) => [...new Set(CH[c].map((f, i) => (f < 0 ? null : (OPEN[i] + f) % 12)).filter((x) => x !== null))];
  function judge(ch, c) {
    const exp = pcsOf(c), ce = cosT(ch, exp), tri = (t) => /^[A-H]#?m?$/.test(t.n);
    const pool = exp.length > 3 ? TPL : TPL.filter((t) => tri(t) || (t.p.length === 3 && !/^[A-H]#?m?$/.test(c)));
    let best = null, bc = -1;
    pool.forEach((t) => { const v = cosT(ch, t.p); if (v > bc) { bc = v; best = t.n; } });
    return { ok: ce >= 0.55 && ce >= bc - 0.02, best };
  }

  let ac = null, master = null, an = null, tbuf = null, fbuf = null, rmsHist = [], lastOn = 0, deaf = 0, held = false;
  const thrS = () => 0.2 * Math.pow(0.02, S.sens / 100);
  function audio() {
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); master = ac.createGain(); master.gain.value = 0.8; master.connect(ac.destination); }
    if (ac.state !== 'running') ac.resume();
    return ac;
  }
  async function mic() {
    if (an) return true;
    audio();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const src = ac.createMediaStreamSource(st);
      an = ac.createAnalyser(); an.fftSize = 8192; an.smoothingTimeConstant = 0; src.connect(an);
      tbuf = new Float32Array(an.fftSize); fbuf = new Float32Array(an.frequencyBinCount);
      if (window.GTKI && S.ki !== false) GTKI.attach(ac, src);
      return true;
    } catch (e) { return false; }
  }
  function yin(b, o, sr) {
    const W = 1024, minT = Math.floor(sr / 1000), maxT = Math.min(Math.floor(sr / 70), b.length - o - W - 2), d = new Float32Array(maxT + 2), cm = new Float32Array(maxT + 2);
    for (let t = 1; t <= maxT + 1; t++) { let s = 0; for (let i = 0; i < W; i++) { const v = b[o + i] - b[o + i + t]; s += v * v; } d[t] = s; }
    let acc = 0; cm[0] = 1;
    for (let t = 1; t <= maxT + 1; t++) { acc += d[t]; cm[t] = acc ? (d[t] * t) / acc : 1; }
    for (let t = minT; t <= maxT; t++) if (cm[t] < 0.15) {
      while (t < maxT && cm[t + 1] < cm[t]) t++;
      const a = cm[t - 1], c = cm[t + 1], den = a + c - 2 * cm[t], sh = den ? (a - c) / (2 * den) : 0;
      return { f: sr / (t + sh), conf: 1 - cm[t] };
    }
    return null;
  }
  /** Ein Analyse-Schritt (pro Bild aufrufen): Lautstärke, Anschlag, Tonhöhe. */
  function analyze() {
    if (!an) return null;
    an.getFloatTimeDomainData(tbuf);
    const n = tbuf.length, sr = ac.sampleRate, now = ac.currentTime;
    let s = 0; for (let i = n - 1024; i < n; i++) s += tbuf[i] * tbuf[i];
    const rms = Math.sqrt(s / 1024), minR = rmsHist.length ? Math.min(...rmsHist) : rms;
    let onset = null;
    if (rms > thrS() && rms > minR * 1.5 && now - lastOn > 0.12) { onset = now - 0.012; lastOn = now; }
    rmsHist.push(rms); if (rmsHist.length > 6) rmsHist.shift();
    if (held || now < deaf) return { rms, onset: null, pitch: null, deaf: true };
    let pitch = null;
    if (rms > thrS() * 0.4) { const y = yin(tbuf, n - 2048 - 600, sr); if (y && y.conf > 0.8) pitch = { f: y.f, m: 69 + 12 * Math.log2(y.f / 440) }; }
    return { rms, onset, pitch };
  }
  function chroma(acc) {
    an.getFloatFrequencyData(fbuf);
    const bw = ac.sampleRate / an.fftSize;
    for (let k = Math.ceil(75 / bw); k < Math.min(fbuf.length, 1100 / bw); k++) {
      const mg = 10 ** (fbuf[k] / 20), m = 69 + 12 * Math.log2((k * bw) / 440), pc = ((Math.round(m) % 12) + 12) % 12;
      acc[pc] += mg;
    }
  }

  // ---------- Vorspielen (Karplus-Strong wie im Trainer) ----------
  const ksCache = {};
  function ks(m) {
    if (ksCache[m]) return ksCache[m];
    const sr = ac.sampleRate, f = 440 * 2 ** ((m - 69) / 12), N = Math.round(sr / f), len = Math.round(sr * 1.6), b = ac.createBuffer(1, len, sr), d = b.getChannelData(0);
    for (let i = 0; i < N; i++) d[i] = Math.random() * 2 - 1;
    for (let i = N; i < len; i++) d[i] = 0.996 * 0.5 * (d[i - N] + d[i - N + 1]);
    return (ksCache[m] = b);
  }
  function pluck(t, m, v = 0.5) {
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = ks(m);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.5); s.connect(g).connect(master); s.start(t);
  }
  /** Ton (MIDI) oder Akkord (Name) vorspielen; das Mikro ist solange taub. */
  function play(x) {
    audio(); const t = ac.currentTime + 0.05;
    if (typeof x === 'number') pluck(t, x);
    else CH[x].forEach((f, i) => { if (f >= 0) pluck(t + i * 0.03, OPEN[i] + f, 0.3); });
    deaf = t + 1.7;
  }
  /** Kurzer Effekt-Klang (Rauschen, damit das Mikro ihn nicht für einen Ton hält). */
  function sfx(kind) {
    if (!ac || S.sfx === false) return;
    const t = ac.currentTime, len = kind === 'hit' ? 0.12 : 0.06, b = ac.createBuffer(1, Math.round(ac.sampleRate * len), ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = kind === 'hit' ? 300 : 3000; g.gain.value = 0.25;
    s.buffer = b; s.connect(f).connect(g).connect(master); s.start(t);
    deaf = Math.max(deaf, t + len + 0.08);
  }

  window.GTHOER = {
    audio, mic, analyze, chroma, judge, play, sfx, pcsOf,
    ac: () => ac, ready: () => !!an,
    /** Mikro taub schalten, z. B. solange eine Stimme spricht (danach kurz nachklingen lassen). */
    hold: (on) => { held = on; if (!on && ac) deaf = Math.max(deaf, ac.currentTime + 0.35); }, now: () => (ac ? ac.currentTime : 0),
    NN, SN, SI, OPEN, CH,
    nameOf: (m) => NN[((Math.round(m) % 12) + 12) % 12],
  };
})();
