import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("home returns 200, logs no console errors and has 0 axe violations", async ({ page }) => {
	const consoleErrors: string[] = [];
	page.on("console", (msg) => {
		if (msg.type() === "error") consoleErrors.push(msg.text());
	});
	page.on("pageerror", (err) => consoleErrors.push(err.message));

	const response = await page.goto("/");
	expect(response?.status()).toBe(200);
	await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kiran RV");

	const axe = await new AxeBuilder({ page }).analyze();
	expect(axe.violations).toEqual([]);
	expect(consoleErrors).toEqual([]);
});
