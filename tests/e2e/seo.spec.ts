import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const ORIGIN = process.env.SITE_URL ?? "https://kiranrv.pages.dev";
const PDF = "/kiran-rv-cv.pdf";

const jsonLd = async (page: import("@playwright/test").Page) =>
	JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "null");

test("/ and /cv: title, description, canonical, OG/Twitter and a ProfilePage Person", async ({
	page,
}) => {
	for (const route of ["/", "/cv/"]) {
		await page.goto(route);
		const desc = await page.locator('meta[name="description"]').getAttribute("content");
		expect(desc).toContain("payments, billing and AI infrastructure that stay correct at scale");
		expect(desc?.toLowerCase()).not.toContain("now for ai");
		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
			"href",
			`${ORIGIN}${route}`,
		);
		await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
			"content",
			`${ORIGIN}/og/default.png`,
		);
		await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
			"content",
			"summary_large_image",
		);
		const ld = await jsonLd(page);
		expect(ld["@type"]).toBe("ProfilePage");
		expect(ld.mainEntity).toMatchObject({
			"@type": "Person",
			name: "Kiran RV",
			jobTitle: "Backend & Full Stack Engineer",
		});
		expect(ld.mainEntity.worksFor).toBeUndefined();
	}
});

test("titles and descriptions are unique per page", async ({ page }) => {
	const seen = { title: new Set<string>(), desc: new Set<string>() };
	const routes = ["/", "/cv/", "/work/sparrowpay/", "/work/llm-gateway-billing/", "/404.html"];
	for (const route of routes) {
		await page.goto(route);
		seen.title.add(await page.title());
		seen.desc.add((await page.locator('meta[name="description"]').getAttribute("content")) ?? "");
	}
	expect(seen.title.size).toBe(routes.length);
	expect(seen.desc.size).toBe(routes.length);
});

test("robots.txt links the sitemap and disallows nothing; the sitemap skips unlisted pages", async ({
	request,
}) => {
	const robots = await (await request.get("/robots.txt")).text();
	expect(robots).toContain(`Sitemap: ${ORIGIN}/sitemap-index.xml`);
	expect(robots).not.toMatch(/Disallow/i);
	const sitemap = await (await request.get("/sitemap-0.xml")).text();
	expect(sitemap).toContain(`${ORIGIN}/cv/`);
	expect(sitemap).not.toContain("kitchen-sink");
	expect(sitemap).not.toContain("/for/");
	expect(sitemap).not.toContain("404");
});

// CI sets ANALYTICS=goatcounter only when it builds refs/heads/main (src/lib/analytics.ts).
const PRODUCTION = process.env.ANALYTICS === "goatcounter";
const CLICK_EVENTS = [
	"cta-cv-pdf",
	"cta-cv-page",
	"cta-email",
	"cta-github",
	"cta-linkedin",
	"cta-demo",
];

test("GoatCounter: absent from a non-main build (previews never count)", async ({ page }) => {
	test.skip(PRODUCTION, "this build is the production build of main");
	const requests: string[] = [];
	page.on("request", (r) => {
		if (/goatcounter\.com|gc\.zgo\.at/.test(r.url())) requests.push(r.url());
	});
	for (const route of ["/", "/cv/", "/404.html"]) {
		await page.goto(route);
		await expect(page.locator("script[data-goatcounter]")).toHaveCount(0);
		await expect(page.locator('script[src*="gc.zgo.at"]')).toHaveCount(0);
	}
	// The click-event attributes stay in the markup; they are inert without the script.
	await page.goto("/");
	for (const name of CLICK_EVENTS) {
		await expect(page.locator(`[data-goatcounter-click="${name}"]`)).toHaveCount(1);
	}
	expect(requests).toEqual([]);
	expect(await page.context().cookies()).toEqual([]);
});

test("GoatCounter (main build): one async script, click events on the CTAs, no cookies", async ({
	page,
}) => {
	test.skip(!PRODUCTION, "GoatCounter loads only in the production build of main");
	await page.route(/goatcounter\.com|gc\.zgo\.at/, (r) => r.abort());
	await page.goto("/");
	const gc = page.locator("script[data-goatcounter]");
	await expect(gc).toHaveCount(1);
	await expect(gc).toHaveAttribute("data-goatcounter", "https://kiranrv.goatcounter.com/count");
	expect(await gc.evaluate((s) => (s as HTMLScriptElement).async)).toBe(true);
	for (const name of CLICK_EVENTS) {
		await expect(page.locator(`[data-goatcounter-click="${name}"]`)).toHaveCount(1);
	}
	expect(await page.context().cookies()).toEqual([]);
});

test("/cv: the CV brief's rules hold on the page and in the PDF text", async ({
	page,
	request,
}) => {
	await page.goto("/cv/");
	const text = (await page.locator("article.receipt").innerText()).replace(/\s+/g, " ");
	const pdf = await request.get(PDF);
	expect(pdf.status()).toBe(200);
	expect(pdf.headers()["content-type"]).toContain("pdf");
	const pdfText = readFileSync("dist/kiran-rv-cv.pdf.txt", "utf8").replace(/\s+/g, " ");
	for (const t of [text, pdfText]) {
		expect(t).toContain("Backend & Full Stack Engineer");
		expect(t).toContain("Contributed to an internal LLM agent for billing ops");
		expect(t).not.toMatch(/\bbuilt (?:an|the) internal LLM/i);
		expect(t).not.toMatch(/\bPresent\b/);
		// No phone number: no run of 10+ digits, with or without separators.
		expect(t).not.toMatch(/\+?\d[\d\s-]{9,}\d/);
		expect(t).toContain("~3 years");
	}
	// Two pages at most (render-cv-pdf.ts fails the build otherwise; this checks the file).
	expect(pdfText.match(/--- page \d+ ---/g)?.length ?? 0).toBeLessThanOrEqual(2);
	await expect(page.locator(`a[href="${PDF}"][download]`)).toHaveCount(1);
});

test("/cv print: masthead, footer and theme toggle hidden; link URLs printed", async ({ page }) => {
	await page.goto("/cv/");
	await page.emulateMedia({ media: "print" });
	await expect(page.locator(".masthead")).toBeHidden();
	await expect(page.locator(".colophon")).toBeHidden();
	await expect(page.locator(".cv-aside")).toBeHidden();
	const after = await page
		.locator('a[href^="https://github.com/kiran-venkat/llm-gateway"]')
		.evaluate((a) => getComputedStyle(a, "::after").content);
	expect(after).not.toBe("none");
	expect(after).toContain("(https://github.com/kiran-venkat/llm-gateway)");
});

test("404: an unknown path gets the not-found page with status 404", async ({ page }) => {
	const res = await page.goto("/no-such-page/");
	expect(res?.status()).toBe(404);
	await expect(page.getByRole("heading", { level: 1 })).toContainText("isn’t on the statement");
	await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});
