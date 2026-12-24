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
