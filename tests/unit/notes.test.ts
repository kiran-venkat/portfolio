import { describe, expect, it } from "vitest";
import { NOTE_ORDER } from "../../src/data/notes";
import { parseBenchClaim, reserveBench } from "../../src/lib/charts/reserve-bench";
import { parseHybrid, parseRerank, retrievalDeltas } from "../../src/lib/charts/retrieval-deltas";
import { voiceWaterfall } from "../../src/lib/charts/voice-waterfall";
import { fact } from "../../src/lib/facts";

describe("reserve-bench (gw-bench-table)", () => {
	it("parses every column of the claim with one value per worker level", () => {
		const t = parseBenchClaim(fact("gw-bench-table").claim);
		expect(t.workers.length).toBeGreaterThan(1);
		for (const col of [t.pgP50, t.redisP50, t.pgPairs, t.redisPairs]) {
			expect(col).toHaveLength(t.workers.length);
			for (const v of col) expect(v).toBeGreaterThan(0);
		}
		// Worker counts ascend; Postgres latency grows with them.
		expect([...t.workers].sort((a, b) => a - b)).toEqual(t.workers);
		expect(t.pgP50.at(-1)).toBeGreaterThan(t.pgP50[0] ?? Number.POSITIVE_INFINITY);
	});
	it("computes the prose ratios the ADR states (about 13× single-threaded, over 100× at the top)", () => {
		const { prose } = reserveBench();
		expect(prose.ratioAtMin).toBe(13);
		expect(prose.ratioAtMaxFloor).toBeGreaterThanOrEqual(100);
		expect(prose.ratioAtMaxFloor % 100).toBe(0);
	});
	it("fails loudly when the claim changes shape", () => {
		expect(() => parseBenchClaim("Postgres was fast.")).toThrow(/gw-bench-table/);
	});
});

describe("retrieval-deltas (rag-hybrid, rag-rerank)", () => {
	it("parses Unicode minus signs and keeps each interval around its estimate", () => {
		const h = parseHybrid(fact("rag-hybrid").claim);
		const r = parseRerank(fact("rag-rerank").claim);
		for (const d of [h, r]) {
			expect(d.lo).toBeLessThan(d.delta);
			expect(d.hi).toBeGreaterThan(d.delta);
		}
		expect(h.delta).toBeLessThan(0);
		// The paired difference matches the two means in the same claim.
		expect(h.hybrid - h.vector).toBeCloseTo(h.delta, 3);
	});
	it("labels hybrid as worse and the reranker as no measurable change", () => {
		const { rows } = retrievalDeltas();
		expect(rows[0]?.outcome).toMatch(/^Worse/);
		expect(rows[1]?.outcome).toMatch(/^No measurable change/);
	});
	it("fails loudly when a claim changes shape", () => {
		expect(() => parseHybrid("Hybrid lost.")).toThrow(/rag-hybrid/);
		expect(() => parseRerank("No gain.")).toThrow(/rag-rerank/);
	});
});

describe("grader-audit waterfall reused by the note", () => {
	it("moves both ways: at least one step up and one step down", () => {
		const { rows } = voiceWaterfall();
		expect(rows.some((r) => r.kind === "up")).toBe(true);
		expect(rows.some((r) => r.kind === "down")).toBe(true);
	});
});

describe("note order", () => {
	it("lists the four plan §9 slugs once each", () => {
		expect(new Set(NOTE_ORDER).size).toBe(4);
		expect(NOTE_ORDER).toContain("reserve-in-postgres-not-redis");
	});
});
