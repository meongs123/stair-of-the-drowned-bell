// rng.js — seeded mulberry32 kept inside game state so a seed replays exactly.
export function seedState(seed) {
  let s = (seed >>> 0) || 1;
  return s;
}
export function nextRand(state) {
  state.rng = (state.rng + 0x6d2b79f5) >>> 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function randInt(state, lo, hi) {
  return lo + Math.floor(nextRand(state) * (hi - lo + 1));
}
export function pick(state, arr) {
  return arr[Math.floor(nextRand(state) * arr.length)];
}
