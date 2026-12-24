/**
 * Observable Plot rendered at build time (plan §3): Plot runs against a linkedom document and
 * returns an SVG string. Zero runtime JS. Colours: pass className on marks and style them with
 * the tokens (see .plot-* rules in PlotChart), because SVG presentation attributes can't read
 * CSS variables.
 */
import * as Plot from "@observablehq/plot";
import { parseHTML } from "linkedom";

export { Plot };

export function renderPlot(options: Plot.PlotOptions): string {
	const { document } = parseHTML("<!doctype html><html><body></body></html>");
	const node = Plot.plot({ ...options, document: document as unknown as Document });
	const html = (node as unknown as { outerHTML: string }).outerHTML;
	// The chart is one image (role="img" + its label; the data table is the text alternative).
	// Plot labels its <g> layers ("dot", "rule"), which ARIA prohibits on generic elements.
	return html
		.replace(/(<g\b[^>]*?)\saria-(?:label|description)="[^"]*"/g, "$1")
		.replace(/^<svg\b(?![^>]*\srole=)/, '<svg role="img"');
}
