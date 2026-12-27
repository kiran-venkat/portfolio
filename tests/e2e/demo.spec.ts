import type { Page } from "@playwright/test";
import { simulate, traceHash } from "../../src/lib/sim/overspend";
import { expect, hermeticContext, test } from "./fixtures";

const DEMO = "/demo/overspend/";
const SUMMARY_42_500 =
	"Naive: 500 succeeded, balance −400. Reserve: 100 succeeded, 400 refused, balance 0.";

async function ready(page: Page, url = DEMO) {
	await page.goto(url);
	// The island hydrates when visible; the live statement above it can push it below the fold.
	await page.locator(".od").scrollIntoViewIfNeeded();
	await expect(page.locator(".od")).toHaveAttribute("data-hydrated", "true");
}

const count = (page: Page, lane: "naive" | "reserve", name: string) =>
	page.locator(`.od-${lane} [data-od="${name}"]`);

test.describe("overspend demo", () => {
	test("seed 42 / N 500: the summary counts, balances and replay ID", async ({ page }) => {
		await ready(page, `${DEMO}?n=500&seed=42&cost=fixed`);
		await page.locator("#od-speed").fill("4");
		await page.getByRole("button", { name: /Fire 500 requests/ }).click();
		await expect(page.locator(".od-summary")).toHaveText(SUMMARY_42_500, { timeout: 15_000 });
		await expect(count(page, "naive", "succeeded")).toHaveText("500");
		await expect(count(page, "naive", "overspent")).toHaveText("400");
		await expect(count(page, "naive", "balance")).toHaveText("−400.00");
		await expect(count(page, "reserve", "succeeded")).toHaveText("100");
		await expect(count(page, "reserve", "refused")).toHaveText("400");
		await expect(count(page, "reserve", "balance")).toHaveText("0.00");
		await expect(page.locator(".od-naive .od-final .stamp")).toHaveText(/overdrawn/i);
		await expect(page.locator(".od-reserve .od-final .stamp")).toHaveText(/balanced/i);
		const hash = traceHash(simulate({ seed: 42, n: 500 }));
		await expect(page.getByTestId("replay-id")).toHaveText(hash);
		// The canvas carries a text alternative for the final state.
		await expect(page.locator(".od-reserve canvas")).toHaveAttribute(
			"aria-label",
			/100 paid, 400 refused\. Balance 0\.00/,
		);
	});

	test("the URL carries the state, and the replay ID is the trace hash", async ({ page }) => {
		await ready(page, `${DEMO}?n=200&seed=7&cost=variable`);
		await expect(page.locator("#od-n")).toHaveValue("200");
		await expect(page.locator("#od-seed")).toHaveValue("7");
		await expect(page.getByRole("radio", { name: /varies/ })).toBeChecked();
		await expect(page.getByTestId("replay-id")).toHaveText(
			traceHash(simulate({ seed: 7, n: 200, costMode: "variable" })),
		);
		await page.locator("#od-n").fill("300");
		await page.locator("#od-seed").fill("1234");
		await page.getByRole("radio", { name: /1 credit each/ }).check();
		await expect(page).toHaveURL(/\?n=300&seed=1234&cost=fixed$/);
		await expect(page.getByTestId("replay-id")).toHaveText(
			traceHash(simulate({ seed: 1234, n: 300 })),
		);
		await page.reload();
		await expect(page.locator(".od")).toHaveAttribute("data-hydrated", "true");
		await expect(page.locator("#od-n")).toHaveValue("300");
		await expect(page.getByTestId("replay-id")).toHaveText(
			traceHash(simulate({ seed: 1234, n: 300 })),
		);
	});

	test("a bad URL falls back to valid values", async ({ page }) => {
		await ready(page, `${DEMO}?n=99999&seed=abc&cost=free`);
		await expect(page.locator("#od-n")).toHaveValue("1000");
		await expect(page.locator("#od-seed")).toHaveValue("42");
		await expect(page).toHaveURL(/\?n=1000&seed=42&cost=fixed$/);
	});

	test("keyboard only: Tab to Fire, Enter, then the shortcuts", async ({ page }) => {
		await ready(page, `${DEMO}?n=100&seed=3&cost=fixed`);
		let onFire = false;
		for (let i = 0; i < 30 && !onFire; i++) {
			await page.keyboard.press("Tab");
			onFire = await page.evaluate(
				() => document.activeElement?.classList.contains("od-fire") ?? false,
			);
		}
		expect(onFire).toBe(true);
		await page.keyboard.press("Enter");
		await expect(page.locator(".od-summary")).toContainText("Reserve: 100 succeeded, 0 refused", {
			timeout: 15_000,
		});
		// Shortcuts act when focus is outside a field: move focus to the page body.
		await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
		await page.keyboard.press("ArrowRight");
		await expect(page.locator(".od-clock")).toContainText("event 1 of");
		await page.keyboard.press("ArrowRight");
		await expect(page.locator(".od-clock")).toContainText("event 2 of");
		await page.keyboard.press("Space");
		await expect(page.locator(".od")).toHaveAttribute("data-status", /playing|done/);
		await page.keyboard.press("Space");
		await page.keyboard.press("r");
		await expect(page.locator(".od-summary")).toContainText("Reserve: 100 succeeded", {
			timeout: 15_000,
		});
		// Settings by keyboard: focus the N slider and step it.
		await page.locator("#od-n").focus();
		await page.keyboard.press("ArrowRight");
		await expect(page.locator("#od-n")).toHaveValue("110");
	});

	test("reduced motion jumps to the final state, and Step still works", async ({ page }) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await ready(page, `${DEMO}?n=500&seed=42&cost=fixed`);
		await page.getByRole("button", { name: /Fire 500 requests/ }).click();
		await expect(page.locator(".od-summary")).toHaveText(SUMMARY_42_500, { timeout: 1_000 });
		await expect(page.locator(".od-clock")).toContainText("event 1,600 of 1,600");
		await page.getByRole("button", { name: "Step" }).click();
		await expect(page.locator(".od-clock")).toContainText("event 1 of 1,600");
	});

	test("390 px: stacked, the reserve ledger first, no sideways scroll", async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await ready(page);
		const reserve = await page.locator(".od-reserve").boundingBox();
		const naive = await page.locator(".od-naive").boundingBox();
		expect(reserve && naive && reserve.y < naive.y).toBe(true);
		expect(Math.abs((reserve?.x ?? 0) - (naive?.x ?? 1))).toBeLessThan(2);
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - window.innerWidth,
		);
		expect(overflow).toBeLessThanOrEqual(0);
		for (const b of await page.locator(".od button:visible").all()) {
			const box = await b.boundingBox();
			expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
		}
	});

	test("the event table and the JSON download", async ({ page }) => {
		await ready(page, `${DEMO}?n=500&seed=42&cost=fixed`);
		await page.getByText(/The run as a table/).click();
		await expect(page.locator(".od-trace tbody tr")).toHaveCount(50);
		const [download] = await Promise.all([
			page.waitForEvent("download"),
			page.getByRole("button", { name: /Download the full trace/ }).click(),
		]);
		expect(download.suggestedFilename()).toBe(
			`overspend-seed42-n500-fixed-${traceHash(simulate({ seed: 42, n: 500 }))}.json`,
		);
		const path = await download.path();
		const { readFileSync } = await import("node:fs");
		const json = JSON.parse(readFileSync(path, "utf8"));
		expect(json.events).toHaveLength(1600);
		expect(json.summary.reserve.succeeded).toBe(100);
	});

	test("JS off: the summary and the table are still there", async ({ browser }) => {
		const ctx = await hermeticContext(await browser.newContext({ javaScriptEnabled: false }));
		const page = await ctx.newPage();
		await page.goto(DEMO);
		await expect(page.locator(".dp-noscript")).toContainText(SUMMARY_42_500);
		await expect(page.locator(".od-trace tbody tr")).toHaveCount(50);
		await ctx.close();
	});
});

