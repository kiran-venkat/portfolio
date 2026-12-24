import { expect, test } from "@playwright/test";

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
		}));
		expect(m.doc).toBeLessThanOrEqual(m.inner);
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
		test(`${route} at ${width} px: the invoice holds its amount due and balance due`, async ({
			page,
		}) => {
			await page.setViewportSize({ width, height: 900 });
			await page.goto(route);
			const m = await page.evaluate(() => {
				const r = (s: string) => document.querySelector(s)?.getBoundingClientRect();
				const box = r(".amount-due");
				const fig = r(".ad-fig");
				const row = r(".due-row.lead");
				const dt = r(".due-row.lead dt");
				const dd = r(".due-row.lead dd");
				if (!box || !fig || !row || !dt || !dd) return null;
				return {
					figInBox: fig.left >= box.left && fig.right <= box.right,
					ddInRow: dd.left >= row.left - 0.5 && dd.right <= row.right + 0.5,
					dtWidth: dt.width,
				};
			});
			expect(m).not.toBeNull();
			expect(m?.figInBox).toBe(true);
			expect(m?.ddInRow).toBe(true);
			// The lead label stays readable: never squeezed to a word a line.
			expect(m?.dtWidth).toBeGreaterThan(110);
		});
	}
}

test("source marks have a box, so their focus ring wraps the numeral", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/work/sparrowpay/");
	const mark = page.locator(".sm-ref a").first();
	await mark.focus();
	const box = await mark.boundingBox();
	expect(box?.height ?? 0).toBeGreaterThanOrEqual(10);
	expect(await mark.evaluate((e) => e.matches(":focus"))).toBe(true);
});
