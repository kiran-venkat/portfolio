/**
 * R1 home layout prototypes (/proto/a/, /proto/b/): the rework plan's layout rules (§4), axe at
 * three widths in both themes, keyboard reach, zero island JS, the signature pieces left out, and
 * the surface vocabulary (§3 rules 1–2). R2 turns the position and vocabulary checks into home
 * tests; these keep the prototypes honest until Kiran picks one.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";

const VARIANTS = ["/proto/a/", "/proto/b/"] as const;

// Rework plan §3 rules 1–2: statement wording and jargon that stay off the surface layer.
const BANNED = [
	/amount due/i,
	/balance due/i,
	/paid in full/i,
	/statement of account/i,
	/questions about this statement/i,
	/\bexhibit\b/i,
	/schedule 1/i,
	/auditor['’]s adjustments/i,
	/five movements/i,
	/\bremit\b/i,
	/hit@5/i,
	/reciprocal rank/i,
	/idempoten/i,
	/\binvariant/i,
	/journal entr/i,
	/\bDr\b|\bCr\b/,
	/\bSSE\b/,
	/µcr/i,
	/deferrable/i,
	/\bposting\b/i,
];

for (const route of VARIANTS) {
	test.describe(route, () => {
		test("noindex,nofollow, a visible prototype label, and no link to it from the nav", async ({
			page,
		}) => {
			await page.goto(route);
			await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
				"content",
				"noindex,nofollow",
			);
			await expect(page.locator(".proto-tag")).toContainText(/Prototype [AB]/);
			await expect(page.locator('header a[href*="/proto"]')).toHaveCount(0);
		});

		test("plan §4 order; no ProofStrip, journey, audit report, live ledger or island JS", async ({
			page,
		}) => {
			await page.goto(route);
			const order = await page
				.locator("main h2")
				.evaluateAll((hs) => hs.map((h) => h.textContent?.trim() ?? ""));
			expect(order).toEqual([
				"At a glance",
				"Experience",
				"Projects",
				"How I work",
				"See it working",
				"Notes",
				"Hiring for backend, payments or AI infrastructure?",
			]);
			await expect(page.locator("astro-island")).toHaveCount(0);
			await expect(page.locator(".summary, .journey, .audit-block, .stmt-wrap")).toHaveCount(0);
			const scripts = await page.locator("script[src]").count();
			expect(scripts).toBe(0);
		});

		test("every number on the surface is a fact with a quiet source mark", async ({ page }) => {
			await page.goto(route);
			const facts = page.locator("main [data-fact]");
			expect(await facts.count()).toBeGreaterThan(12);
			// Each fact is followed by its numbered superscript mark, which links to the source.
			const unmarked = await facts.evaluateAll(
				(els) => els.filter((e) => !e.nextElementSibling?.matches("sup.sm-q")).length,
			);
			expect(unmarked).toBe(0);
			await expect(page.locator("main .sm-inline")).toHaveCount(0);
		});

		test("surface vocabulary: no statement wording or jargon (rework §3)", async ({ page }) => {
			await page.goto(route);
			const text = (await page.locator("main").innerText()).replace(/\s+/g, " ");
			for (const re of BANNED) expect(text, String(re)).not.toMatch(re);
		});

		test("390 px: first screen and the SparrowPay heading position", async ({ page }) => {
			await page.setViewportSize({ width: 390, height: 844 });
			await page.goto(route);
			await page.evaluate(() => document.fonts.ready);
			const box = async (sel: string) => (await page.locator(sel).first().boundingBox()) ?? null;
			for (const sel of [".eyebrow", "h1", ".btn-primary"]) {
				const b = await box(sel);
				expect(b, sel).not.toBeNull();
				expect((b?.y ?? 0) + (b?.height ?? 0), `${sel} in the first screen`).toBeLessThanOrEqual(
					844,
				);
			}
			const story = await box(".story");
			expect(story?.y ?? 900, "story starts in the first screen").toBeLessThan(844 - 30);
			const role = await box("#role-title");
			expect(role?.y ?? 9999).toBeLessThanOrEqual(1700);
			const overflow = await page.evaluate(
				() => document.documentElement.scrollWidth > window.innerWidth,
			);
			expect(overflow).toBe(false);
		});

		test("1280 × 800: the SparrowPay heading within 1.5 screens", async ({ page }) => {
			await page.setViewportSize({ width: 1280, height: 800 });
			await page.goto(route);
			await page.evaluate(() => document.fonts.ready);
			const role = await page.locator("#role-title").boundingBox();
			expect(role?.y ?? 9999).toBeLessThanOrEqual(1200);
		});

		for (const width of [390, 768, 1280]) {
			for (const theme of ["light", "dark"] as const) {
				test(`axe at ${width} px (${theme})`, async ({ page }) => {
					await page.setViewportSize({ width, height: 900 });
					await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
					await page.goto(route);
					await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
					const axe = await new AxeBuilder({ page })
						.withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
						.analyze();
					expect(
						axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`),
					).toEqual([]);
				});
			}
		}

		test("keyboard: every link in main is reachable with Tab, with a visible focus ring", async ({
			page,
		}) => {
			await page.setViewportSize({ width: 1280, height: 900 });
			await page.goto(route);
			const total = await page.locator("main a[href]").count();
			const seen = new Set<string>();
			for (let i = 0; i < 200 && seen.size < total; i++) {
				await page.keyboard.press("Tab");
				const info = await page.evaluate(() => {
					const el = document.activeElement as HTMLElement | null;
					if (!el?.closest("main") || !el.matches("a[href]")) return null;
					const cs = getComputedStyle(el);
					const all = [...document.querySelectorAll("main a[href]")];
					return {
						index: all.indexOf(el),
						ring: cs.outlineStyle !== "none" && Number.parseFloat(cs.outlineWidth) > 0,
					};
				});
				if (!info) continue;
				expect(info.ring, `focus ring on link ${info.index}`).toBe(true);
				seen.add(String(info.index));
			}
			expect(seen.size).toBe(total);
		});
	});
}
