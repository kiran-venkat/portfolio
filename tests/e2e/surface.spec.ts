/**
 * Surface-language gate (rework plan §3 rule 6) for the case studies: the first screen (the h1,
 * At a glance and The story in short) carries none of the banned statement words or surface jargon
 * in src/data/surface-language.ts. The depth below "How it works, in detail" may use both.
 * The home page gate (R2) reads the same lists.
 */
import { surfaceViolations } from "../../src/data/surface-language";
import { expect, test } from "./fixtures";

const WORK = [
	{
		route: "/work/sparrowpay/",
		h1: "SparrowPay: billing for 4 SaaS products, from Stripe webhooks to a React billing SDK",
	},
	{
		route: "/work/llm-gateway-billing/",
		h1: "An LLM gateway that bills AI usage without letting anyone overspend",
	},
	{
		route: "/work/voice-agent-evals-rag/",
		h1: "A voice AI receptionist that answers calls and books appointments, and the evals that keep it honest",
	},
];

const LABELS = [
	"What it is",
	"My role",
	"What I did",
	"Why it mattered",
	"Key numbers",
	"Stack",
	"Links",
];

for (const { route, h1 } of WORK) {
	test(`${route}: plain opener in order, and no surface jargon on the first screen`, async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.goto(route);
		await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
		const glance = page.locator("section.ag");
		await expect(glance.getByRole("heading", { level: 2 })).toHaveText("At a glance");
		await expect(glance.locator("dt")).toHaveText(LABELS);
		await expect(glance.locator(".ag-did li")).toHaveCount(3);
		const keys = glance.locator(".kn-row");
		expect(await keys.count()).toBeGreaterThanOrEqual(2);
		// Every key number is a fact with a plain label and a source mark.
		for (const row of await keys.all()) {
			await expect(row.locator("[data-fact] .fact-label")).not.toBeEmpty();
			await expect(row.locator(".sm-ref a")).toHaveAttribute("href", /^#src-/);
		}
		await expect(page.locator("section.story h2")).toHaveText("The story in short");
		await expect(page.locator("#detail-title")).toHaveText("How it works, in detail");

		// Order: h1 → At a glance → story → divider → body.
		const order = await page.evaluate(() =>
			["h1", "section.ag", "section.story", "#detail-title", ".iv-body h2"].map(
				(s) => document.querySelector(s)?.getBoundingClientRect().top ?? -1,
			),
		);
		expect(order.every((y) => y >= 0)).toBe(true);
		expect([...order].sort((a, b) => a - b)).toEqual(order);

		// The first screen's visible text (hidden margin notes are not on screen).
		// innerText: the visible text only (margin notes are hidden here).
		const parts = await Promise.all(
			["h1", "section.ag", "section.story"].map((sel) => page.locator(sel).innerText()),
		);
		const text = parts.join("\n").trim();
		expect(text.length).toBeGreaterThan(400);
		expect(surfaceViolations(text), `banned surface words on ${route}`).toEqual([]);
		// No old statement copy left in the case-study header either.
		const header = await page.locator(".iv-top").innerText();
		expect(surfaceViolations(header)).toEqual([]);
	});

	test(`${route} at 390 px: the first screen shows the h1 and the start of At a glance`, async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(route);
		const m = await page.evaluate(() => {
			const r = (s: string) => document.querySelector(s)?.getBoundingClientRect();
			return {
				h1: r("h1")?.bottom ?? Number.POSITIVE_INFINITY,
				glance: r("section.ag .ag-what dd")?.top ?? Number.POSITIVE_INFINITY,
				vh: innerHeight,
			};
		});
		expect(m.h1).toBeLessThanOrEqual(m.vh);
		// The "What it is" answer starts on screen, with at least a line of it showing.
		expect(m.glance + 24).toBeLessThanOrEqual(m.vh);
	});
}

test("the gateway's gw-mixed key number reads plainly; its claim stays the fact's own", async ({
	page,
}) => {
	await page.goto("/work/llm-gateway-billing/");
	const row = page.locator('.kn-row:has([data-fact="gw-mixed"])');
	await expect(row.locator(".fact-label")).toHaveText(
		"overspends in 20 runs of 1,000 concurrent requests",
	);
	await expect(page.locator("#src-gw-mixed")).toContainText("invariant violations");
});
