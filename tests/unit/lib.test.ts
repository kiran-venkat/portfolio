import { describe, expect, it } from "vitest";
import { site } from "../../src/data/site";
import { fact, sourceLabel, splitDisplay } from "../../src/lib/facts";
import { isUnlisted, withRef } from "../../src/lib/links";
import { simulateCycle, snapshotAt } from "../../src/lib/sim";
import { withFacts } from "../../src/lib/text";

describe("withRef", () => {
	it("adds ?ref= and keeps the hash and other params", () => {
		expect(withRef("/cv", "acme-li")).toBe("/cv?ref=acme-li");
		expect(withRef("/work/x?a=1#demo", "acme")).toBe("/work/x?a=1&ref=acme#demo");
		expect(withRef("https://example.com/?ref=old", "new")).toBe("https://example.com/?ref=new");
	});
	it("leaves links alone without a ref, and never touches mailto:", () => {
		expect(withRef("/cv", undefined)).toBe("/cv");
		expect(withRef("mailto:a@b.c", "acme")).toBe("mailto:a@b.c");
	});
});

describe("isUnlisted", () => {
	it("covers the v2 /for/ prefix and the kitchen sink", () => {
		expect(isUnlisted("/for/example-co/", site)).toBe(true);
		expect(isUnlisted("/kitchen-sink", site)).toBe(true);
		expect(isUnlisted("/kitchen-sink/", site)).toBe(true);
		expect(isUnlisted("/proto/a/", site)).toBe(true);
		expect(isUnlisted("/work/sparrowpay/", site)).toBe(false);
		expect(isUnlisted("/", site)).toBe(false);
	});
});

describe("facts helper", () => {
	it("throws on an unknown id", () => {
		expect(() => fact("fake-id")).toThrow(/Unknown fact id/);
	});
	it("labels sources", () => {
		expect(sourceLabel(fact("sp-subs"))).toBe("LinkedIn");
		expect(sourceLabel(fact("rag-test"))).toBe("voice-agent@9759a89 · rag.md#L11");
	});
	it("splits rollable displays only", () => {
		expect(splitDisplay("775K+")).toEqual({ prefix: "", value: 775, suffix: "K+", decimals: 0 });
		expect(splitDisplay("1,069")?.value).toBe(1069);
		expect(splitDisplay("500 → 100")).toBeNull();
	});
	it("replaces {fact:id} tokens", () => {
		expect(withFacts("for {fact:sp-products}").text).toBe("for 4 products");
	});
});

describe("hero simulator", () => {
	it("never lets the balance go below zero (500 seeds)", () => {
		for (let seed = 1; seed <= 500; seed++) {
			const c = simulateCycle(seed);
			for (const e of c.events) expect(e.available).toBeGreaterThanOrEqual(0);
		}
	});
	it("has a poster frame with all three states", () => {
		const c = simulateCycle(42);
		const s = snapshotAt(c, c.posterT, 8);
		expect(s.refusedCount).toBeGreaterThanOrEqual(3);
		expect(s.heldCount).toBeGreaterThanOrEqual(3);
		expect(s.settledCount).toBeGreaterThanOrEqual(5);
	});
});

describe("site", () => {
	it("stays noindex until the S8 release flips it", () => {
		expect(site.launched).toBe(false);
	});
	it("keeps the plan §4 headline", () => {
		expect(site.headline).toBe(
			"Backend & full stack engineer: payments, billing and AI infrastructure that stay correct at scale.",
		);
	});
});
