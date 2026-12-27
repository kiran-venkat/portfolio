/** S15 hardening: guards for the follow-ups (headers, PGlite output, figures, audit reveal, RSS). */
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "./fixtures";

const NOTES = [
	"/notes/reserve-in-postgres-not-redis/",
	"/notes/store-before-ack/",
	"/notes/auditing-the-eval-grader/",
	"/notes/when-hybrid-search-lost/",
];

test("note pages link the RSS feed in their head", async ({ page }) => {
	for (const route of NOTES) {
		await page.goto(route);
		await expect(
			page.locator('head link[rel="alternate"][type="application/rss+xml"]'),
		).toHaveAttribute("href", "/rss.xml");
	}
});

test("dist/_headers: WebAssembly only on the demo and its worker, each detaching the site CSP", () => {
	const text = readFileSync("dist/_headers", "utf8");
	const rules = new Map<string, string[]>();
	let path = "";
	for (const line of text.split("\n")) {
		if (/^\S/.test(line) && !line.startsWith("#")) {
			path = line.trim();
			rules.set(path, []);
		} else if (/^\s+\S/.test(line)) rules.get(path)?.push(line.trim());
	}
	const csp = (p: string) => rules.get(p)?.filter((l) => l.startsWith("Content-Security-Policy:"));
	expect(csp("/*")).toHaveLength(1);
	expect(csp("/*")?.[0]).not.toContain("wasm-unsafe-eval");
	expect(csp("/*")?.[0]).not.toMatch(/script-src[^;]*'unsafe-inline'/);
	for (const p of ["/demo/*", "/_astro/pglite.worker-*"]) {
		expect(rules.get(p)?.[0], p).toBe("! Content-Security-Policy");
		expect(csp(p), p).toHaveLength(1);
		// The same policy as the site's, plus 'wasm-unsafe-eval' in script-src.
		expect(csp(p)?.[0], p).toBe(
			csp("/*")?.[0]?.replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'"),
		);
	}
	expect(rules.get("/*")).toContain(
		"Strict-Transport-Security: max-age=31536000; includeSubDomains",
	);
	expect(rules.get("/_astro/*")).toContain("Cache-Control: public, max-age=31536000, immutable");
	expect(rules.get("/for/*")).toContain("X-Robots-Tag: noindex, nofollow");
	// The worker rule matches the worker the build emitted.
	expect(readdirSync("dist/_astro").some((f) => /^pglite\.worker-.*\.js$/.test(f))).toBe(true);
	expect(text).not.toMatch(/__[A-Z_]+__/);
});

test("PGlite: dist ships the gzip filesystem bundle, not the raw 6 MB .data file", () => {
	const files = readdirSync("dist/_astro");
	expect(files.filter((f) => /^pglite.*\.data$/.test(f))).toEqual([]);
	expect(files.some((f) => /^pglite\.data\..*\.gz$/.test(f))).toBe(true);
});

test("390 px: dense figures keep their width and scroll inside a focusable region", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	for (const route of ["/work/sparrowpay/", "/notes/store-before-ack/", ...NOTES.slice(2)]) {
		await page.goto(route);
		const figs = await page.evaluate(() =>
			[...document.querySelectorAll<HTMLElement>(".fig-scroll")].map((el) => ({
				min: Number.parseFloat(getComputedStyle(el).getPropertyValue("--fig-min")),
				svg: el.querySelector("svg")?.getBoundingClientRect().width ?? 0,
				scrolls: el.scrollWidth > el.clientWidth,
				tabIndex: el.tabIndex,
				label: el.getAttribute("aria-label") ?? "",
			})),
		);
		expect(figs.length, route).toBeGreaterThan(0);
		for (const f of figs) {
			expect(f.svg, route).toBeGreaterThanOrEqual(f.min - 0.5);
			expect(f.scrolls, route).toBe(true);
			expect(f.tabIndex, route).toBe(0);
			expect(f.label, route).toMatch(/scrolls sideways/);
		}
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - window.innerWidth,
		);
		expect(overflow, route).toBeLessThanOrEqual(0);
	}
});

test("home audit report: the reveal never paints text at partial opacity", async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto("/");
	const audit = page.locator("[data-audit]");
	await expect(audit).toHaveClass(/is-armed/);
	// The lowest effective opacity (own × ancestors') of any element with text in the block.
	const minOpacity = () =>
		page.evaluate(() => {
			const root = document.querySelector("[data-audit]");
			let min = 1;
			for (const el of root?.querySelectorAll("*") ?? []) {
				if (!el.textContent?.trim()) continue;
				let o = 1;
				for (let n: Element | null = el; n; n = n.parentElement) {
					o *= Number.parseFloat(getComputedStyle(n).opacity);
				}
				min = Math.min(min, o);
			}
			return min;
		});
	expect(await minOpacity()).toBe(1);
	await audit.scrollIntoViewIfNeeded();
	await expect(audit).toHaveClass(/is-in/);
	for (let t = 0; t < 2400; t += 150) {
		expect(await minOpacity(), `at ~${t} ms`).toBe(1);
		await page.waitForTimeout(150);
	}
	await expect(page.locator(".aud-fail")).toBeInViewport();
});

test("voice case study: the audit report with Schedule 1 attached, rendered once", async ({
	page,
}) => {
	await page.goto("/work/voice-agent-evals-rag/");
	await expect(page.locator("[data-audit]")).toHaveCount(1);
	await expect(page.locator("#results ~ * [data-audit], #results ~ [data-audit]")).toHaveCount(1);
	await expect(page.locator(".aud-sched")).toHaveCount(1);
	const sched = page.locator("[data-audit] figure.aud-sched");
	await expect(sched).toHaveCount(1);
	await expect(sched.getByRole("heading", { name: "The auditor’s adjustments" })).toBeVisible();
	await expect(sched.locator("tbody tr")).toHaveCount(7);
	await expect(sched.locator(".k-restated td.num")).toHaveText("72.4");
	await expect(page.locator("[data-audit]")).toHaveAttribute(
		"data-facts",
		"va-weekday va-waterfall va-audit va-evalset",
	);
});
