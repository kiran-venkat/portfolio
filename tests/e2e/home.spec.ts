import { expect, hermeticContext, test } from "./fixtures";

const H1 =
	"Backend & full stack engineer: payments, billing and AI infrastructure that stay correct at scale.";

test("home: the exact h1, one primary CTA, the proof strip, both pillars", async ({ page }) => {
	await page.goto("/");
	await expect(page.getByRole("heading", { level: 1 })).toHaveText(H1);
	await expect(page.locator(".btn-primary")).toHaveCount(1);
	await expect(page.locator(".btn-primary")).toHaveAttribute("href", "/kiran-rv-cv.pdf");
	await expect(page.locator(".btn-primary")).toHaveAttribute("download", "");
	await expect(page.getByRole("link", { name: "view as page" })).toHaveAttribute("href", "/cv");
	const proof = page.getByRole("definition").filter({ has: page.locator("[data-count]") });
	await expect(proof).toHaveCount(4);
	await expect(page.locator("#pillar-billing-title")).toContainText("Payments and billing");
	await expect(page.locator("#pillar-ai-title")).toContainText("AI infrastructure");
	await expect(page.getByText("API-credit failures excluded")).toBeVisible();
	await expect(page.locator("#notes-title")).toHaveText("Notes");
	await expect(page.locator(".notes-sec li")).toHaveCount(4);
});

test("no page says the dropped framing", async ({ page }) => {
	for (const route of ["/", "/cv/", "/kitchen-sink/", "/work/llm-gateway-billing/"]) {
		await page.goto(route);
		expect((await page.content()).toLowerCase()).not.toContain("now for ai");
	}
});

test("every link on home resolves", async ({ page, request }) => {
	await page.goto("/");
	const hrefs = await page.$$eval("a[href]", (as) =>
		as.map((a) => (a as HTMLAnchorElement).getAttribute("href") ?? ""),
	);
	const internal = [...new Set(hrefs.filter((h) => h.startsWith("/")))];
	for (const href of internal) {
		const [path = "/", hash] = href.split("#");
		const res = await request.get(path);
		expect(res.status(), href).toBe(200);
		if (hash) expect(await res.text(), `${href} anchor`).toContain(`id="${hash}"`);
	}
	expect(hrefs).toContain("mailto:kirven05@gmail.com");
	expect(hrefs).toContain("https://github.com/kiran-venkat");
	expect(hrefs).toContain("https://www.linkedin.com/in/kiran-venkatachalam/");
});

test("JS off: a complete page (statement, final figures, finished audit report)", async ({
	browser,
}) => {
	const ctx = await hermeticContext(await browser.newContext({ javaScriptEnabled: false }));
	const page = await ctx.newPage();
	await page.goto("/");
	await expect(page.getByRole("heading", { level: 1 })).toHaveText(H1);
	await expect(page.locator(".stmt-line")).toHaveCount(8);
	await expect(page.locator(".sum-fig").first()).toHaveText("775K+");
	await expect(page.locator(".aud-fail")).toBeVisible();
	await expect(page.locator(".aud-note")).toHaveCSS("opacity", "1");
	await expect(page.locator(".jr-step")).toHaveCount(5);
	await ctx.close();
});

test("reduced motion: final values, nothing armed, hero holds its poster frame", async ({
	browser,
}) => {
	const ctx = await hermeticContext(await browser.newContext({ reducedMotion: "reduce" }));
	const page = await ctx.newPage();
	await page.goto("/");
	await page.waitForTimeout(2500); // past load + idle hydration
	await expect(page.locator(".sum-fig [data-count]").first()).toHaveText("775K+");
	await expect(page.locator("[data-audit]")).not.toHaveClass(/is-armed/);
	await expect(page.locator(".stmt-pause")).toHaveText("Printing off");
	await expect(page.locator("[data-journey]")).not.toHaveClass(/is-live/);
	await ctx.close();
});
