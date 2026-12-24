/**
 * The voice-agent case study's grader-audit waterfall (va-waterfall), as floating bars on a 70–90 %
 * axis: each adjustment is a bar from the previous pass rate to the new one, the first and last
 * rows are totals (a heavy tick). Build-time only (PlotChart renders it to inline SVG). Every
 * number comes from the fact's data rows; the change column is derived from them.
 */
import { fact } from "../facts";
import { Plot } from "../plot";

type Kind = "total" | "up" | "down" | "flat";
export interface WaterfallRow {
	[key: string]: string | number;
	step: string;
	value: number;
	from: number;
	kind: Kind;
	change: string;
	rate: string;
}

const sign = (d: number) =>
	d > 0 ? `+${d.toFixed(1)}` : d < 0 ? `−${Math.abs(d).toFixed(1)}` : "±0.0";

export function voiceWaterfall() {
	const f = fact("va-waterfall");
	const raw = (f.data ?? []).map((r) => ({ step: String(r.step), value: Number(r.value) }));
	const steps: WaterfallRow[] = raw.map((r, i) => {
		const prev = i === 0 ? r.value : (raw[i - 1]?.value ?? r.value);
		const d = Math.round((r.value - prev) * 10) / 10;
		const kind: Kind = i === 0 ? "total" : d > 0 ? "up" : d < 0 ? "down" : "flat";
		return { ...r, from: prev, kind, change: i === 0 ? "" : sign(d), rate: r.value.toFixed(1) };
	});
	const last = steps[steps.length - 1];
	const rows: WaterfallRow[] = last
		? [
				...steps,
				{
					step: "Restated",
					value: last.value,
					from: last.value,
					kind: "total",
					change: "",
					rate: last.value.toFixed(1),
				},
			]
		: steps;

	const bars = rows.filter((r) => r.kind === "up" || r.kind === "down");
	const ticks = rows.filter((r) => r.kind === "total" || r.kind === "flat");
	const label = (r: WaterfallRow) => (r.change ? `${r.rate} (${r.change})` : r.rate);

	const options: Plot.PlotOptions = {
		width: 540,
		height: 44 * rows.length + 40,
		marginLeft: 12,
		marginRight: 96,
		marginTop: 8,
		marginBottom: 36,
		style: {
			background: "transparent",
			color: "currentColor",
			fontFamily: "var(--font-mono)",
			fontSize: "14px",
		},
		x: {
			domain: [70, 90],
			label: "pass rate %",
			labelAnchor: "right",
			grid: true,
			ticks: [70, 75, 80, 85, 90],
		},
		y: { domain: rows.map((r) => r.step), axis: null, padding: 0 },
		marks: [
			Plot.ruleX([70], { className: "plot-muted" }),
			// Step names above their bars.
			Plot.text(rows, {
				x: 70,
				y: "step",
				text: "step",
				textAnchor: "start",
				dy: -9,
				dx: 4,
				className: "plot-text",
				fontFamily: "var(--font-sans)",
			}),
			...(["up", "down"] as const).map((k) =>
				Plot.barX(
					bars.filter((r) => r.kind === k),
					{
						x1: "from",
						x2: "value",
						y: "step",
						insetTop: 26,
						insetBottom: 6,
						className: k === "up" ? "plot-credit" : "plot-refused",
					},
				),
			),
			Plot.tickX(
				ticks.filter((r) => r.kind === "total"),
				{
					x: "value",
					y: "step",
					insetTop: 22,
					insetBottom: 4,
					strokeWidth: 3,
					className: "plot-ink",
				},
			),
			Plot.tickX(
				ticks.filter((r) => r.kind === "flat"),
				{
					x: "value",
					y: "step",
					insetTop: 24,
					insetBottom: 6,
					strokeWidth: 1.5,
					className: "plot-muted",
				},
			),
			// Value and change at the end of each bar: the sign carries the direction, not only colour.
			Plot.text(rows, {
				x: (d: WaterfallRow) => Math.max(d.from, d.value),
				y: "step",
				text: label,
				textAnchor: "start",
				dx: 8,
				dy: 8,
				className: "plot-text",
			}),
		],
	};
	return { fact: f, rows, options };
}
