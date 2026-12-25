import AxeBuilder from "@axe-core/playwright";
import { site } from "../../src/data/site";
import { expect, test } from "./fixtures";
import { builtRoutes } from "./routes";

// Every built page, found on disk, so a new route is covered without editing this list.
const routes = builtRoutes();

for (const theme of ["light", "dark"] as const) {
	for (const route of routes) {
		test(`${route} (${theme}): 200, no console errors, 0 axe violations`, async ({
			page,
			consoleErrors,
		}) => {
			// The shared fixture aborts analytics and fails the test on any console error.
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

test("the route list covers every page", () => {
	expect(routes).toEqual(expect.arrayContaining(["/", "/demo/overspend/", "/cv/", "/404.html"]));
	expect(routes.length).toBeGreaterThanOrEqual(13);
});

test("every page is noindex until launch", async ({ page }) => {
	test.skip(site.launched, "site.launched is true: listed pages are indexable now");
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
