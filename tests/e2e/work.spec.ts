import { expect, test } from "./fixtures";

const work = ["/work/llm-gateway-billing/", "/work/sparrowpay/", "/work/voice-agent-evals-rag/"];

for (const route of work) {
	test(`${route} at 390 px: nothing scrolls sideways but the ledger`, async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto(route);
		const m = await page.evaluate(() => ({
			doc: document.scrollingElement?.scrollWidth ?? 0,
			inner: innerWidth,
			decisions: [...document.querySelectorAll(".dt-scroll")].map(
				(e) => e.scrollWidth - e.clientWidth,
			),
			body: (() => {
				const col = document.querySelector(".iv-body")?.getBoundingClientRect();
				const kids = [...document.querySelectorAll(".iv-wide *")].filter(
					(e) => !e.closest(".jr-sheet, .fig-scroll, svg"),
				);
				return col ? kids.map((e) => e.getBoundingClientRect().right - col.right) : [];
			})(),
		}));
		expect(m.doc).toBeLessThanOrEqual(m.inner);
		// Nothing in the sheet's body pokes past its column (the signature pieces included).
		for (const over of m.body) expect(over).toBeLessThanOrEqual(0.5);
		for (const over of m.decisions) expect(over).toBeLessThanOrEqual(0);
	});
}

test("<Fact claim /> margin notes carry only the source", async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto("/work/llm-gateway-billing/");
	const notes = await page.evaluate(() =>
		[...document.querySelectorAll("#results ~ ul > li")].flatMap((li) => {
			const claim = li.querySelector(".fact")?.textContent?.trim() ?? "";
			const note = li.querySelector(".sm-note");
			return note
				? [{ claim, note: note.textContent ?? "", link: !!note.querySelector("a[href]") }]
				: [];
		}),
	);
	expect(notes.length).toBeGreaterThan(0);
	for (const n of notes) {
		expect(n.note).not.toContain(n.claim);
		expect(n.link).toBe(true);
	}
	// The Small print still lists every claim in full.
	const smallPrint = await page.locator("#src-gw-mixed").textContent();
	expect(smallPrint).toContain(notes[0]?.claim);
});

for (const route of work) {
	for (const width of [390, 761, 1280]) {
		test(`${route} at ${width} px: the key numbers fit their box, with readable labels`, async ({
			page,
		}) => {
			await page.setViewportSize({ width, height: 900 });
			await page.goto(route);
			const rows = await page.evaluate(() => {
				const box = document.querySelector(".ag-nums")?.getBoundingClientRect();
				return [...document.querySelectorAll(".kn-row")].map((row) => {
					const fig = row.querySelector(".fact-fig")?.getBoundingClientRect();
					const label = row.querySelector(".fact-label");
					if (!box || !fig || !label) return null;
					return {
						figInBox: fig.left >= box.left && fig.right <= box.right,
						rowWidth: row.getBoundingClientRect().width,
						labelLines: label.getClientRects().length,
					};
				});
			});
			expect(rows.length).toBeGreaterThanOrEqual(2);
			for (const r of rows) {
				expect(r).not.toBeNull();
				expect(r?.figInBox).toBe(true);
				// The box is never squeezed to a word a line.
				expect(r?.rowWidth).toBeGreaterThan(200);
				expect(r?.labelLines).toBeLessThanOrEqual(3);
			}
		});
	}
}

test("the gateway case study carries the worked example under Design", async ({ page }) => {
	await page.goto("/work/llm-gateway-billing/");
	const journey = page.locator(".iv-body [data-journey]");
	await expect(journey).toHaveCount(1);
	// It sits between the Design heading and the decisions.
	const y = await page.evaluate(() =>
		["#design", "[data-journey]", "#key-decisions-and-trade-offs"].map(
			(s) => document.querySelector(s)?.getBoundingClientRect().top ?? -1,
		),
	);
	expect(y.every((v) => v >= 0)).toBe(true);
	expect([...y].sort((a, b) => a - b)).toEqual(y);
	await expect(journey.locator(".jr-step")).toHaveCount(5);
});

test("phones never download GSAP for the worked example", async ({ page }) => {
	const scripts: string[] = [];
	page.on("request", (r) => {
		if (r.resourceType() === "script") scripts.push(r.url());
	});
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/work/llm-gateway-billing/");
	await page.locator("[data-journey]").scrollIntoViewIfNeeded();
	await page.waitForTimeout(1500);
	// The GSAP bundle is the journey chunk (src/scripts/journey.ts); only its tiny loader may load.
	expect(scripts.filter((u) => /\/journey\.[^/]*\.js$/.test(u))).toEqual([]);
});

test("source marks have a box, so their focus ring wraps the numeral", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/work/sparrowpay/");
	const mark = page.locator(".sm-ref a").first();
	await mark.focus();
	const box = await mark.boundingBox();
	expect(box?.height ?? 0).toBeGreaterThanOrEqual(10);
	expect(await mark.evaluate((e) => e.matches(":focus"))).toBe(true);
});
