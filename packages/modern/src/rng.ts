export function normalizeSeed(seed: number): number {
  const value = Math.trunc(seed) >>> 0;
  return value === 0 ? 0x6d2b79f5 : value;
}

export function nextRandom(state: { rngState: number }): number {
  let x = state.rngState >>> 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.rngState = x >>> 0;
  return state.rngState / 0x1_0000_0000;
}

export function pickIndex(state: { rngState: number }, length: number): number {
  return Math.min(length - 1, Math.floor(nextRandom(state) * length));
}
