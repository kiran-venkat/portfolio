/**
 * The retrieval note's chart: paired differences in mean reciprocal rank against vector-only
 * search on the dev split, each with its confidence interval (dot and whisker). Zero is the
 * vector-only default. Numbers are parsed from the rag-hybrid and rag-rerank claims in
 * facts.yaml; the parser throws if a claim's shape changes, which fails the build.
 */
import { fact } from "../facts";
import { Plot } from "../plot";

/** "−0.158" / "+0.004" → number (claims use the Unicode minus sign). */
const num = (s: string) => Number(s.replace("−", "-").replace("+", ""));
const N = "([+−-]?\\d+(?:\\.\\d+)?)";

export interface DeltaRow {
	[key: string]: string | number;
	config: string;
	delta: number;
	lo: number;
	hi: number;
	outcome: string;
}

/** Exported for the unit test. */
export function parseHybrid(claim: string) {
	const m = claim.match(
		new RegExp(
			`mean reciprocal rank ${N} against vector-only ${N}, a paired difference of ${N} \\[95% CI ${N}, ${N}\\]`,
		),
	);
	if (!m) throw new Error("rag-hybrid: claim shape changed");
	const [, hybrid = "", vector = "", delta = "", lo = "", hi = ""] = m;
	return { hybrid: num(hybrid), vector: num(vector), delta: num(delta), lo: num(lo), hi: num(hi) };
}

/** Exported for the unit test. */
export function parseRerank(claim: string) {
	const m = claim.match(new RegExp(`on dev \\(${N} \\[${N}, ${N}\\]\\)`));
	if (!m) throw new Error("rag-rerank: claim shape changed");
	const [, delta = "", lo = "", hi = ""] = m;
	return { delta: num(delta), lo: num(lo), hi: num(hi) };
}

const outcomeOf = (lo: number, hi: number) =>
	hi < 0
		? "Worse: the interval is below zero"
		: lo > 0
			? "Better: the interval is above zero"
			: "No measurable change: the interval spans zero";

const signed = (d: number) =>
	d > 0 ? `+${d.toFixed(3)}` : d < 0 ? `−${Math.abs(d).toFixed(3)}` : d.toFixed(3);

export function retrievalDeltas() {
	const h = parseHybrid(fact("rag-hybrid").claim);
	const r = parseRerank(fact("rag-rerank").claim);
	const rows: DeltaRow[] = [
		{ config: "Hybrid search (RRF)", ...h, outcome: outcomeOf(h.lo, h.hi) },
		{ config: "Reranker on vector results", ...r, outcome: outcomeOf(r.lo, r.hi) },
	].map(({ config, delta, lo, hi, outcome }) => ({ config, delta, lo, hi, outcome }));

	const pad = 0.05;
	const lo = Math.min(...rows.map((x) => x.lo), 0) - pad;
	const hi = Math.max(...rows.map((x) => x.hi), 0) + pad;
	const label = (d: DeltaRow) => `${signed(d.delta)} [${signed(d.lo)}, ${signed(d.hi)}]`;

	const options: Plot.PlotOptions = {
		width: 600,
		height: 220,
		marginLeft: 12,
		marginRight: 12,
		marginTop: 28,
		marginBottom: 48,
		style: {
			background: "transparent",
			color: "currentColor",
			fontFamily: "var(--font-mono)",
			fontSize: "13px",
		},
		x: {
			domain: [lo, hi],
			label: "paired difference in mean reciprocal rank vs vector-only (dev) →",
			labelAnchor: "right",
			grid: true,
			tickFormat: (d: number) => signed(d).replace(/0+$/, "").replace(/\.$/, ""),
		},
		y: { domain: rows.map((d) => d.config), axis: null, padding: 0.3 },
		marks: [
			// Zero is the vector-only default every challenger had to beat.
			Plot.ruleX([0], { className: "plot-ink", strokeWidth: 1.5 }),
			Plot.text([0], {
				x: 0,
				frameAnchor: "top",
				dy: -18,
				text: () => "vector-only",
				className: "plot-text",
				fontFamily: "var(--font-sans)",
			}),
			Plot.text(rows, {
				x: lo,
				y: "config",
				text: (d: DeltaRow) => `${d.config}: ${label(d)}`,
				textAnchor: "start",
				dy: -16,
				dx: 4,
				className: "plot-text",
				fontFamily: "var(--font-sans)",
			}),
			Plot.ruleY(rows, {
				x1: "lo",
				x2: "hi",
				y: "config",
				strokeWidth: 2.5,
				className: "plot-ink",
			}),
			Plot.tickX(rows, {
				x: "lo",
				y: "config",
				insetTop: 8,
				insetBottom: 8,
				strokeWidth: 2,
				className: "plot-ink",
			}),
			Plot.tickX(rows, {
				x: "hi",
				y: "config",
				insetTop: 8,
				insetBottom: 8,
				strokeWidth: 2,
				className: "plot-ink",
			}),
			Plot.dot(rows, { x: "delta", y: "config", r: 5.5, className: "plot-accent" }),
		],
	};
	const tableRows = rows.map((d) => ({
		config: d.config,
		delta: signed(d.delta),
		ci: `${signed(d.lo)} to ${signed(d.hi)}`,
		outcome: d.outcome,
	}));
	return { rows, tableRows, options, hybrid: h, rerank: r };
}
