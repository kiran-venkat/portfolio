// Seeded, deterministic simulation of requests hitting a prepaid wallet.
// reserve (held) on arrival if available >= bound, else refused; after the provider
// latency the hold settles: the actual cost is spent and the rest is released.
// `available` can never go below 0 because only a successful reserve lowers it.

export type ReqState = "pending" | "held" | "settled" | "refused";
export type EvKind = "hold" | "settle" | "refuse";

export interface SimReq {
	id: number;
	arrive: number; // ms from cycle start
	bound: number; // credits reserved up front
	actual: number; // credits actually used (<= bound)
	latency: number; // provider time, ms
	settleAt: number | null; // null when refused
}

export interface SimEvent {
	t: number;
	kind: EvKind;
	id: number;
	bound: number;
	actual: number;
	available: number;
	held: number;
	spent: number;
}

export interface Cycle {
	seed: number;
	credits: number;
	reqs: SimReq[];
	events: SimEvent[];
	end: number; // time of the last event
	posterT: number; // a representative moment with all three states visible
}

export interface Snapshot {
	t: number;
	available: number;
	held: number;
	spent: number;
	refusedCount: number;
	settledCount: number;
	heldCount: number;
	states: ReqState[]; // index = request id
	lastEvents: SimEvent[]; // most recent first
}

export function mulberry32(seed: number) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export const CYCLE_REQUESTS = 40;

export function simulateCycle(seed: number, credits = 100, n = CYCLE_REQUESTS): Cycle {
	const rnd = mulberry32(seed);
	const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
	const reqs: SimReq[] = [];
	let t = 300;
	for (let i = 0; i < n; i++) {
		t += int(110, 420);
		const bound = int(3, 9);
		const actual = Math.max(1, Math.round(bound * (0.45 + rnd() * 0.55)));
		reqs.push({ id: i, arrive: t, bound, actual, latency: int(900, 2600), settleAt: null });
	}

	let available = credits;
	let held = 0;
	let spent = 0;
	const events: SimEvent[] = [];
	const pending: SimReq[] = []; // holds waiting to settle, sorted by settleAt

	const flushUntil = (limit: number) => {
		while (pending.length && pending[0]!.settleAt! <= limit) {
			const r = pending.shift()!;
			held -= r.bound;
			available += r.bound - r.actual;
			spent += r.actual;
			events.push({
				t: r.settleAt!,
				kind: "settle",
				id: r.id,
				bound: r.bound,
				actual: r.actual,
				available,
				held,
				spent,
			});
		}
	};

	for (const r of reqs) {
		flushUntil(r.arrive);
		if (available >= r.bound) {
			available -= r.bound;
			held += r.bound;
			r.settleAt = r.arrive + r.latency;
			pending.push(r);
			pending.sort((a, b) => a.settleAt! - b.settleAt!);
			events.push({
				t: r.arrive,
				kind: "hold",
				id: r.id,
				bound: r.bound,
				actual: r.actual,
				available,
				held,
				spent,
			});
		} else {
			events.push({
				t: r.arrive,
				kind: "refuse",
				id: r.id,
				bound: r.bound,
				actual: 0,
				available,
				held,
				spent,
			});
		}
		if (available < 0) throw new Error("invariant: available < 0");
	}
	flushUntil(Number.POSITIVE_INFINITY);

	const end = events[events.length - 1]!.t;

	// Poster frame: first moment with >= 3 refused, >= 3 held and >= 5 settled.
	let posterT = end;
	for (const e of events) {
		const s = snapshotAt({ seed, credits, reqs, events, end, posterT: 0 }, e.t);
		if (s.refusedCount >= 3 && s.heldCount >= 3 && s.settledCount >= 5) {
			posterT = e.t;
			break;
		}
	}
	return { seed, credits, reqs, events, end, posterT };
}

export function snapshotAt(c: Cycle, t: number, logSize = 4): Snapshot {
	const states: ReqState[] = c.reqs.map(() => "pending");
	let available = c.credits;
	let held = 0;
	let spent = 0;
	let refusedCount = 0;
	let settledCount = 0;
	let heldCount = 0;
	const seen: SimEvent[] = [];
	for (const e of c.events) {
		if (e.t > t) break;
		seen.push(e);
		available = e.available;
		held = e.held;
		spent = e.spent;
		if (e.kind === "hold") {
			states[e.id] = "held";
			heldCount++;
		} else if (e.kind === "settle") {
			states[e.id] = "settled";
			heldCount--;
			settledCount++;
		} else {
			states[e.id] = "refused";
			refusedCount++;
		}
	}
	return {
		t,
		available,
		held,
		spent,
		refusedCount,
		settledCount,
		heldCount,
		states,
		lastEvents: seen.slice(-logSize).reverse(),
	};
}

/** Index of the last event at or before t (−1 if none). */
export function eventIndexAt(c: Cycle, t: number): number {
	let lo = 0;
	let hi = c.events.length - 1;
	let ans = -1;
	while (lo <= hi) {
		const mid = (lo + hi) >> 1;
		if (c.events[mid]!.t <= t) {
			ans = mid;
			lo = mid + 1;
		} else hi = mid - 1;
	}
	return ans;
}

export function describeSnapshot(s: Snapshot, credits: number): string {
	return `A wallet that started with ${credits} credits: ${s.settledCount} requests settled, ${s.heldCount} held, ${s.refusedCount} refused; ${s.available} credits available, ${s.held} held, ${s.spent} spent. The balance never goes below zero.`;
}
