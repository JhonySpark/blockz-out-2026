/**
 * Deterministic mulberry32 PRNG.
 * All gameplay randomness uses an injected RngFn so tests and replays are 100% reproducible.
 */
export type RngFn = () => number;

export function makeRng(seed: number): RngFn {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Returns an integer in [min, max) using the provided RNG. */
export function rngInt(rng: RngFn, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min));
}
