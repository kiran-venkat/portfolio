import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { homeCopy, pageCopy } from "../../src/data/og";
import { site } from "../../src/data/site";
import { TOKENS } from "../../src/lib/og/Card";
import { collectionRoutes, entryCard, fromCopy, staticPageRoutes } from "../../src/lib/og/content";
import { cardPng } from "../../src/lib/og/render";
import {
	cardKey,
	cardPath,
	fitFigure,
	fitTitle,
	normalizeRoute,
	pageFileToRoute,
} from "../../src/lib/og/routes";

describe("OG routes", () => {
	it("normalises paths and maps them to card keys and paths", () => {
		expect(normalizeRoute("/work/x")).toBe("/work/x/");
		expect(normalizeRoute("/work/x/index.html")).toBe("/work/x/");
		expect(normalizeRoute("/404.html")).toBe("/404/");
		expect(normalizeRoute("cv?ref=a#top")).toBe("/cv/");
		expect(cardKey("/")).toBe("index");
		expect(cardKey("/work/sparrowpay/")).toBe("work/sparrowpay");
		expect(cardPath("work/sparrowpay")).toBe("/og/work/sparrowpay.png");
	});

	it("finds static pages and skips dynamic routes, endpoints, error and internal pages", () => {
		const internal = ["/kitchen-sink"];
		expect(pageFileToRoute("index.astro", internal)).toBe("/");
		expect(pageFileToRoute("cv.astro", internal)).toBe("/cv/");
		expect(pageFileToRoute("notes/index.astro", internal)).toBe("/notes/");
		expect(pageFileToRoute("demo/overspend.astro", internal)).toBe("/demo/overspend/");
		expect(pageFileToRoute("work/[slug].astro", internal)).toBeNull();
		expect(pageFileToRoute("og/[...slug].png.ts", internal)).toBeNull();
		expect(pageFileToRoute("rss.xml.ts", internal)).toBeNull();
		expect(pageFileToRoute("404.astro", internal)).toBeNull();
		expect(pageFileToRoute("_draft.astro", internal)).toBeNull();
		expect(pageFileToRoute("kitchen-sink.astro", internal)).toBeNull();
	});

	it("reads the real src/pages", () => {
		const routes = staticPageRoutes();
		expect(routes).toContain("/");
		expect(routes).toContain("/cv/");
		expect(routes.some((r) => r.includes("kitchen") || r.includes("404") || r.includes("["))).toBe(
			false,
		);
	});

	it("sizes titles and figures to their boxes", () => {
		expect(fitTitle("Short.", { width: 636, height: 330 })).toBe(80);
		const long = fitTitle("x ".repeat(80), { width: 636, height: 330 });
		expect(long).toBeLessThan(64);
		expect(fitFigure("0", 256, 92)).toBe(92);
		expect(fitFigure("81% → 72%", 256, 92)).toBeLessThanOrEqual(Math.floor(256 / (9 * 0.6)));
	});
});

