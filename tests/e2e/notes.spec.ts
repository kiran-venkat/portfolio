import { expect, test } from "@playwright/test";

const NOTES = [
	"/notes/reserve-in-postgres-not-redis/",
	"/notes/store-before-ack/",
	"/notes/auditing-the-eval-grader/",
	"/notes/when-hybrid-search-lost/",
];

test("/notes lists all four notes, links the feed, and marks Notes in the nav", async ({
	page,
}) => {
	await page.goto("/notes/");
	await expect(page.getByRole("heading", { level: 1 })).toHaveText("Design notes");
	const links = page.locator(".notes li a");
	await expect(links).toHaveCount(4);
	for (const href of NOTES)
		await expect(page.locator(`.notes a[href="${href.replace(/\/$/, "")}"]`)).toHaveCount(1);
	await expect(page.locator('link[rel="alternate"][type="application/rss+xml"]')).toHaveAttribute(
		"href",
		"/rss.xml",
	);
	await expect(
		page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Notes" }),
	).toHaveAttribute("aria-current", "page");
});

for (const route of NOTES) {
	test(`${route}: one figure with a text alternative, an Article JSON-LD, small print`, async ({
		page,
	}) => {
		const res = await page.goto(route);
		expect(res?.status()).toBe(200);
		await expect(page.locator("figure.fig")).toHaveCount(1);
		await expect(page.locator("figure.fig details.fig-alt")).toHaveCount(1);
		await expect(page.locator("figure.fig [role=img]")).toHaveCount(1);
		const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
		expect(ld.some((t) => JSON.parse(t)["@type"] === "Article")).toBe(true);
		const firstFact = await page.locator("[data-fact]").first().getAttribute("data-fact");
		await expect(page.locator(`#src-${firstFact}`)).toHaveCount(1);
	});
}

test("the gateway case study's note link resolves", async ({ page, request }) => {
	await page.goto("/work/llm-gateway-billing/");
	const href = await page
		.locator('a[href^="/notes/reserve-in-postgres-not-redis"]')
		.first()
		.getAttribute("href");
	expect(href).toBeTruthy();
	expect((await request.get(href ?? "")).status()).toBe(200);
});

// PR builds use their preview address as the site URL (ci.yml), main uses production.
const SITE = (process.env.SITE_URL ?? "https://kiranrv.pages.dev").replace(/\/$/, "");

test("/rss.xml is an RSS 2.0 feed with the four notes", async ({ request }) => {
	const res = await request.get("/rss.xml");
	expect(res.status()).toBe(200);
	const xml = await res.text();
	expect(xml).toContain('<rss version="2.0"');
	expect((xml.match(/<item>/g) ?? []).length).toBe(4);
	for (const route of NOTES)
		expect(xml).toContain(`<link>${SITE}${route}</link>`);
});
