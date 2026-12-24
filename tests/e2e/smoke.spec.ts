import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const routes = [
	"/",
	"/kitchen-sink/",
	"/cv/",
	"/demo/overspend/",
	"/work/llm-gateway-billing/",
	"/work/sparrowpay/",
	"/work/voice-agent-evals-rag/",
	"/notes/",
	"/notes/reserve-in-postgres-not-redis/",
	"/notes/store-before-ack/",
	"/notes/auditing-the-eval-grader/",
	"/notes/when-hybrid-search-lost/",
	"/404.html",
];

for (const theme of ["light", "dark"] as const) {
	for (const route of routes) {
		test(`${route} (${theme}): 200, no console errors, 0 axe violations`, async ({ page }) => {
			// Analytics is third-party; keep the smoke run hermetic.
			await page.route(/goatcounter\.com|gc\.zgo\.at/, (r) => r.abort());
			const consoleErrors: string[] = [];
			page.on("console", (msg) => {
				// The aborted analytics script reports a load error at its own URL; nothing else is skipped.
				if (msg.type() === "error" && !/gc\.zgo\.at/.test(msg.location().url))
					consoleErrors.push(msg.text());
			});
			page.on("pageerror", (err) => consoleErrors.push(err.message));
			await page.addInitScript((t) => localStorage.setItem("theme", t), theme);

			const response = await page.goto(route);
			expect(response?.status()).toBe(200);
			await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
			await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);

			const axe = await new AxeBuilder({ page })
				.withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
				.analyze();
			expect(
				axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`),
			).toEqual([]);
			expect(consoleErrors).toEqual([]);
		});
	}
}

test("every page is noindex until launch", async ({ page }) => {
	for (const route of routes) {
		await page.goto(route);
		await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
	}
});

test("first visit follows prefers-color-scheme", async ({ browser }) => {
	const ctx = await browser.newContext({ colorScheme: "dark" });
	const page = await ctx.newPage();
	await page.goto("/");
	await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
	await ctx.close();
});
