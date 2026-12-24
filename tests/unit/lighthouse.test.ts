import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
	crawlableException,
	effectiveConfig,
	isPagesPreview,
	summaryTable,
} from "../../scripts/lighthouse.ts";

const rc = JSON.parse(readFileSync("lighthouserc.json", "utf8"));
const PROD = "https://kiranrv.pages.dev";
const PREVIEW = "https://3f2a1b9c.kiranrv.pages.dev";

describe("lighthouse config", () => {
	it("lists six URLs on the production origin", () => {
		expect(rc.ci.collect.url).toHaveLength(6);
		for (const u of rc.ci.collect.url) expect(new URL(u).origin).toBe(PROD);
	});

	it("tells Cloudflare preview hosts from production", () => {
		expect(isPagesPreview(PREVIEW)).toBe(true);
		expect(isPagesPreview("https://s15-hardening.kiranrv.pages.dev/")).toBe(true);
		expect(isPagesPreview(PROD)).toBe(false);
		expect(isPagesPreview("https://kiranrv.dev")).toBe(false);
	});

	it("excepts is-crawlable before launch and on previews, and nowhere else", () => {
		expect(crawlableException(PROD, false)).toMatch(/site\.launched/);
		expect(crawlableException(PREVIEW, true)).toMatch(/preview/);
		expect(crawlableException(PROD, true)).toBeNull();
	});

	it("moves the URLs onto the origin and switches only SEO's crawlability off", () => {
		const { config, reason } = effectiveConfig(rc, PREVIEW, true);
		expect(reason).toBeTruthy();
		expect(config.ci.collect.url[1]).toBe(`${PREVIEW}/demo/overspend/`);
		const all = config.ci.assert.assertMatrix[0]?.assertions ?? {};
		expect(all["is-crawlable"]).toBe("off");
		expect(all["categories:seo"]).toBe("off");
		// Every other SEO audit keeps its own assertion.
		for (const id of ["document-title", "meta-description", "canonical", "robots-txt"]) {
			expect(all[id]).toEqual(["error", { minScore: 1, aggregationMethod: "median" }]);
		}
		// The source file is untouched.
		expect(rc.ci.assert.assertMatrix[0].assertions["is-crawlable"][0]).toBe("error");
	});

	it("enforces the full SEO category on the launched production origin", () => {
		const { config, reason } = effectiveConfig(rc, PROD, true);
		expect(reason).toBeNull();
		expect(config.ci.assert.assertMatrix[0]?.assertions["categories:seo"]).toEqual([
			"error",
			{ minScore: 1, aggregationMethod: "median" },
		]);
	});

	it("holds the plan §13 budgets", () => {
		const m = rc.ci.assert.assertMatrix as {
			matchingUrlPattern: string;
			assertions: Record<string, [string, Record<string, number>]>;
		}[];
		const budget = (path: string, id: string) =>
			m
				.filter((e) => new RegExp(e.matchingUrlPattern).test(`${PROD}${path}`))
				.map((e) => e.assertions[id]?.[1]?.maxNumericValue)
				.filter((v) => v !== undefined);
		expect(budget("/", "largest-contentful-paint")).toEqual([1500]);
		expect(budget("/", "resource-summary:script:size")).toEqual([150 * 1024]);
		expect(budget("/demo/overspend/", "largest-contentful-paint")).toEqual([2000]);
		expect(budget("/demo/overspend/", "resource-summary:script:size")).toEqual([120 * 1024]);
		expect(budget("/cv/", "resource-summary:script:size")).toEqual([50 * 1024]);
		expect(budget("/notes/", "resource-summary:script:size")).toEqual([50 * 1024]);
		expect(budget("/work/llm-gateway-billing/", "cumulative-layout-shift")).toEqual([0.05]);
	});

	it("summarises the median of each URL's runs", () => {
		const lhr = (perf: number, lcp: number) => ({
			categories: {
				performance: { score: perf },
				accessibility: { score: 1 },
				"best-practices": { score: 1 },
				seo: { score: 0.66 },
			},
			audits: {
				"largest-contentful-paint": { numericValue: lcp },
				"cumulative-layout-shift": { numericValue: 0 },
				"resource-summary": {
					details: { items: [{ resourceType: "script", transferSize: 2048 }] },
				},
			},
		});
		const table = summaryTable([
			{ url: `${PROD}/`, lhr: lhr(0.9, 1200) },
			{ url: `${PROD}/`, lhr: lhr(1, 1000) },
			{ url: `${PROD}/`, lhr: lhr(0.98, 1100) },
		]);
		expect(table).toContain("| / | 0.98 | 1.00 | 1.00 | 0.66 | 1.10 s | 0.000 | 2.0 KB |");
	});
});
