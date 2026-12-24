import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/** Press Tab (or Shift+Tab) until the focused element matches `selector`; fail after `max`. */
async function tabTo(page: Page, selector: string, key = "Tab", max = 120) {
	for (let i = 0; i < max; i++) {
		await page.keyboard.press(key);
		if (await page.evaluate((s) => document.activeElement?.matches(s) ?? false, selector)) return;
	}
	throw new Error(`${key} never reached ${selector} in ${max} presses`);
}

/** The focused element has a visible focus indicator (an outline or a box-shadow ring). */
async function expectVisibleFocus(page: Page) {
	const ring = await page.evaluate(() => {
		const el = document.activeElement as HTMLElement | null;
		if (!el) return null;
		const cs = getComputedStyle(el);
		const r = el.getBoundingClientRect();
		return {
			outline: cs.outlineStyle !== "none" && Number.parseFloat(cs.outlineWidth) > 0,
			shadow: cs.boxShadow !== "none",
			inView: r.bottom > 0 && r.top < innerHeight && r.width > 0,
		};
	});
	expect(ring?.outline || ring?.shadow, "focus ring").toBe(true);
	expect(ring?.inView, "focused element in view").toBe(true);
}

test("keyboard only: home → demo (run it) → CV → the PDF link", async ({ page }) => {
	test.setTimeout(45_000);
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto("/");

	// The skip link is the first stop.
	await page.keyboard.press("Tab");
	await expect(page.locator(":focus")).toHaveText(/Skip to content/);
	await expectVisibleFocus(page);

	// Home → the demo, through the masthead.
	await tabTo(page, 'nav[aria-label="Primary"] a[href="/demo/overspend"]');
	await expectVisibleFocus(page);
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(/\/demo\/overspend\/?$/);
	await expect(page.locator(".od")).toHaveAttribute("data-hydrated", "true");

	// Run the demo from the keyboard; it lands on the seed 42 / N 500 summary.
	await tabTo(page, ".od-fire");
	await expectVisibleFocus(page);
	// Full speed first: the speed slider comes after Fire; End sets it to its maximum.
	await tabTo(page, "#od-speed");
	await page.keyboard.press("End");
	await tabTo(page, ".od-fire", "Shift+Tab");
	await page.keyboard.press("Enter");
	await expect(page.locator(".od-summary")).toHaveText(
		"Naive: 500 succeeded, balance −400. Reserve: 100 succeeded, 400 refused, balance 0.",
		{ timeout: 15_000 },
	);

	// Demo → the CV, through the masthead (Shift+Tab back up the page).
	await tabTo(page, 'nav[aria-label="Primary"] a[href="/cv"]', "Shift+Tab");
	await expectVisibleFocus(page);
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(/\/cv\/?$/);

	// The CV: the PDF download is reachable and focused visibly.
	await tabTo(page, 'main a[href="/kiran-rv-cv.pdf"][download]');
	await expectVisibleFocus(page);
	const [download] = await Promise.all([
		page.waitForEvent("download"),
		page.keyboard.press("Enter"),
	]);
	expect(download.suggestedFilename()).toBe("kiran-rv-cv.pdf");
});
