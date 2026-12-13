// Tiny WebAudio synth: no files, just shaped oscillators. The context only
// starts after the first click or keypress, as browsers require.

let ctx = null;
let muted = false;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.05); },
  move() { tone(320, 0.09, 'sine', 0.04, 420); },
  hit() { tone(180, 0.14, 'square', 0.06, 90); },
  crit() { tone(880, 0.2, 'sawtooth', 0.06, 220); tone(1320, 0.16, 'triangle', 0.05, null, 0.03); },
  miss() { tone(520, 0.12, 'sine', 0.035, 300); },
  heal() { tone(523, 0.18, 'sine', 0.05); tone(784, 0.24, 'sine', 0.05, null, 0.09); },
  fall() { tone(240, 0.4, 'triangle', 0.07, 60); },
  turn() { tone(440, 0.12, 'triangle', 0.05); tone(587, 0.16, 'triangle', 0.05, null, 0.1); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, 'triangle', 0.07, null, i * 0.14)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.07, null, i * 0.17)); },
  toggleMute() { muted = !muted; return muted; },
  get muted() { return muted; },
};
