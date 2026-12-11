/* Gitarren-Trainer · KI-Erkennung (Phase 1, Dezember 2026)
 *
 * Nutzt Spotifys „Basic Pitch“ (Apache-2.0, model/basic-pitch) mit TensorFlow.js direkt im Browser.
 * Nach einem Akkord-Anschlag wird ~1 s Ton aus dem Ringpuffer geholt, auf 22 050 Hz umgerechnet und
 * analysiert. Ergebnis: für jede der 88 Klaviertasten, wie sicher ein Ton angeschlagen wurde. Daraus
 * folgt pro Saite: klingt / fehlt / falscher Bund / sollte stumm sein.
 *
 * Gemessen an synthetischen Akkorden (Dezember 2026): gespielte Saiten haben Anschlag-Werte ≥ 0,61
 * (5 %-Quantil), fehlende ≤ 0,33, solange kein Oktav-Zwilling mitklingt. Daher die Schwellen unten.
 * Der Ton verlässt das Gerät nicht.
 */
(function () {
  'use strict';
  const SR = 22050, N = 43844, PAD = 3840;          // Modell-Fenster: 2 s minus Hop; PAD = Vorlauf
  const OPEN = [40, 45, 50, 55, 59, 64], SN = ['E', 'A', 'D', 'G', 'H', 'e'];
  const NN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'H'];
  const T = { present: 0.5, missing: 0.35, missingDup: 0.2, extra: 0.6, wrong: 0.65 };
  const base = (document.currentScript && document.currentScript.src) ? new URL('..', document.currentScript.src).href : './';

  let ac = null, ring = null, ringPos = 0, ringTime = 0, model = null, loading = null, state = 'aus', lastErr = '', speed = 0;
  const log = [];
  const listeners = [];
  const setState = (s) => { state = s; listeners.forEach((f) => f(s)); };

  // ---------- Aufnahme-Ringpuffer ----------
  async function attach(ctx, src) {
    if (ac) return true;
    ac = ctx;
    ring = new Float32Array(Math.ceil(ac.sampleRate * 4));
    try {
      await ac.audioWorklet.addModule(base + 'js/capture-worklet.js');
      const node = new AudioWorkletNode(ac, 'gt-capture');
      node.port.onmessage = (e) => push(e.data.d, e.data.t);
      const mute = ac.createGain(); mute.gain.value = 0;
      src.connect(node).connect(mute).connect(ac.destination);
    } catch (e) {                                       // ältere Browser: ScriptProcessor
      const sp = ac.createScriptProcessor(2048, 1, 1);
      sp.onaudioprocess = (ev) => push(new Float32Array(ev.inputBuffer.getChannelData(0)), ac.currentTime);
      const mute = ac.createGain(); mute.gain.value = 0;
      src.connect(sp).connect(mute).connect(ac.destination);
    }
    load();
    return true;
  }
  function push(d, t) {
    for (let i = 0; i < d.length; i++) { ring[ringPos] = d[i]; ringPos = (ringPos + 1) % ring.length; }
    ringTime = t;
  }
  /** Ausschnitt [t0, t0+dur] in Sekunden (AudioContext-Zeit) bei ac.sampleRate, oder null. */
  function clip(t0, dur) {
    const sr = ac.sampleRate, n = Math.round(dur * sr), endAgo = Math.round((ringTime - (t0 + dur)) * sr);
    if (endAgo < 0 || endAgo + n > ring.length) return null;
    const out = new Float32Array(n);
    let p = (ringPos - endAgo - n + ring.length * 2) % ring.length;
    for (let i = 0; i < n; i++) { out[i] = ring[p]; p = (p + 1) % ring.length; }
    return out;
  }
  async function resample(x, srIn) {
    if (srIn === SR) return x;
    const len = Math.ceil(x.length * SR / srIn);
    const oc = new OfflineAudioContext(1, len, SR);
    const b = oc.createBuffer(1, x.length, srIn); b.copyToChannel(x, 0);
    const s = oc.createBufferSource(); s.buffer = b; s.connect(oc.destination); s.start();
    return (await oc.startRendering()).getChannelData(0);
  }

  // ---------- Modell ----------
  function loadScript(src) {
    return new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = bad; document.head.append(s); });
  }
  function load() {
    if (loading) return loading;
    setState('lädt');
    loading = (async () => {
      try {
        if (!window.tf) await loadScript(base + 'vendor/tfjs/tf.min.js');
        try { await tf.setBackend('webgl'); } catch (e) { await tf.setBackend('cpu'); }
        await tf.ready();
        model = await tf.loadGraphModel(base + 'model/basic-pitch/model.json');
        try {                                            // Phase 4: Schwellen, aus deinen Aufnahmen kalibriert
          const k = await (await fetch(base + 'model/kalibrierung.json', { cache: 'no-cache' })).json();
          for (const key of Object.keys(T)) if (typeof k[key] === 'number' && k[key] > 0.05 && k[key] < 0.95) T[key] = k[key];
        } catch (e) { /* keine Kalibrierung: Standardwerte */ }
        await run(new Float32Array(SR));                 // Aufwärmen (Shader kompilieren)
        speed = (await run(new Float32Array(SR))).ms;    // zweiter Lauf = echte Rechenzeit
        setState('bereit');
      } catch (e) { lastErr = String(e); model = null; setState('fehler'); console.warn('KI-Erkennung nicht verfügbar:', e); }
    })();
    return loading;
  }
  /** -> {on, fr}: je 88 Werte (MIDI 21–108), Maximum über die erste Sekunde nach dem Anschlag. */
  async function run(x22) {
    const inp = new Float32Array(N); inp.set(x22.subarray(0, Math.min(x22.length, N - PAD)), PAD);
    const t0 = performance.now();
    const res = tf.tidy(() => {
      const [fr, on] = model.execute(tf.tensor(inp, [1, N, 1]), ['Identity_1', 'Identity_2']);
      const a = Math.floor(PAD / 256), b = a + Math.ceil(1.05 * SR / 256);
      return [fr.slice([0, a, 0], [1, b - a, 88]).max(1), on.slice([0, a, 0], [1, b - a, 88]).max(1)];
    });
    const [fr, on] = await Promise.all(res.map((t) => t.data()));
    res.forEach((t) => t.dispose());
    return { fr, on, ms: Math.round(performance.now() - t0) };
  }

  // ---------- Akkord prüfen ----------
  const wait = (s) => new Promise((r) => setTimeout(r, Math.max(0, s * 1000)));
  /** Wartet, bis 1 s nach dem Anschlag t aufgenommen ist, und prüft den Griff `frets` (E A D G H e, -1 = stumm). */
  async function checkChord(t, frets, name) {
    if (!model) return null;
    await wait(t + 1.02 - ac.currentTime + 0.05);
    const x = clip(t - 0.05, 1.05);
    if (!x) return null;
    const p = await run(await resample(x, ac.sampleRate));
    const r = judgeChord(p, frets, name);
    r.ms = p.ms; r.audio = x; r.sr = ac.sampleRate; r.on = p.on;
    speed = p.ms;
    log.push({ t: Math.round(t * 100) / 100, name, ok: r.ok, ms: p.ms, strings: r.strings.map((x) => SN[x.s] + ':' + x.st + ':' + x.v.toFixed(2)).join(' '), hints: r.hints });
    if (log.length > 30) log.shift();
    return r;
  }
  function judgeChord(p, frets, name) {
    const exp = frets.map((f, s) => (f < 0 ? null : OPEN[s] + f));
    const expSet = new Set(exp.filter((m) => m != null)), pcs = new Set([...expSet].map((m) => m % 12));
    const on = (m) => (m >= 21 && m <= 108 ? p.on[m - 21] : 0);
    const strings = [], hints = [], codes = [];
    let bad = 0;
    frets.forEach((f, s) => {
      if (f < 0) {
        const m = OPEN[s], v = on(m);
        if (v > T.extra && !expSet.has(m)) {
          const tone = pcs.has(m % 12);
          strings.push({ s, st: 'extra', v });
          codes.push('extra:' + SN[s]);
          hints.push(`${SN[s]}-Saite sollte stumm bleiben (×)` + (s === 0 ? ', erst ab der A-Saite anschlagen' : ''));
          if (!tone) bad++;
        } else strings.push({ s, st: 'stumm', v });
        return;
      }
      const m = OPEN[s] + f, v = on(m);
      const dup = [...expSet].some((x) => x !== m && x % 12 === m % 12);
      if (v >= T.present || (dup && v >= T.missingDup)) { strings.push({ s, st: 'ok', v }); return; }
      const missing = dup ? v < T.missingDup : v < T.missing;
      if (!missing) { strings.push({ s, st: 'unklar', v }); return; }
      // falscher Bund auf dieser Saite?
      let wrong = null;
      for (let g = 0; g <= 5; g++) {
        if (g === f) continue;
        const mm = OPEN[s] + g;
        if (!expSet.has(mm) && on(mm) > T.wrong && (!wrong || on(mm) > wrong.v)) wrong = { g, v: on(mm) };
      }
      bad++;
      if (wrong) {
        strings.push({ s, st: 'bund', v, g: wrong.g });
        codes.push(`bund:${SN[s]}:${wrong.g}>${f}`);
        hints.push(`${SN[s]}-Saite: ${wrong.g ? wrong.g + '. Bund' : 'leer'} statt ${f ? f + '. Bund' : 'leer'}`);
      } else {
        strings.push({ s, st: 'fehlt', v });
        codes.push('fehlt:' + SN[s]);
        hints.push(f ? `${SN[s]}-Saite (${f}. Bund) klingt nicht – Finger steiler aufsetzen, fester drücken`
                     : `leere ${SN[s]}-Saite klingt nicht – ein Finger berührt sie`);
      }
    });
    // fremde Töne (keine Akkordtöne), z. B. ganz falscher Griff
    const foreign = [];
    const strong = [...expSet].filter((e) => on(e) > 0.4), HARM = [12, 19, 24, 28, 31];   // Obertöne gespielter Saiten
    for (let m = 40; m <= 76; m++) if (on(m) > 0.7 && !pcs.has(m % 12) && !strong.some((e) => HARM.includes(m - e))) foreign.push(m);
    if (foreign.length && !strings.some((x) => x.st === 'bund')) {
      hints.push('fremder Ton: ' + foreign.slice(0, 3).map((m) => NN[m % 12]).join(', '));
      codes.push('fremd:' + foreign.map((m) => NN[m % 12]).join(','));
      bad += foreign.length;
    }
    const ok = bad === 0;
    return { ok, strings, hints, codes, name };
  }

  window.GTKI = {
    attach, load, checkChord, judgeChord, clip, resample,
    ready: () => state === 'bereit',
    /** schnell genug, um vor dem Weiterspielen auf die KI zu warten? (sonst nur Hinweise im Nachgang) */
    fast: () => state === 'bereit' && speed < 1200,
    speed: () => speed, backend: () => (window.tf ? tf.getBackend() : null), log,
    state: () => state, error: () => lastErr,
    onState: (f) => { listeners.push(f); f(state); },
    _thresholds: T,
  };
})();
