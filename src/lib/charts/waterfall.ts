/** va-waterfall as rows + a Plot spec (build-time only). Used by the kitchen sink; S6 reuses it. */
import { fact } from "../facts";
import { Plot } from "../plot";

export function waterfallChart() {
	const f = fact("va-waterfall");
	const rows = (f.data ?? []).map((r, i) => ({ i, step: String(r.step), value: Number(r.value) }));
	const options: Plot.PlotOptions = {
		height: 260,
		marginLeft: 210,
		x: { domain: [70, 90], label: "pass rate %", grid: true },
		y: { domain: rows.map((r) => r.step), label: null },
		marks: [
			Plot.ruleX([70]),
			Plot.dot(rows, { x: "value", y: "step", r: 4, className: "plot-ink", fill: "currentColor" }),
			Plot.text(rows, {
				x: "value",
				y: "step",
				text: (d: { value: number }) => d.value.toFixed(1),
				dx: 22,
				className: "plot-text",
			}),
		],
	};
	return { fact: f, rows, options };
}
