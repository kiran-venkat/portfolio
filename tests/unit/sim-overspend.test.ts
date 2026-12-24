import { describe, expect, it } from "vitest";
import { fnv1a } from "../../src/lib/sim/hash";
import {
	type CostMode,
	describeSummary,
	simulate,
	type TraceEvent,
	traceHash,
} from "../../src/lib/sim/overspend";
import { advanceTo, DOT, initialState, isDone, step } from "../../src/lib/sim/playback";
import { intBetween, mulberry32 } from "../../src/lib/sim/prng";

describe("fnv1a", () => {
	it("matches the published FNV-1a 32-bit test vectors", () => {
		expect(fnv1a("")).toBe("811c9dc5");
		expect(fnv1a("a")).toBe("e40c292c");
		expect(fnv1a("foobar")).toBe("bf9cf968");
	});
});

describe("overspend simulator at seed 42, N 500 (fixed cost)", () => {
	const run = simulate({ seed: 42, n: 500 });

	it("reserve lane: exactly 100 succeed, 400 refused, never below 0", () => {
		expect(run.summary.reserve).toMatchObject({
			succeeded: 100,
			refused: 400,
			overspent: 0,
			finalBalance: 0,
			minBalance: 0,
		});
	});

	it("naive lane: more than 100 succeed and the balance goes negative", () => {
		const n = run.summary.naive;
		expect(n.succeeded).toBeGreaterThan(100);
		expect(n.finalBalance).toBeLessThan(0);
		// The whole burst lands before the first charge: every request reads 100 and passes.
		expect(n).toMatchObject({ succeeded: 500, refused: 0, overspent: 400, finalBalance: -400 });
	});

	it("reads as the plan's summary sentence", () => {
		expect(describeSummary(run.summary)).toBe(
			"Naive: 500 succeeded, balance −400. Reserve: 100 succeeded, 400 refused, balance 0.",
		);
	});

	it("has a stable trace hash (the replay ID)", () => {
		const h = traceHash(run);
		expect(h).toMatch(/^[0-9a-f]{8}$/);
		expect(traceHash(simulate({ seed: 42, n: 500 }))).toBe(h);
		expect(h).toMatchInlineSnapshot(`"a3aa9d26"`);
	});

	it("a different seed, N or cost mode gives a different hash", () => {
		const h = traceHash(run);
		expect(traceHash(simulate({ seed: 43, n: 500 }))).not.toBe(h);
		expect(traceHash(simulate({ seed: 42, n: 499 }))).not.toBe(h);
		expect(traceHash(simulate({ seed: 42, n: 500, costMode: "variable" }))).not.toBe(h);
	});

	it("trace is time-ordered and every posting balances", () => {
		let prev = -1;
		for (const e of run.trace) {
			expect(e.t).toBeGreaterThanOrEqual(prev);
			prev = e.t;
			if (e.posting) {
				const dr = e.posting.filter((l) => l.side === "dr").reduce((a, l) => a + l.amount, 0);
				const cr = e.posting.filter((l) => l.side === "cr").reduce((a, l) => a + l.amount, 0);
				expect(dr).toBe(cr);
			}
		}
		expect(run.endT).toBe(prev);
	});

	it("both lanes see the same requests", () => {
		const reads = run.trace.filter((e) => e.lane === "naive" && e.kind !== "charge");
		const reserves = run.trace.filter((e) => e.lane === "reserve" && e.kind !== "settle");
		expect(reads.map((e) => [e.t, e.reqId])).toEqual(reserves.map((e) => [e.t, e.reqId]));
	});
});

describe("variable cost", () => {
	it("settles return the unused part of the hold, and credits are conserved", () => {
		const run = simulate({ seed: 7, n: 300, costMode: "variable" });
		const r = run.summary.reserve;
		expect(r.released).toBeGreaterThan(0);
		expect(r.finalBalance).toBeGreaterThanOrEqual(0);
		expect(r.finalBalance + r.spent).toBe(100);
		expect(run.summary.naive.finalBalance + run.summary.naive.spent).toBe(100);
	});
});

