/**
 * Visual snapshots (plan §13, §17): home, the three case studies, the demo's final state and /cv, at 390
 * and 1280 px, light and dark. Reduced motion (the static, complete page), CSS animations off,
 * web fonts awaited, Chromium only, 0.2 % of pixels may differ.
 *
 * Baselines are rendered on the CI runner's OS (Linux), never on macOS: font rasterising differs
 * between the two. To create or update them, dispatch ci.yml with update-snapshots=true on the
 * branch and commit what it uploads (README, "Visual snapshots"). Elsewhere these tests skip;
 * VISUAL_ANY_OS=1 runs them anyway against local, git-ignored baselines (a stability check).
 */
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

test.skip(
	process.platform !== "linux" && !process.env.VISUAL_ANY_OS,
	"visual baselines are Linux renders (CI); run the update-snapshots workflow to refresh them",
);

const PAGES = [
	{ name: "home", url: "/" },
	{ name: "case-gateway", url: "/work/llm-gateway-billing/" },
	{ name: "case-sparrowpay", url: "/work/sparrowpay/" },
	{ name: "case-voice", url: "/work/voice-agent-evals-rag/" },
	{ name: "demo-final", url: "/demo/overspend/?n=500&seed=42&cost=fixed", run: true },
	{ name: "cv", url: "/cv/" },
] as const;

async function settle(page: Page) {
	await page.waitForLoadState("networkidle");
	await page.evaluate(async () => {
		await document.fonts.ready;
		// Two frames, so anything that hydrated after load has painted.
		await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
	});
}

for (const theme of ["light", "dark"] as const) {
	for (const width of [390, 1280] as const) {
		for (const p of PAGES) {
			test(`${p.name} at ${width} px, ${theme}`, async ({ page }) => {
				test.setTimeout(60_000);
				await page.emulateMedia({ reducedMotion: "reduce", colorScheme: theme });
				await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
				await page.setViewportSize({ width, height: 900 });
				await page.goto(p.url);
				await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
				if ("run" in p) {
					// Reduced motion jumps straight to the final state. The island hydrates when visible.
					await page.locator(".od").scrollIntoViewIfNeeded();
					await expect(page.locator(".od")).toHaveAttribute("data-hydrated", "true");
					await page.getByRole("button", { name: /Fire 500 requests/ }).click();
					await expect(page.locator(".od-summary")).toContainText("Reserve: 100 succeeded");
					await page.locator(".od-fire").blur();
				}
				await settle(page);
				await expect(page).toHaveScreenshot(`${p.name}-${width}-${theme}.png`, {
					fullPage: true,
					// The CV prints the site's own host, which is the PR's preview host in PR builds.
					mask: [page.locator("a[data-no-print-url]:not([data-goatcounter-click])")],
				});
			});
		}
	}
}
