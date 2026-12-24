/**
 * Shared e2e setup. Every spec imports `test` and `expect` from here, not from @playwright/test.
 *
 * - Analytics is third-party: requests to GoatCounter are aborted, so runs stay hermetic and never
 *   count a visit. Main builds (ANALYTICS=goatcounter) do load the script, and the aborted load
 *   reports a console error at its own URL; that one error is skipped, nothing else is.
 * - Every test's page collects console errors and uncaught exceptions, and the test fails at the
 *   end if there were any. A test that expects some can filter them with `allowConsoleError`.
 * - Pages from a hand-made context (JS off, reduced motion) get the same with `hermeticContext`.
 */
import { type BrowserContext, test as base, expect, type Page } from "@playwright/test";

export { expect };

export const ANALYTICS = /goatcounter\.com|gc\.zgo\.at/;
const ANALYTICS_SCRIPT = /gc\.zgo\.at/;

/** Console errors and page errors on `page`, minus the aborted analytics script's load error. */
export function collectConsoleErrors(page: Page, allow: readonly RegExp[] = []): string[] {
	const errors: string[] = [];
	const allowed = (text: string) => allow.some((re) => re.test(text));
	page.on("console", (msg) => {
		if (msg.type() !== "error" || ANALYTICS_SCRIPT.test(msg.location().url)) return;
		if (!allowed(msg.text())) errors.push(msg.text());
	});
	page.on("pageerror", (err) => {
		if (!allowed(err.message)) errors.push(err.message);
	});
	return errors;
}

/** Abort analytics for every page of a context made with browser.newContext(). */
export async function hermeticContext(ctx: BrowserContext): Promise<BrowserContext> {
	await ctx.route(ANALYTICS, (r) => r.abort());
	return ctx;
}

export const test = base.extend<{
	allowConsoleError: RegExp[];
	consoleErrors: string[];
}>({
	allowConsoleError: [[], { option: true }],
	consoleErrors: [
		async ({ page, allowConsoleError }, use) => {
			await page.route(ANALYTICS, (r) => r.abort());
			const errors = collectConsoleErrors(page, allowConsoleError);
			await use(errors);
			expect(errors, "console errors on the page").toEqual([]);
		},
		{ auto: true },
	],
});
