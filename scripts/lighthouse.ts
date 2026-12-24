/**
 * Lighthouse CI on a deployed build (plan §13): runs `lhci autorun` with lighthouserc.json against
 * the six URLs listed there, moved onto the origin under test.
 *
 *   node scripts/lighthouse.ts <origin>        e.g. https://3f2a1b9c.kiranrv.pages.dev
 *
 * lighthouserc.json holds every threshold and budget, written for the launched production site:
 * SEO = 1.0 including `is-crawlable`. One exception is applied here, and only while it is true:
 *
 * - `site.launched` is false: every page is deliberately noindex until the planner flips the flag
 *   (src/data/site.ts), so `is-crawlable` must fail. Flipping the flag re-enables it, unchanged.
 * - The origin is a Cloudflare Pages preview host (<hash or branch>.<project>.pages.dev):
 *   Cloudflare itself adds `X-Robots-Tag: noindex` to those, whatever the site sends. PR runs test
 *   such a preview; main runs test the production origin, where the audit applies after launch.
 *
 * While excepted, `categories:seo` and `is-crawlable` are switched off and every other SEO audit
 * keeps its own minScore 1 assertion in lighthouserc.json, so the rest of SEO stays at 1.0.
 */
import { spawnSync } from "node:child_process";
import {
	appendFileSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { site } from "../src/data/site.ts";

type Assertion = [string, Record<string, unknown>] | string;
interface Rc {
	ci: {
		collect: { url: string[]; [k: string]: unknown };
		assert: {
			assertMatrix: { matchingUrlPattern: string; assertions: Record<string, Assertion> }[];
		};
		[k: string]: unknown;
	};
}

/** Cloudflare Pages preview hosts: <deployment hash or branch alias>.<project>.pages.dev. */
export const isPagesPreview = (origin: string) =>
	/^[a-z0-9-]+\.[a-z0-9-]+\.pages\.dev$/i.test(new URL(origin).hostname);

/** Why `is-crawlable` can't pass on this origin, or null when it must. */
export function crawlableException(origin: string, launched: boolean): string | null {
	if (!launched) return "site.launched is false: every page is noindex until launch";
	if (isPagesPreview(origin)) return "Cloudflare adds X-Robots-Tag: noindex on preview hosts";
	return null;
}

/** lighthouserc.json moved onto `origin`, with the crawlability exception applied when due. */
export function effectiveConfig(rc: Rc, origin: string, launched: boolean) {
	const base = new URL(origin);
	const out: Rc = structuredClone(rc);
	out.ci.collect.url = rc.ci.collect.url.map((u) => {
		const url = new URL(u);
		return new URL(url.pathname + url.search, base).href;
	});
	const reason = crawlableException(origin, launched);
	if (reason) {
		for (const entry of out.ci.assert.assertMatrix) {
			for (const id of ["categories:seo", "is-crawlable"]) {
				if (id in entry.assertions) entry.assertions[id] = "off";
			}
		}
	}
	return { config: out, reason };
}

interface Lhr {
	requestedUrl?: string;
	finalDisplayedUrl?: string;
	categories: Record<string, { score: number | null }>;
	audits: Record<
		string,
		{
			numericValue?: number;
			details?: { items?: { resourceType?: string; transferSize?: number }[] };
		}
	>;
}

const median = (xs: number[]) => {
	const s = [...xs].sort((a, b) => a - b);
	const m = Math.floor((s.length - 1) / 2);
	return s.length % 2 ? (s[m] ?? 0) : ((s[m] ?? 0) + (s[m + 1] ?? 0)) / 2;
};

/** A Markdown table of the median of each URL's runs (the figures the assertions check). */
export function summaryTable(runs: { url: string; lhr: Lhr }[]): string {
	const byUrl = Map.groupBy(runs, (r) => r.url);
	const cat = (l: Lhr, id: string) => l.categories[id]?.score ?? 0;
	const script = (l: Lhr) =>
		l.audits["resource-summary"]?.details?.items?.find((i) => i.resourceType === "script")
			?.transferSize ?? 0;
	const rows = [...byUrl].map(([url, rs]) => {
		const m = (f: (l: Lhr) => number) => median(rs.map((r) => f(r.lhr)));
		return [
			new URL(url).pathname,
			m((l) => cat(l, "performance")).toFixed(2),
			m((l) => cat(l, "accessibility")).toFixed(2),
			m((l) => cat(l, "best-practices")).toFixed(2),
			m((l) => cat(l, "seo")).toFixed(2),
			`${(m((l) => l.audits["largest-contentful-paint"]?.numericValue ?? 0) / 1000).toFixed(2)} s`,
			m((l) => l.audits["cumulative-layout-shift"]?.numericValue ?? 0).toFixed(3),
			`${(m(script) / 1024).toFixed(1)} KB`,
		];
	});
	return [
		"| URL | Perf | A11y | BP | SEO | LCP | CLS | JS (transfer) |",
		"|---|---|---|---|---|---|---|---|",
		...rows.map((r) => `| ${r.join(" | ")} |`),
	].join("\n");
}

if (import.meta.main) {
	const origin = process.argv[2] ?? process.env.LHCI_ORIGIN;
	if (!origin) {
		console.error("usage: node scripts/lighthouse.ts <origin>");
		process.exit(2);
	}
	const rc = JSON.parse(readFileSync("lighthouserc.json", "utf8")) as Rc;
	const { config, reason } = effectiveConfig(rc, origin, site.launched);
	console.log(
		reason
			? `lighthouse: is-crawlable and categories:seo off (${reason}); the other SEO audits stay at 1.0`
			: "lighthouse: full SEO = 1.0, is-crawlable included",
	);
	rmSync(".lighthouseci", { recursive: true, force: true });
	mkdirSync(".lighthouseci", { recursive: true });
	const path = join(".lighthouseci", "lighthouserc.effective.json");
	writeFileSync(path, `${JSON.stringify(config, null, "\t")}\n`);
	const run = spawnSync("npx", ["lhci", "autorun", `--config=${path}`], { stdio: "inherit" });
	try {
		// The raw results lhci collected (lhr-*.json), so the table is there when an assertion fails too.
		const runs = readdirSync(".lighthouseci")
			.filter((f) => /^lhr-.*\.json$/.test(f))
			.map((f) => JSON.parse(readFileSync(join(".lighthouseci", f), "utf8")) as Lhr)
			.map((lhr) => ({ url: lhr.requestedUrl ?? lhr.finalDisplayedUrl ?? "", lhr }));
		if (runs.length === 0) throw new Error("no lhr-*.json results");
		const table = summaryTable(runs);
		const note = reason ? `\n\nSEO excludes \`is-crawlable\`: ${reason}.` : "";
		console.log(
			`\nMedian of ${config.ci.collect.numberOfRuns} runs per URL on ${origin}\n${table}${note}`,
		);
		if (process.env.GITHUB_STEP_SUMMARY) {
			appendFileSync(
				process.env.GITHUB_STEP_SUMMARY,
				`### Lighthouse (${origin})\n\n${table}${note}\n`,
			);
		}
	} catch (error) {
		console.error(`lighthouse: no summary (${(error as Error).message})`);
	}
	process.exit(run.status ?? 1);
}
