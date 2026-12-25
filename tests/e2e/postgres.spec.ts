import AxeBuilder from "@axe-core/playwright";
import { expect, hermeticContext, test } from "./fixtures";

const PGLITE = /pglite|\.wasm|\.data|postgres\.|worker/i;

test("Postgres panel: nothing loads before the click, then real Postgres rejects", async ({
	page,
}) => {
	test.setTimeout(30_000);
	// The shared fixture aborts analytics and fails the test on any console error.
	const requests: string[] = [];
	const workers: string[] = [];
	const workerErrors: string[] = [];
	page.on("request", (r) => requests.push(new URL(r.url()).pathname));
	page.on("worker", (w) => {
		workers.push(w.url());
		w.on("console", (m) => {
			if (m.type() === "error") workerErrors.push(m.text());
		});
	});

	await page.goto("/demo/overspend/");
	const panel = page.locator(".pg");
	await panel.scrollIntoViewIfNeeded();
	const start = panel.getByRole("button", { name: /Start Postgres/ });
	await expect(start).toContainText(/\d+(\.\d)? MB/);
	await page.waitForLoadState("networkidle");
	// The network log before the click: no PGlite module, wasm, data bundle or worker.
	expect(requests.filter((u) => PGLITE.test(u))).toEqual([]);
	expect(workers).toEqual([]);

	await start.click();
	await expect(panel).toHaveAttribute("data-phase", "ready", { timeout: 25_000 });
	expect(workers.length).toBe(1);
	expect(requests.some((u) => /pglite.*\.wasm$/.test(u))).toBe(true);
	expect(requests.some((u) => /pglite\.data.*\.gz$/.test(u))).toBe(true);
	await expect(panel.getByTestId("bal-customer_available")).toHaveText("100");

	// 1. A balanced reserve commits.
	await panel.getByRole("button", { name: /Post a balanced reserve/ }).click();
	await expect(panel.locator(".pg-tape li").first()).toHaveClass(/ok/);
	await expect(panel.getByTestId("bal-customer_available")).toHaveText("99");
	await expect(panel.getByTestId("bal-customer_reserved")).toHaveText("1");

	// 2. An unbalanced entry is rejected at COMMIT, with Postgres's own error.
	await panel.getByRole("button", { name: /Post an unbalanced entry/ }).click();
	const err = panel.getByTestId("pg-error").first();
	await expect(err).toContainText(
		/^ERROR: {2}journal entry [0-9a-f-]{36} is unbalanced: postings sum to -1/,
	);
	await expect(err).toContainText(
		"SQLSTATE 23514 (check_violation) · constraint journal_entries_balanced",
	);
	await expect(panel.locator(".pg-tape li").first()).toContainText("Raised at COMMIT");
	await expect(panel.getByTestId("bal-customer_available")).toHaveText("99");

	// 3. From a fresh 100, the 101st debit fails with check_violation.
	await panel.getByRole("button", { name: /Debit 101 times/ }).click();
	const first = panel.locator(".pg-tape li").first();
	await expect(first).toContainText("100 committed, then #101", { timeout: 15_000 });
	await expect(first.getByTestId("pg-error")).toContainText(
		/insufficient balance: account=[0-9a-f-]{36} code=customer_available balance=0 change=-1 min_balance=0/,
	);
	await expect(first.getByTestId("pg-error")).toContainText(
		"SQLSTATE 23514 (check_violation) · constraint ledger_accounts_min_balance_check",
	);
	await expect(panel.getByTestId("bal-customer_available")).toHaveText("0");
	await expect(panel.getByTestId("bal-customer_reserved")).toHaveText("100");

	// 4. Show SQL.
	await panel.getByText("Show SQL").click();
	await expect(panel.locator(".pg-show-body")).toContainText("DEFERRABLE INITIALLY DEFERRED");
	await expect(panel.locator(".pg-show-body")).toContainText("ledger_accounts_min_balance_check");

	await expect(panel.getByRole("link", { name: "test:concurrency results" })).toHaveAttribute(
		"href",
		/llm-gateway\/blob\/02fd9a7[0-9a-f]+\/docs\/plans\/usage-billing\.md#L489-L490$/,
	);
	const axe = await new AxeBuilder({ page })
		.include(".pg")
		.withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
		.analyze();
	expect(axe.violations.map((v) => v.id)).toEqual([]);
	expect(workerErrors).toEqual([]);
});

test("Show SQL works before Postgres is started (and with JS off)", async ({ browser }) => {
	const ctx = await hermeticContext(await browser.newContext({ javaScriptEnabled: false }));
	const page = await ctx.newPage();
	await page.goto("/demo/overspend/");
	await page.locator(".pg-show summary").click();
	await expect(page.locator(".pg-show-body")).toContainText(
		"CREATE CONSTRAINT TRIGGER ledger_postings_balanced",
	);
	await ctx.close();
});
