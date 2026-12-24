/**
 * Demo state in the URL: ?n=500&seed=42&cost=fixed is a replayable, shareable run.
 * Parsing is forgiving (bad or missing values fall back to the defaults, out-of-range values are
 * clamped), so a hand-edited link still opens a valid run.
 */
import type { CostMode } from "./overspend";

export interface DemoParams {
	n: number;
	seed: number;
	cost: CostMode;
}

export const N_MIN = 50;
export const N_STEP = 10;
export const N_UI_MAX = 1000;
export const SEED_MAX = 999_999;
export const DEMO_DEFAULTS: DemoParams = { n: 500, seed: 42, cost: "fixed" };

function intOr(raw: string | null, fallback: number): number {
	if (raw === null || !/^\s*-?\d+\s*$/.test(raw)) return fallback;
	return Number.parseInt(raw, 10);
}

export function clampN(n: number): number {
	return Math.min(N_UI_MAX, Math.max(N_MIN, Math.round(n)));
}

export function clampSeed(seed: number): number {
	return Math.min(SEED_MAX, Math.max(0, Math.round(seed)));
}

export function parseDemoParams(search: string | URLSearchParams): DemoParams {
	const q = typeof search === "string" ? new URLSearchParams(search) : search;
	const costRaw = q.get("cost");
	return {
		n: clampN(intOr(q.get("n"), DEMO_DEFAULTS.n)),
		seed: clampSeed(intOr(q.get("seed"), DEMO_DEFAULTS.seed)),
		cost: costRaw === "variable" ? "variable" : "fixed",
	};
}

/** The query string for a run, in a fixed key order (n, seed, cost). */
export function demoQuery(p: DemoParams): string {
	return `?n=${p.n}&seed=${p.seed}&cost=${p.cost}`;
}

/** A fresh seed for "New seed", from a PRNG draw (Math.random in the browser). */
export function newSeed(rnd: () => number, current: number): number {
	for (let i = 0; i < 8; i++) {
		const s = Math.floor(rnd() * (SEED_MAX + 1));
		if (s !== current) return s;
	}
	return (current + 1) % (SEED_MAX + 1);
}
