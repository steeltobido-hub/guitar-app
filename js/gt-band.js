/* Songs mit Band: Schlagzeug, Bass, Keys (Orgel/Klavier/Streicher), Chor und Melodiestimme, alles mit Web Audio
   im Browser erzeugt. Keine Aufnahmen. Die Band folgt den Akkorden der Lektion und dem Tempo des Trainers. */
(function () {
  'use strict';

  const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, H: 11, B: 10 };
  function rootPc(name) {
    const m = /^([A-H])(#|b)?/.exec(name);
    return (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
  }
  const above = (pc, lo) => lo + (((pc - lo) % 12) + 12) % 12;      // tiefster Ton >= lo mit dieser Tonklasse

  /* ---------- Mischpult ---------- */
  const LEVEL = { drums: 0.85, bass: 0.8, keys: 0.32, choir: 0.2, voice: 0.36 };
  const SEND = { drums: 0.1, bass: 0, keys: 0.3, choir: 0.7, voice: 0.45 };
  let B = null;
  function impulse(ac, secs, decay) {
    const len = Math.round(ac.sampleRate * secs), b = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay; }
    return b;
  }
  function bus(ac, master, vol, mix) {
    if (!B || B.ac !== ac) {
      const comp = ac.createDynamicsCompressor(), lim = ac.createDynamicsCompressor(), out = ac.createGain(), vol = ac.createGain(), rv = ac.createConvolver(), rg = ac.createGain();
      comp.threshold.value = -18; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.2;
      lim.threshold.value = -6; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.1;   // Begrenzer: nie übersteuern
      rv.buffer = impulse(ac, 2.2, 3); rg.gain.value = 0.3;
      out.connect(comp).connect(vol).connect(lim).connect(master); rv.connect(rg).connect(comp);
      const ch = {};
      for (const k of Object.keys(LEVEL)) {
        const g = ac.createGain(), s = ac.createGain();
        s.gain.value = SEND[k]; g.connect(out); g.connect(s).connect(rv);
        ch[k] = g;
      }
      B = { ac, out: vol, ch };
    }
    B.out.gain.setValueAtTime(vol * 0.75, ac.currentTime);
    setMix(ac, mix);
    return B;
  }
  function setMix(ac, mix) {
    if (!B) return;
    for (const k of Object.keys(LEVEL)) B.ch[k].gain.setTargetAtTime(mix && mix[k] === false ? 0 : LEVEL[k], ac.currentTime, 0.03);
  }

  /* Pro Durchlauf eine eigene Stufe vor dem Mischpult: Stopp blendet alles aus, auch lange Orgeltöne. */
  function session(ac) {
    const s = { ch: {}, nodes: [] };
    for (const k of Object.keys(LEVEL)) { const g = ac.createGain(); g.connect(B.ch[k]); s.ch[k] = g; s.nodes.push(g); }
    s.kill = () => {
      const t = ac.currentTime;
      s.nodes.forEach((g) => { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.08); });
      setTimeout(() => s.nodes.forEach((g) => g.disconnect()), 300);
    };
    return s;
  }

  /* ---------- Klänge ---------- */
  let noiseBuf = null;
  function noise(ac) {
    if (noiseBuf && noiseBuf.sampleRate === ac.sampleRate) return noiseBuf;
    const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return (noiseBuf = b);
  }
  function hit(ac, t, dec, type, f, q, peak, dest) {
    const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise(ac); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    s.connect(fl).connect(g).connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dec + 0.05);
  }
  function thump(ac, t, f0, f1, dec, peak, dest, type) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dec * 0.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dec + 0.05);
  }
  const KIT = {
    kick: (ac, t, v, d) => { thump(ac, t, 130, 45, 0.38, 1.0 * v, d); hit(ac, t, 0.012, 'lowpass', 2500, 0.7, 0.2 * v, d); },
    snare: (ac, t, v, d) => { hit(ac, t, 0.18, 'bandpass', 1900, 0.7, 0.55 * v, d); thump(ac, t, 220, 160, 0.09, 0.4 * v, d, 'triangle'); },
    rim: (ac, t, v, d) => { thump(ac, t, 1700, 1600, 0.03, 0.22 * v, d, 'square'); hit(ac, t, 0.02, 'highpass', 3000, 1, 0.15 * v, d); },
    hat: (ac, t, v, d) => hit(ac, t, 0.04, 'highpass', 8000, 0.8, 0.2 * v, d),
    ohat: (ac, t, v, d) => hit(ac, t, 0.28, 'highpass', 7500, 0.8, 0.16 * v, d),
    shaker: (ac, t, v, d) => hit(ac, t, 0.05, 'bandpass', 6000, 1.2, 0.16 * v, d),
    ride: (ac, t, v, d) => { hit(ac, t, 0.5, 'bandpass', 6200, 1.4, 0.1 * v, d); thump(ac, t, 3300, 3200, 0.3, 0.015 * v, d, 'triangle'); },
    crash: (ac, t, v, d) => hit(ac, t, 1.6, 'highpass', 4200, 0.5, 0.28 * v, d),
    tomHi: (ac, t, v, d) => { thump(ac, t, 200, 140, 0.3, 0.6 * v, d); hit(ac, t, 0.03, 'bandpass', 900, 1, 0.12 * v, d); },
    tomLo: (ac, t, v, d) => { thump(ac, t, 120, 80, 0.45, 0.7 * v, d); hit(ac, t, 0.03, 'bandpass', 600, 1, 0.12 * v, d); },
    stick: (ac, t, v, d) => { thump(ac, t, 2600, 2500, 0.025, 0.3 * v, d, 'square'); hit(ac, t, 0.02, 'highpass', 4000, 1, 0.2 * v, d); },
  };

  const waves = new WeakMap();
  function wave(ac, name) {
    let w = waves.get(ac);
    if (!w) waves.set(ac, (w = {}));
    if (!w[name]) {
      const h = { organ: [0, 1, 0.8, 0.5, 0.35, 0.1, 0.2, 0, 0.12], piano: [0, 1, 0.45, 0.25, 0.14, 0.08, 0.05, 0.03] }[name];
      w[name] = ac.createPeriodicWave(new Float32Array(h.length), new Float32Array(h));
    }
    return w[name];
  }
  function organ(ac, t, dur, m, v, dest) {
    const o = ac.createOscillator(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
    o.setPeriodicWave(wave(ac, 'organ')); o.frequency.value = mtof(m);
    lfo.frequency.value = 5.8; lg.gain.value = mtof(m) * 0.003; lfo.connect(lg).connect(o.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.03); g.gain.setValueAtTime(v, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.08);
    o.connect(g).connect(dest); o.start(t); lfo.start(t); o.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
  }
  function piano(ac, t, dur, m, v, dest) {
    const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
    o.setPeriodicWave(wave(ac, 'piano')); o2.setPeriodicWave(wave(ac, 'piano'));
    o.frequency.value = mtof(m); o2.frequency.value = mtof(m) * 1.002;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(4000, t); lp.frequency.exponentialRampToValueAtTime(900, t + 1.2);
    const end = t + Math.min(dur, 2.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.005); g.gain.exponentialRampToValueAtTime(v * 0.25, t + 0.9);
    g.gain.setValueAtTime(v * 0.25, end); g.gain.exponentialRampToValueAtTime(0.0001, end + 0.15);
    o.connect(lp); o2.connect(lp); lp.connect(g).connect(dest);
    o.start(t); o2.start(t); o.stop(end + 0.2); o2.stop(end + 0.2);
  }
  function pad(ac, t, dur, m, v, dest) {                    // Streicher: zwei verstimmte Sägezähne, langsam
    const g = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.5;
    [-6, 6].forEach((c) => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = c; o.connect(lp); o.start(t); o.stop(t + dur + 0.5); });
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.35, dur / 2)); g.gain.setValueAtTime(v, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.45);
    lp.connect(g).connect(dest);
  }
  function bass(ac, t, dur, m, v, dest) {
    const o = ac.createOscillator(), sub = ac.createOscillator(), lp = ac.createBiquadFilter(), g = ac.createGain(), sg = ac.createGain();
    o.type = 'sawtooth'; o.frequency.value = mtof(m); sub.type = 'sine'; sub.frequency.value = mtof(m); sg.gain.value = 0.6;
    lp.type = 'lowpass'; lp.Q.value = 3; lp.frequency.setValueAtTime(1100, t); lp.frequency.exponentialRampToValueAtTime(380, t + 0.18);
    const end = t + Math.max(0.08, dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(v * 0.6, t + 0.25);
    g.gain.setValueAtTime(v * 0.6, end); g.gain.exponentialRampToValueAtTime(0.0001, end + 0.06);
    o.connect(lp).connect(g); sub.connect(sg).connect(g); g.connect(dest);
    o.start(t); sub.start(t); o.stop(end + 0.1); sub.stop(end + 0.1);
  }
  const VOWEL = { a: [[750, 1, 9], [1150, 0.5, 11], [2600, 0.22, 13]], u: [[320, 1, 8], [800, 0.3, 10], [2300, 0.08, 12]] };
  function vox(ac, t, dur, m, v, dest, vowel, voices, att) {   // Stimme: Sägezahn mit Vibrato durch Formant-Filter
    const g = ac.createGain(), sum = ac.createGain(), end = t + dur;
    sum.gain.value = 1;
    VOWEL[vowel].forEach(([f, a, q]) => { const bp = ac.createBiquadFilter(), bg = ac.createGain(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; bg.gain.value = a * 12; sum.connect(bp).connect(bg).connect(g); });
    const lfo = ac.createOscillator(), lg = ac.createGain();
    lfo.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(mtof(m) * 0.012, t + Math.min(0.5, dur * 0.6));
    lfo.connect(lg);
    for (let i = 0; i < voices; i++) {
      const o = ac.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = voices > 1 ? (i - (voices - 1) / 2) * 9 : 0;
      lg.connect(o.frequency); o.connect(sum); o.start(t); o.stop(end + 0.3);
    }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + att); g.gain.setValueAtTime(v, end); g.gain.linearRampToValueAtTime(0, end + 0.15 + att / 2);
    g.connect(dest); lfo.start(t); lfo.stop(end + 0.3);
  }

  /* ---------- Muster ---------- */
  // Schlagzeug: Raster in Sechzehnteln (shuffle: Achteltriolen), pro Takt. [Schritt, Instrument, Stärke]
  function drumBar(style, bpb, odd) {
    const n = bpb * 4, ev = [], add = (s, k, v) => ev.push([s, k, v]);
    switch (style) {
      case 'grunge':
        add(0, 'kick', 1); add(6, 'kick', 0.8); add(8, 'kick', 1); if (odd) add(10, 'kick', 0.7);
        add(4, 'snare', 1); add(12, 'snare', 1);
        for (let s = 0; s < n; s += 2) add(s, 'ohat', s % 4 ? 0.45 : 0.7);
        break;
      case 'pop':
        add(0, 'kick', 1); add(6, 'kick', 0.65); add(8, 'kick', 0.9); add(4, 'snare', 0.85); add(12, 'snare', 0.85);
        for (let s = 0; s < n; s += 2) add(s, s === 14 && odd ? 'ohat' : 'hat', s % 4 ? 0.45 : 0.7);
        break;
      case 'ballad':
        add(0, 'kick', 0.85); if (odd) add(10, 'kick', 0.5); add(4, 'snare', 0.55); add(12, 'snare', 0.6);
        for (let s = 0; s < n; s += 2) add(s, 'hat', s % 4 ? 0.3 : 0.5);
        break;
      case 'country':
        add(0, 'kick', 0.9); add(8, 'kick', 0.8); add(4, 'snare', 0.7); add(12, 'snare', 0.7);
        for (let s = 0; s < n; s++) add(s, 'shaker', s % 2 ? 0.4 : 0.75);
        break;
      case 'shuffle':                                  // 12 Triolen-Schritte pro 4/4-Takt
        add(0, 'kick', 1); add(6, 'kick', 0.9); add(3, 'snare', 0.85); add(9, 'snare', 0.85);
        for (let s = 0; s < 12; s++) if (s % 3 !== 1) add(s, 'ride', s % 3 ? 0.5 : 0.85);
        break;
      case 'waltz':                                    // Dreiertakt: Bass auf 1, Rimshot auf 2 und 3
        add(0, 'kick', 0.9); add(4, 'rim', 0.5); add(8, 'rim', 0.5);
        for (let s = 0; s < n; s += 2) add(s, 'hat', s % 4 ? 0.25 : 0.45);
        break;
      default:                                         // rock
        add(0, 'kick', 1); add(8, 'kick', 1); if (odd) add(10, 'kick', 0.75); add(4, 'snare', 1); add(12, 'snare', 1);
        for (let s = 0; s < n; s += 2) add(s, 'hat', s % 4 ? 0.5 : 0.8);
    }
    return ev;
  }
  const FILL = [['snare', 0.6], ['snare', 0.75], ['tomHi', 0.8], ['tomLo', 0.9]];
  // Bass und Klavier: Raster in Achteln pro Takt. R Grundton, F Quinte, O Oktave, X Anschlag (Keys)
  const BASS = { rock: ['RRRRRRRR', 0.5], grunge: ['RRRRRRRR', 0.75], pop: ['R--RR-O-', 0.8], ballad: ['R---F---', 0.95], country: ['R---F---', 0.45], shuffle: ['R-R-F-O-', 0.8], waltz: ['R---F-', 0.6] };
  const PIANO = { rock: 'X-X-X-X-', grunge: 'X-------', pop: 'X--X--X-', ballad: 'X---X---', country: '--X---X-', shuffle: '--X---X-', waltz: '--X-X-' };

  /* Alle Ereignisse eines Durchlaufs. o: {items:[{t,d,c}], pcs(c), t0 (Zeit von Schlag 0), bd, bpb, style, keys, sing,
     countIn (Schläge), loop (kein Schluss, Fill am Ende), quiet (keine Akkord-Instrumente: Mikro soll nur die Gitarre hören)} */
  function events(ac, sess, o) {
    const ev = [], { bd, bpb, style } = o, push = (t, f) => ev.push({ t, f }), ch = sess.ch,
      tot = o.items.reduce((a, it) => Math.max(a, it.t + it.d), 0), nBars = Math.round(tot / bpb),
      sw = style === 'shuffle', at = (beat) => o.t0 + beat * bd;
    const swing = (b) => (sw && Math.abs((b % 1) - 0.5) < 1e-6 ? b + 1 / 6 : b);

    for (let k = o.countIn || 0; k >= 1; k--) push(at(-k), (t) => KIT.stick(ac, t, k === (o.countIn || 0) ? 1 : 0.7, ch.drums));

    /* Schlagzeug, taktweise */
    const steps = sw ? 12 : bpb * 4, sd = bpb / steps;
    for (let b = 0; b < nBars; b++) {
      const b0 = b * bpb, last = b === nBars - 1;
      if (last && !o.loop) {
        push(at(b0), (t) => { KIT.kick(ac, t, 1, ch.drums); KIT.crash(ac, t, 1, ch.drums); });
        break;
      }
      const fill = (b % 8 === 7) || (last && o.loop);
      if (b % 8 === 0) push(at(b0), (t) => KIT.crash(ac, t, b ? 0.8 : 1, ch.drums));
      drumBar(style, bpb, b % 2 === 1).forEach(([s, k, v]) => {
        if (fill && s * sd >= bpb - 1) return;
        push(at(b0 + s * sd), (t) => KIT[k](ac, t, v, ch.drums));
      });
      if (fill) FILL.forEach(([k, v], i) => push(at(b0 + bpb - 1 + i / 4), (t) => KIT[k](ac, t, v, ch.drums)));
    }

    /* Bass, Keys, Chor: akkordweise */
    const [bpat, gate] = BASS[style] || BASS.rock, ppat = PIANO[style] || PIANO.rock;
    o.items.forEach((it, i) => {
      const nx = o.items[i + 1] || (o.loop ? o.items[0] : null), r = rootPc(it.lab), lo = above(r, 28),
        end = it.t + it.d, isEnd = !nx && !o.loop;
      // Bass
      if (isEnd) push(at(it.t), (t) => bass(ac, t, bd * it.d * 0.9, lo, 0.2, ch.bass));
      else {
        const notes = [];
        for (let e = Math.ceil(it.t * 2 - 1e-6); e < end * 2 - 1e-6; e++) {
          const c = bpat[e % bpat.length];
          if (c !== '-') notes.push([e / 2, c]);
        }
        notes.forEach(([b, c], j) => {
          const until = j + 1 < notes.length ? notes[j + 1][0] : end;
          let m = c === 'F' ? (lo + 7 > 43 ? lo - 5 : lo + 7) : c === 'O' ? lo + 12 : lo;
          if (j === notes.length - 1 && j > 0 && nx && style !== 'ballad' && style !== 'waltz') {    // Durchgang zum nächsten Grundton
            const nr = above(rootPc(nx.lab), 28);
            if (nr !== lo) m = nr + (nr > lo ? -1 : 1);
          }
          push(at(swing(b)), (t) => bass(ac, t, (until - b) * bd * gate, m, 0.2, ch.bass));
        });
      }
      if (o.quiet) return;
      // Keys
      const vo = o.pcs(it.c).map((pc) => above(pc, 55)).sort((a, b) => a - b), dur = it.d * bd;
      if (o.keys === 'piano' && !isEnd) {
        const hits = [];
        for (let e = Math.ceil(it.t * 2 - 1e-6); e < end * 2 - 1e-6; e++) if (ppat[e % ppat.length] === 'X' || e === Math.ceil(it.t * 2 - 1e-6)) hits.push(e / 2);
        hits.forEach((b, j) => { const until = j + 1 < hits.length ? hits[j + 1] : end; push(at(swing(b)), (t) => vo.forEach((m) => piano(ac, t, (until - b) * bd, m, 0.16, ch.keys))); });
      } else {
        const fn = o.keys === 'pad' ? pad : o.keys === 'piano' ? piano : organ;
        push(at(it.t), (t) => vo.forEach((m) => fn(ac, t, isEnd ? Math.max(dur, 2.5) : dur * 0.98, m, o.keys === 'pad' ? 0.09 : 0.12, ch.keys)));
      }
      // Chor („uuh“), drei Stimmen um A3–A4
      const cv = o.pcs(it.c).map((pc) => above(pc, 57)).sort((a, b) => a - b).slice(-3);
      push(at(it.t), (t) => cv.forEach((m) => vox(ac, t, isEnd ? Math.max(dur, 2.5) : dur * 0.97, m, 0.04, ch.choir, 'u', 2, 0.25)));
    });

    /* Melodiestimme („aah“) */
    if (o.sing && !o.quiet) o.sing.forEach(([b, d, m]) => push(at(b), (t) => vox(ac, t, d * bd * 0.92, m, 0.15, ch.voice, 'a', 1, 0.05)));
    return ev.sort((a, b) => a.t - b.t);
  }

  window.GTBAND = { bus, setMix, session, events, rootPc };
})();
