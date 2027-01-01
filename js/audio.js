// Son procédural : nappe d'ambiance, signaux d'interface, grondement des moteurs.
let ctx = null, master = null, rumble = null, on = true;

export function initAudio() {
  if (ctx) { ctx.resume?.(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = on ? 0.5 : 0; master.connect(ctx.destination);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.connect(master);
    const pad = ctx.createGain(); pad.gain.value = 0.11; pad.connect(lp);
    for (const f of [55, 82.4, 110.4, 164.2]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = Math.random() * 14 - 7;
      const g = ctx.createGain(); g.gain.value = 0.25; o.connect(g); g.connect(pad); o.start();
      const l = ctx.createOscillator(); l.frequency.value = 0.03 + Math.random() * 0.06; const lg = ctx.createGain(); lg.gain.value = 0.2; l.connect(lg); lg.connect(g.gain); l.start();
    }
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0); let last = 0;
    for (let i = 0; i < d.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 180;
    rumble = ctx.createGain(); rumble.gain.value = 0; n.connect(nf); nf.connect(rumble); rumble.connect(master); n.start();
  } catch (e) { ctx = null; }
}
export function setSound(v) { on = v; if (master) master.gain.value = v ? 0.5 : 0; }
export function soundOn() { return on; }
export function setRumble(v) { if (rumble) rumble.gain.setTargetAtTime(v * 0.9, ctx.currentTime, 0.4); }

function tone(freq, dur, type = 'sine', vol = 0.18, when = 0) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + when;
  o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
export const sfx = {
  tap: () => tone(660, 0.07, 'triangle', 0.08),
  place: () => { tone(330, 0.12, 'triangle', 0.14); tone(495, 0.16, 'triangle', 0.12, 0.08); },
  done: () => { tone(523, 0.2, 'sine', 0.14); tone(659, 0.2, 'sine', 0.14, 0.12); tone(784, 0.35, 'sine', 0.14, 0.24); },
  deny: () => tone(140, 0.18, 'square', 0.08),
  alert: () => { tone(440, 0.25, 'sawtooth', 0.09); tone(349, 0.4, 'sawtooth', 0.09, 0.25); },
  mystery: () => { [110, 130.8, 164.8].forEach((f, i) => tone(f, 3.2, 'sine', 0.12, i * 0.5)); tone(55, 4, 'triangle', 0.1); },
  whisper: () => tone(1320, 0.5, 'sine', 0.03),
  // Le chant du Voile : trois notes, une pause, cinq notes
  song: () => { [392, 466, 587].forEach((f, i) => tone(f, 0.5, 'sine', 0.13, i * 0.28)); [587, 523, 466, 392, 784].forEach((f, i) => tone(f, 0.5, 'sine', 0.13, 1.4 + i * 0.26)); },
};
