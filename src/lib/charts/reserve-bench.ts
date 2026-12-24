/**
 * The ADR-006 note's chart: reserve p50 latency against worker count, Postgres vs a Redis Lua
 * counter, on log axes. Every number is parsed from the gw-bench-table claim (facts.yaml), so
 * nothing is typed here; the parser throws if the claim's shape changes, which fails the build.
 * The Redis-vs-Postgres throughput ratios in the note's prose are computed from the same rows.
 */
import { fact } from "../facts";
import { Plot } from "../plot";

export interface BenchTable {
	workers: number[];
	pgP50: number[];
	redisP50: number[];
	pgPairs: number[];
	redisPairs: number[];
}

const nums = (s: string, sep: RegExp) =>
	s
		.split(sep)
		.map((x) => Number(x.replace(/,/g, "").trim()))
		.filter((n) => Number.isFinite(n));

function grab(claim: string, re: RegExp, what: string): string {
	const m = claim.match(re);
	if (!m?.[1]) throw new Error(`gw-bench-table: can't find ${what} in the claim`);
	return m[1];
}

/** Parses the gw-bench-table claim into columns (exported for the unit test). */
export function parseBenchClaim(claim: string): BenchTable {
	const t: BenchTable = {
		workers: nums(grab(claim, /\(([\d,\s]+) workers\)/, "the worker counts"), /,\s*/),
		pgP50: nums(grab(claim, /Postgres reserve p50: ([\d.\s/]+) ms/, "Postgres p50"), /\//),
		redisP50: nums(grab(claim, /Redis Lua reserve p50: ([\d.\s/]+) ms/, "Redis p50"), /\//),
		pgPairs: nums(grab(claim, /pairs\/s Postgres ([\d,\s/]+),/, "Postgres pairs/s"), /\//),
		redisPairs: nums(grab(claim, /, Redis ([\d,\s/]+) \(/, "Redis pairs/s"), /\//),
	};
	const n = t.workers.length;
	for (const [k, v] of Object.entries(t)) {
		if (v.length !== n || n === 0)
			throw new Error(`gw-bench-table: ${k} has ${v.length} values, expected ${n}`);
	}
	return t;
}

export interface BenchRow {
	[key: string]: string | number;
	store: string;
	workers: number;
	p50: number;
	pairs: number;
}

export function reserveBench() {
	const f = fact("gw-bench-table");
	const t = parseBenchClaim(f.claim);
	const rows: BenchRow[] = [
		...t.workers.map((w, i) => ({
			store: "Postgres",
			workers: w,
			p50: t.pgP50[i] ?? Number.NaN,
			pairs: t.pgPairs[i] ?? Number.NaN,
		})),
		...t.workers.map((w, i) => ({
			store: "Redis Lua",
			workers: w,
			p50: t.redisP50[i] ?? Number.NaN,
			pairs: t.redisPairs[i] ?? Number.NaN,
		})),
	];
	const first = 0;
	const last = t.workers.length - 1;
	const ratio = (i: number) => (t.redisPairs[i] ?? 0) / (t.pgPairs[i] ?? 1);
	/** Throughput ratios for the prose: "about 13×" with one worker, "over 100×" at the most. */
	const prose = {
		minWorkers: t.workers[first] ?? 0,
		maxWorkers: t.workers[last] ?? 0,
		ratioAtMin: Math.round(ratio(first)),
		ratioAtMaxFloor: Math.floor(ratio(last) / 100) * 100,
		pgP50AtMin: t.pgP50[first] ?? 0,
		pgP50AtMax: t.pgP50[last] ?? 0,
	};
	const pg = rows.filter((r) => r.store === "Postgres");
	const redis = rows.filter((r) => r.store === "Redis Lua");
	const lastOf = (rs: BenchRow[]) => rs.slice(-1);

	const options: Plot.PlotOptions = {
		width: 600,
		height: 340,
		marginLeft: 56,
		marginRight: 96,
		marginTop: 16,
		marginBottom: 44,
		style: {
			background: "transparent",
			color: "currentColor",
			fontFamily: "var(--font-mono)",
			fontSize: "13px",
		},
		x: {
			type: "log",
			label: "concurrent workers on one wallet →",
			labelAnchor: "right",
			ticks: t.workers,
			tickFormat: (d: number) => String(d),
		},
		y: {
			type: "log",
			label: "↑ reserve p50 (ms, log scale)",
			grid: true,
			// Plain numbers, not SI prefixes ("200m").
			tickFormat: (d: number) => String(Number(d.toPrecision(2))),
		},
		marks: [
			Plot.line(pg, { x: "workers", y: "p50", className: "note-line-accent", strokeWidth: 2.5 }),
			Plot.line(redis, {
				x: "workers",
				y: "p50",
				className: "note-line-muted",
				strokeWidth: 2,
				strokeDasharray: "5 4",
			}),
			Plot.dot(pg, { x: "workers", y: "p50", r: 4.5, symbol: "circle", className: "plot-accent" }),
			Plot.dot(redis, {
				x: "workers",
				y: "p50",
				r: 4.5,
				symbol: "square",
				className: "note-dot-hollow",
			}),
			// Series names at the right end, so the legend isn't colour-only.
			Plot.text(lastOf(pg), {
				x: "workers",
				y: "p50",
				text: "store",
				dx: 10,
				textAnchor: "start",
				className: "plot-text",
				fontFamily: "var(--font-sans)",
			}),
			Plot.text(lastOf(redis), {
				x: "workers",
				y: "p50",
				text: "store",
				dx: 10,
				textAnchor: "start",
				className: "plot-text",
				fontFamily: "var(--font-sans)",
			}),
		],
	};
	const tableRows = t.workers.map((w, i) => ({
		workers: w,
		pg: (t.pgP50[i] ?? 0).toFixed(2),
		redis: (t.redisP50[i] ?? 0).toFixed(2),
		pgPairs: (t.pgPairs[i] ?? 0).toLocaleString("en-US"),
		redisPairs: (t.redisPairs[i] ?? 0).toLocaleString("en-US"),
	}));
	return { fact: f, table: t, rows, tableRows, options, prose };
}
