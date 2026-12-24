/**
 * mulberry32: a tiny seeded PRNG (32-bit state, period 2^32). Same seed, same stream, on every
 * engine, which is what makes a run replayable from its URL.
 */
export function mulberry32(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** An integer in [lo, hi], inclusive, from a PRNG. */
export function intBetween(rnd: () => number, lo: number, hi: number): number {
	return lo + Math.floor(rnd() * (hi - lo + 1));
}