describe("OG card content", () => {
	it("home uses the plan §4 headline, split into kicker, title and accent, and the proof strip", () => {
		const home = fromCopy("index", "/", homeCopy);
		expect([home.kicker, home.title, home.accent].join(" ")).toBe(site.headline);
		expect(home.proofs.map((p) => p.factId)).toEqual([
			"sp-subs",
			"sp-events",
			"gw-500-100",
			"va-audit",
		]);
		expect(home.alt).toContain(site.headline);
	});

	it("has copy for the Day-2 pages before they land", () => {
		expect(pageCopy["/demo/overspend/"]?.proofs[0]?.factId).toBe("gw-500-100");
		expect(pageCopy["/notes/"]).toBeDefined();
		expect(pageCopy["/cv/"]).toBeDefined();
	});

	it("builds a work card from frontmatter: without key numbers, the lead is heroFacts[0]", () => {
		const c = entryCard("work", "llm-gateway-billing", {
			title: "Prepaid credits.",
			project: "The LLM gateway billing engine",
			publicSource: "https://github.com/kiran-venkat/llm-gateway",
			repoSha: "02fd9a7279dd678728cc3f7a689c03662213c935",
			heroFacts: ["gw-mixed", "gw-500-100", "gw-tests"],
		});
		expect(c.key).toBe("work/llm-gateway-billing");
		expect(c.route).toBe("/work/llm-gateway-billing/");
		expect(c.doc).toBe("Case study");
		expect(c.meta).toEqual([
			{ label: "Project", value: "The LLM gateway billing engine" },
			{ label: "Source", value: "github.com/kiran-venkat/llm-gateway@02fd9a7" },
		]);
		expect(c.proofs[0]).toMatchObject({ factId: "gw-mixed", figure: "0" });
	});

	it("a work card leads with the first key number, its plain label and a resolved title", () => {
		const c = entryCard("work", "sparrowpay", {
			title: "SparrowPay: billing for {fact:sp-products number} SaaS products",
			project: "SparrowPay",
			publicSource: "linkedin",
			heroFacts: ["sp-wallets", "sp-subs", "sp-events"],
			atAGlance: { keyNumbers: [{ id: "gw-mixed", label: "overspends" }, { id: "sp-subs" }] },
		});
		expect(c.title).toBe("SparrowPay: billing for 4 SaaS products");
		expect(c.proofHeading).toBe("Key numbers");
		expect(c.proofs[0]).toMatchObject({ factId: "gw-mixed", figure: "0", label: "overspends" });
	});

	it("builds a note card, and falls back to the summary when there is no fact", () => {
		const n = entryCard(
			"notes",
			"store-before-ack",
			{
				title: "Store before ack",
				date: new Date("2026-12-24T00:00:00Z"),
				summary: "Why the webhook inbox writes first.",
				relatedWork: "sparrowpay",
				facts: [],
			},
			{ sparrowpay: "SparrowPay" },
		);
		expect(n.route).toBe("/notes/store-before-ack/");
		expect(n.meta).toEqual([
			{ label: "Dated", value: "24 December 2026" },
			{ label: "From", value: "SparrowPay" },
		]);
		expect(n.proofs[0]).toEqual({ figure: "", label: "Why the webhook inbox writes first." });
	});

	it("gives v2 company pages a card with no code change (plan §10 schema)", () => {
		expect(collectionRoutes.companies?.prefix).toBe("/for/");
		const c = entryCard("companies", "example-co", {
			company: "Example Co",
			role: "Backend Engineer",
			headline: "How I'd approach usage billing at Example Co",
			highlights: ["gw-500-100", "sp-wallets"],
		});
		expect(c.key).toBe("for/example-co");
		expect(c.doc).toBe("Prepared for Example Co");
		expect(c.meta).toEqual([{ label: "Role", value: "Backend Engineer" }]);
		expect(c.proofHeading).toBe("Already built");
		expect(c.title).toBe("How I'd approach usage billing at Example Co");
		expect(c.proofs[0]?.factId).toBe("gw-500-100");
	});

	it("never uses the dropped positioning line", () => {
		const all = [homeCopy, ...Object.values(pageCopy)];
		expect(JSON.stringify(all).toLowerCase()).not.toContain("now for ai");
	});

	it("uses the light paper tokens", () => {
		const css = readFileSync("src/styles/tokens.css", "utf8");
		for (const [name, value] of Object.entries({
			bg: TOKENS.bg,
			paper: TOKENS.paper,
			ink: TOKENS.ink,
			"ink-2": TOKENS.ink2,
			"ink-3": TOKENS.ink3,
			accent: TOKENS.accent,
			credit: TOKENS.credit,
		})) {
			expect(css).toContain(`--${name}: ${value};`);
		}
	});
});

describe("OG render", () => {
	it("renders a 1200 × 630 PNG with the site fonts", async () => {
		const png = await cardPng(fromCopy("index", "/", homeCopy), "kiranrv.pages.dev");
		const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
		expect([...png.subarray(1, 4)].map((b) => String.fromCharCode(b)).join("")).toBe("PNG");
		expect(view.getUint32(16)).toBe(1200);
		expect(view.getUint32(20)).toBe(630);
	});
});
