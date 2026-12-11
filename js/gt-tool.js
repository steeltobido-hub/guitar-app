/* Tool-Special: ungerade Takte, synthetisches Schlagzeug, verzerrter Gitarrenklang, Atmo-Schleifen (Lyria) und
   gesprochene Intros (Chirp 3 HD). Alles läuft im Browser; die Klangdateien liegen fertig in assets/tool/. */
(function () {
  'use strict';

  /* meter: Gruppen in Achteln, Takte mit | getrennt, wiederholt sich. Liefert Takte in Vierteln (Schlägen). */
  function bars(meter, total) {
    const pat = meter.split('|').map((b) => b.split('+').map(Number));
    const out = [];
    let t = 0, k = 0;
    while (t < total - 1e-6) {
      const g = pat[k % pat.length], len = g.reduce((a, b) => a + b, 0) / 2;
      out.push({ t, len, groups: g, cyc: k % pat.length === 0 });
      t += len; k++;
    }
    return out;
  }
  const label = (meter) => meter.split('|').map((b) => {
    const g = b.split('+').map(Number), n = g.reduce((a, c) => a + c, 0);
    if (g.every((x) => x === 2)) return `${n / 2}/4`;
    return `${n}/8` + (g.length > 1 ? ` (${g.join('+')})` : '');
  }).join(' + ');

  /* ---------- Klangerzeugung ---------- */
  let noiseBuf = null;
  function noise(ac) {
    if (noiseBuf && noiseBuf.sampleRate === ac.sampleRate) return noiseBuf;
    const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return (noiseBuf = b);
  }
  function env(ac, t, peak, dec, dest) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    g.connect(dest);
    return g;
  }
  function nz(ac, t, dec, type, f, q, peak, dest) {
    const s = ac.createBufferSource(), fl = ac.createBiquadFilter();
    s.buffer = noise(ac); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    s.connect(fl).connect(env(ac, t, peak, dec, dest));
    s.start(t, Math.random() * 0.5); s.stop(t + dec + 0.05);
  }
  function tone(ac, t, f0, f1, dec, peak, dest, type) {
    const o = ac.createOscillator();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dec * 0.6);
    o.connect(env(ac, t, peak, dec, dest));
    o.start(t); o.stop(t + dec + 0.05);
  }
  const KIT = {
    kick: (ac, t, v, d) => { tone(ac, t, 150, 42, 0.32, 0.9 * v, d); nz(ac, t, 0.015, 'lowpass', 3000, 0.7, 0.25 * v, d); },
    snare: (ac, t, v, d) => { nz(ac, t, 0.2, 'bandpass', 2200, 0.8, 0.55 * v, d); tone(ac, t, 230, 170, 0.1, 0.35 * v, d, 'triangle'); },
    hat: (ac, t, v, d) => nz(ac, t, 0.045, 'highpass', 7500, 0.8, 0.22 * v, d),
    ride: (ac, t, v, d) => { nz(ac, t, 0.35, 'bandpass', 6500, 1.5, 0.12 * v, d); tone(ac, t, 3200, 3100, 0.25, 0.02 * v, d, 'triangle'); },
    crash: (ac, t, v, d) => nz(ac, t, 1.4, 'highpass', 4500, 0.5, 0.3 * v, d),
    rim: (ac, t, v, d) => { tone(ac, t, 1700, 1600, 0.03, 0.25 * v, d, 'square'); nz(ac, t, 0.02, 'highpass', 3000, 1, 0.2 * v, d); },
    tomHi: (ac, t, v, d) => { tone(ac, t, 210, 140, 0.35, 0.7 * v, d); nz(ac, t, 0.03, 'bandpass', 900, 1, 0.15 * v, d); },
    tomLo: (ac, t, v, d) => { tone(ac, t, 120, 78, 0.5, 0.8 * v, d); nz(ac, t, 0.03, 'bandpass', 600, 1, 0.15 * v, d); },
  };

  /* Schlagzeug passend zu den Takten: liefert Ereignisse {t, f} für den Scheduler des Trainers. */
  function drumEvents(ac, dest, start, bd, bs, style) {
    const ev = [], e8 = bd / 2, lv = { rock: 0.8, tribal: 0.5, leicht: 0.8 }[style] || 0.7,
      hit = (t, k, v) => ev.push({ t, f: (tt) => KIT[k](ac, tt, v * lv, dest) });
    bs.forEach((b, bi) => {
      const t0 = start + b.t * bd, last = bi === bs.length - 1;
      if (last) { hit(t0, 'kick', 1); hit(t0, style === 'leicht' ? 'ride' : 'crash', 1); if (style === 'tribal') hit(t0, 'tomLo', 1); return; }
      if (bi === 0 && style !== 'leicht') hit(t0, 'crash', 0.8);
      let e = 0;
      b.groups.forEach((g, gi) => {
        const tg = t0 + e * e8;
        if (style === 'rock') {
          const main = gi % 2 ? 'snare' : 'kick', other = gi % 2 ? 'kick' : 'snare';
          hit(tg, main, 1);
          if (g === 3) hit(tg + 2 * e8, other, other === 'snare' ? 0.9 : 0.8);
          if (g === 4) hit(tg + 2 * e8, 'kick', 0.7);
          for (let i = 0; i < g; i++) hit(tg + i * e8, 'hat', i ? 0.55 : 1);
        } else if (style === 'tribal') {
          const last = gi === b.groups.length - 1;
          hit(tg, gi === 0 ? 'kick' : 'tomLo', 1);
          hit(tg, last ? 'tomLo' : 'tomHi', 0.9);
          for (let i = 1; i < g; i++) hit(tg + i * e8, i === g - 1 && last ? 'tomHi' : 'rim', i === g - 1 && last ? 0.6 : 0.35);
          for (let i = 0; i < g; i++) hit(tg + i * e8, 'hat', 0.25);
        } else {                                   // leicht: Ride, Bassdrum nur auf der 1, Rimshot auf der zweiten Gruppe
          if (gi === 0) hit(tg, 'kick', 0.7);
          if (gi === 1) hit(tg, 'rim', 0.7);
          for (let i = 0; i < g; i++) hit(tg + i * e8, 'ride', i ? 0.5 : 0.9);
        }
        e += g;
      });
    });
    return ev;
  }

  /* Verzerrte Gitarre: Waveshaper + Boxen-Tiefpass, wird vor den Master gehängt. */
  let distNode = null;
  function dist(ac, master) {
    if (distNode && distNode.ac === ac) return distNode.input;
    const pre = ac.createGain(), sh = ac.createWaveShaper(), hp = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), mid = ac.createBiquadFilter(), post = ac.createGain();
    pre.gain.value = 6;
    const n = 2048, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(3 * x) * 0.9; }
    sh.curve = c; sh.oversample = '4x';
    hp.type = 'highpass'; hp.frequency.value = 70;
    mid.type = 'peaking'; mid.frequency.value = 700; mid.gain.value = -5; mid.Q.value = 0.8;
    lp.type = 'lowpass'; lp.frequency.value = 3800; lp.Q.value = 0.9;
    post.gain.value = 0.35;
    pre.connect(sh).connect(hp).connect(mid).connect(lp).connect(post).connect(master);
    distNode = { ac, input: pre };
    return pre;
  }

  /* Begleit-Bus (Schlagzeug + Atmo), Lautstärke einstellbar */
  let bus = null;
  function backing(ac, master, vol) {
    if (!bus || bus.context !== ac) {                     // Kompressor gegen Übersteuern, wenn Toms und Bassdrum zusammenfallen
      const c = ac.createDynamicsCompressor();
      c.threshold.value = -14; c.ratio.value = 4; c.attack.value = 0.003; c.release.value = 0.15;
      bus = ac.createGain(); bus.connect(c).connect(master);
    }
    bus.gain.setValueAtTime(vol, ac.currentTime);
    return bus;
  }

  /* Atmo-Schleife (Lyria): nahtlos, sanft ein- und ausgeblendet */
  const bufs = {};
  let atmoSrc = null;
  async function load(ac, url) {
    if (!bufs[url]) bufs[url] = fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((a) => new Promise((ok, no) => ac.decodeAudioData(a, ok, no)))
      .catch((e) => { delete bufs[url]; throw e; });
    return bufs[url];
  }
  function edges(b) {            // Encoder-Stille am Anfang/Ende überspringen, sonst knackt die Schleife
    const d = b.getChannelData(0), th = 1e-3;
    let a = 0, z = d.length - 1;
    while (a < d.length && Math.abs(d[a]) < th) a++;
    while (z > a && Math.abs(d[z]) < th) z--;
    return [a / b.sampleRate, z / b.sampleRate];
  }
  async function atmoStart(ac, dest, url, level, alive) {
    atmoStop(ac);
    let b;
    try { b = await load(ac, url); } catch (e) { return false; }
    if (alive && !alive()) return false;
    atmoStop(ac);
    const s = ac.createBufferSource(), g = ac.createGain(), [a, z] = edges(b), t = ac.currentTime;
    s.buffer = b; s.loop = true; s.loopStart = a; s.loopEnd = z;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 1.5);
    s.connect(g).connect(dest); s.start(t, a);
    atmoSrc = { s, g };
    return true;
  }
  function atmoStop(ac) {
    if (!atmoSrc) return;
    const { s, g } = atmoSrc, t = ac.currentTime;
    atmoSrc = null;
    try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8); s.stop(t + 0.9); } catch (e) { /* schon gestoppt */ }
  }
  function preload(ac, url) { load(ac, url).catch(() => {}); }

  /* Gesprochenes Intro */
  let voiceEl = null;
  function voice(url, onEnd) {
    if (voiceEl) { voiceEl.pause(); const was = voiceEl; voiceEl = null; if (was.dataset.url === url) { onEnd && onEnd(); return false; } }
    const a = new Audio(url);
    a.dataset.url = url;
    a.onended = a.onerror = () => { if (voiceEl === a) voiceEl = null; onEnd && onEnd(); };
    a.play().catch(() => { voiceEl = null; onEnd && onEnd(); });
    voiceEl = a;
    return true;
  }
  function voiceStop() { if (voiceEl) { voiceEl.pause(); voiceEl = null; } }

  window.GTTOOL = { bars, label, drumEvents, dist, backing, atmoStart, atmoStop, preload, voice, voiceStop };
})();
