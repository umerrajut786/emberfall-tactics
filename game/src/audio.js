// Tiny WebAudio synth: oscillator bleeps, no assets. Created lazily on the
// first user gesture (browser autoplay rules); M or the speaker button mutes.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.05),
  move: () => tone(300, 0.12, 'sine', 0.04, 420),
  swing: () => tone(900, 0.14, 'sawtooth', 0.03, 220),
  hit: () => { tone(160, 0.16, 'square', 0.07, 70); tone(90, 0.2, 'sine', 0.09, 50); },
  crit: () => { tone(1200, 0.1, 'square', 0.05, 300); tone(140, 0.25, 'square', 0.08, 60, 0.05); },
  miss: () => tone(500, 0.16, 'sine', 0.04, 900),
  bow: () => tone(1400, 0.1, 'triangle', 0.04, 500),
  fire: () => { tone(220, 0.4, 'sawtooth', 0.06, 60); tone(70, 0.45, 'sine', 0.1, 40); },
  heal: () => { tone(523, 0.18, 'sine', 0.05); tone(659, 0.18, 'sine', 0.05, null, 0.1); tone(784, 0.28, 'sine', 0.05, null, 0.2); },
  death: () => tone(320, 0.45, 'triangle', 0.07, 55),
  turn: () => tone(440, 0.1, 'triangle', 0.04, 587),
  victory: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, 'triangle', 0.06, null, i * 0.14)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, 'triangle', 0.06, null, i * 0.16)),
  denied: () => tone(180, 0.12, 'square', 0.04, 140),
};