test("home teaser and the masthead link to the demo", async ({ page }) => {
	await page.goto("/");
	await expect(page.locator('a[data-goatcounter-click="cta-demo"]')).toHaveAttribute(
		"href",
		"/demo/overspend",
	);
	await page
		.getByRole("navigation", { name: "Primary" })
		.getByRole("link", { name: "Demo" })
		.click();
	await expect(page).toHaveURL(/\/demo\/overspend\/?$/);
	await expect(page.getByRole("link", { name: "Demo" })).toHaveAttribute("aria-current", "page");
});

test("case study embed: fires and lands on the same summary", async ({ page }) => {
	await page.goto("/work/llm-gateway-billing/#demo");
	const embed = page.locator("#demo .oe");
	await expect(embed).toHaveAttribute("data-embed-ready", "true");
	await embed.getByRole("button", { name: /Fire 500 requests/ }).click();
	await expect(embed.getByRole("status")).toHaveText(SUMMARY_42_500, { timeout: 15_000 });
	await expect(embed.getByRole("link", { name: /Open the full demo/ })).toHaveAttribute(
		"href",
		"/demo/overspend?n=500&seed=42&cost=fixed",
	);
});

test("the live statement opens the demo page, above the demo", async ({ page }) => {
	await page.goto("/demo/overspend/");
	const stmt = page.locator(".dp-head .stmt");
	await expect(stmt).toHaveCount(1);
	await expect(stmt.locator(".stmt-line")).toHaveCount(8);
	const y = await page.evaluate(() =>
		[".dp-head .stmt", ".dp-demo"].map(
			(s) => document.querySelector(s)?.getBoundingClientRect().top ?? -1,
		),
	);
	expect(y[0]).toBeGreaterThanOrEqual(0);
	expect(y[0]).toBeLessThan(y[1] ?? 0);
	// It hydrates after paint and starts printing.
	await expect(page.locator(".dp-head .stmt-pause")).toHaveText("Pause printing", {
		timeout: 10_000,
	});
});

test("reduced motion: the live statement holds its poster frame", async ({ browser }) => {
	const ctx = await hermeticContext(await browser.newContext({ reducedMotion: "reduce" }));
	const page = await ctx.newPage();
	await page.goto("/demo/overspend/");
	await page.waitForTimeout(2500); // past load + idle hydration
	await expect(page.locator(".dp-head .stmt-pause")).toHaveText("Printing off");
	await expect(page.locator(".dp-head .stmt-pause")).toBeDisabled();
	await ctx.close();
});
