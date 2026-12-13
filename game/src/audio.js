// audio.js — tiny procedural WebAudio: steps, steel, spells, the bell.
let ctx = null;
let muted = false;
export function setMuted(v) { muted = v; }
export function isMuted() { return muted; }
function ensure() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type, gain, slideTo) {
  if (muted) return;
  const c = ensure();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, c.currentTime);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
  g.gain.setValueAtTime(gain, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
  o.connect(g).connect(c.destination);
  o.start();
  o.stop(c.currentTime + dur);
}
export const sfx = {
  move: () => tone(220, 0.09, 'triangle', 0.05, 160),
  hit: () => { tone(140, 0.16, 'square', 0.07, 70); tone(520, 0.08, 'triangle', 0.04, 300); },
  crit: () => { tone(880, 0.2, 'square', 0.06, 440); tone(140, 0.2, 'square', 0.07, 60); },
  heal: () => { tone(660, 0.25, 'sine', 0.06, 990); },
  nova: () => tone(180, 0.35, 'sawtooth', 0.06, 60),
  bell: () => { tone(196, 1.1, 'sine', 0.12); tone(294, 0.9, 'sine', 0.06); tone(392, 0.7, 'sine', 0.04); },
  telegraph: () => tone(392, 0.5, 'sine', 0.07, 392),
  select: () => tone(440, 0.06, 'triangle', 0.04),
  win: () => { tone(523, 0.3, 'triangle', 0.07); setTimeout(() => tone(659, 0.3, 'triangle', 0.07), 160); setTimeout(() => tone(784, 0.5, 'triangle', 0.07), 320); },
  lose: () => tone(330, 0.8, 'triangle', 0.07, 165),
};