describe("playback", () => {
	it("replaying every event reproduces the summary", () => {
		const run = simulate({ seed: 42, n: 500 });
		const s = initialState(run);
		advanceTo(s, run, Number.POSITIVE_INFINITY);
		expect(isDone(s, run)).toBe(true);
		for (const lane of ["naive", "reserve"] as const) {
			const L = s.lanes[lane];
			const sum = run.summary[lane];
			expect(L.balance).toBe(sum.finalBalance);
			expect(L.succeeded).toBe(sum.succeeded);
			expect(L.refused).toBe(sum.refused);
			expect(L.overspent).toBe(sum.overspent);
			expect(L.inFlight).toBe(0);
			expect(L.held).toBe(0);
		}
		const count = (lane: "naive" | "reserve", d: number) =>
			s.lanes[lane].dots.filter((x) => x === d).length;
		expect(count("reserve", DOT.succeeded)).toBe(100);
		expect(count("reserve", DOT.refused)).toBe(400);
		expect(count("naive", DOT.overspent)).toBe(400);
		expect(count("naive", DOT.succeeded)).toBe(100);
	});

	it("step applies one event at a time", () => {
		const run = simulate({ seed: 1, n: 50 });
		const s = initialState(run);
		const first = step(s, run);
		expect(first).toBe(run.trace[0]);
		expect(s.cursor).toBe(1);
		let k = 1;
		while (step(s, run)) k++;
		expect(k).toBe(run.trace.length);
		expect(step(s, run)).toBeNull();
	});
});

describe("property: 10,000 random seeds, N in [1, 1000]", () => {
	it("reserve never goes below 0; fixed cost succeeds exactly min(N, 100) times", () => {
		const meta = mulberry32(0x5eed);
		const modes: CostMode[] = ["fixed", "variable"];
		for (let i = 0; i < 10_000; i++) {
			const seed = Math.floor(meta() * 2 ** 32);
			const n = intBetween(meta, 1, 1000);
			const costMode = modes[i % 2] as CostMode;
			// Random timing too: the invariant can't depend on the burst landing before the first charge.
			const lo = intBetween(meta, 1, 800);
			const latencyMs = [lo, lo + intBetween(meta, 0, 1500)] as const;
			const arrivalWindowMs = intBetween(meta, 1, 3000);
			const run = simulate({ seed, n, costMode, latencyMs, arrivalWindowMs });
			const r = run.summary.reserve;
			let reserved = 0;
			for (const e of run.trace as TraceEvent[]) {
				if (e.lane !== "reserve") continue;
				if (e.balanceAfter < 0) throw new Error(`seed ${seed} n ${n}: available < 0`);
				if (e.kind === "reserve") reserved += e.amount;
				if (e.kind === "settle") reserved -= run.requests[e.reqId]?.bound ?? 0;
				if (reserved < 0) throw new Error(`seed ${seed} n ${n}: reserved < 0`);
			}
			if (r.minBalance < 0 || r.overspent !== 0) throw new Error(`seed ${seed} n ${n}: overspent`);
			if (r.succeeded + r.refused !== n) throw new Error(`seed ${seed} n ${n}: lost requests`);
			if (costMode === "fixed" && r.succeeded !== Math.min(n, 100)) {
				throw new Error(`seed ${seed} n ${n}: ${r.succeeded} succeeded, not ${Math.min(n, 100)}`);
			}
		}
	}, 60_000);
});

describe("speed", () => {
	it("simulates and hashes N 1,000 in under 5 ms", () => {
		for (let i = 0; i < 20; i++) traceHash(simulate({ seed: i, n: 1000 })); // warm up the JIT
		const times: number[] = [];
		for (let i = 0; i < 25; i++) {
			const t0 = performance.now();
			traceHash(simulate({ seed: 1000 + i, n: 1000, costMode: i % 2 ? "variable" : "fixed" }));
			times.push(performance.now() - t0);
		}
		times.sort((a, b) => a - b);
		const median = times[Math.floor(times.length / 2)] ?? 0;
		expect(median).toBeLessThan(5);
	});
});

describe("demo URL state", () => {
	it("round-trips and clamps", async () => {
		const { parseDemoParams, demoQuery, newSeed, DEMO_DEFAULTS } = await import(
			"../../src/lib/sim/url"
		);
		expect(parseDemoParams("")).toEqual(DEMO_DEFAULTS);
		expect(parseDemoParams("?n=500&seed=42&cost=fixed")).toEqual({
			n: 500,
			seed: 42,
			cost: "fixed",
		});
		expect(parseDemoParams("?n=7&seed=-3&cost=variable")).toEqual({
			n: 50,
			seed: 0,
			cost: "variable",
		});
		expect(parseDemoParams("?n=5000&seed=1e9&cost=x")).toEqual({
			n: 1000,
			seed: 42,
			cost: "fixed",
		});
		const p = { n: 320, seed: 77, cost: "variable" as const };
		expect(parseDemoParams(demoQuery(p))).toEqual(p);
		expect(demoQuery(p)).toBe("?n=320&seed=77&cost=variable");
		expect(newSeed(() => 0.5, 42)).not.toBe(42);
		expect(newSeed(() => 0, 0)).toBe(1);
	});
});
