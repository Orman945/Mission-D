// Tiny WebAudio synth: no audio files needed.
const SFX = (() => {
  let ctx = null, muted = false, master = null;
  function init() {
    if (ctx) return;
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = 0.35; master.connect(ctx.destination); } catch (e) { ctx = null; }
  }
  function tone(freq, dur, type = 'square', vol = 0.3, slide = 0, delay = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol = 0.3, delay = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const len = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 900;
    src.buffer = buf; g.gain.value = vol; src.connect(f); f.connect(g); g.connect(master); src.start(t);
  }
  return {
    init, get muted() { return muted; }, setMuted(m) { muted = m; },
    jump(p) { tone(p ? 330 : 260, 0.12, 'square', 0.12, 220); },
    land() { tone(120, 0.06, 'triangle', 0.12); },
    place() { tone(520, 0.08, 'triangle', 0.2); tone(780, 0.1, 'triangle', 0.15, 0, 0.05); },
    fizzle() { tone(180, 0.15, 'sawtooth', 0.1, -80); },
    vanish() { tone(400, 0.12, 'sine', 0.08, -250); },
    smash() { noise(0.25, 0.5); tone(90, 0.2, 'square', 0.2, -40); },
    whiff() { noise(0.08, 0.12); },
    push() { noise(0.05, 0.05); },
    pad(on) { tone(on ? 600 : 300, 0.1, 'sine', 0.2, on ? 200 : -100); },
    gate(open) { tone(open ? 200 : 260, 0.2, 'sawtooth', 0.08, open ? 300 : -150); },
    death() { tone(400, 0.35, 'sawtooth', 0.2, -350); noise(0.2, 0.2); },
    door() { tone(660, 0.1, 'sine', 0.15); },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'triangle', 0.2, 0, i * 0.1)); },
    star(i) { tone(880 + i * 220, 0.2, 'sine', 0.2, 0, 0); },
    click() { tone(700, 0.04, 'square', 0.08); }
  };
})();
