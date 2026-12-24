/**
 * Build-time D2 rendering for <Diagram>: runs the d2 binary (CI installs it) on a file in
 * src/diagrams/, with the site's Geist/Instrument Serif TTFs, and returns the SVG markup.
 * Cached by content hash in node_modules/.cache/d2. Colours are re-pointed at the site tokens
 * by src/styles/d2.css, so the one inline SVG follows the light/dark toggle.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = process.cwd();
const cacheDir = join(root, "node_modules/.cache/d2");
const fonts = {
	regular: "src/assets/fonts-ttf/Geist-Regular.ttf",
	bold: "src/assets/fonts-ttf/Geist-SemiBold.ttf",
	semibold: "src/assets/fonts-ttf/Geist-SemiBold.ttf",
	italic: "src/assets/fonts-ttf/InstrumentSerif-Italic.ttf",
};

export interface D2Options {
	layout?: "dagre" | "elk";
	pad?: number;
}

export function renderD2File(name: string, opts: D2Options = {}): string {
	const file = resolve(root, "src/diagrams", name);
	const source = readFileSync(file, "utf8");
	const layout = opts.layout ?? "dagre";
	const pad = opts.pad ?? 24;
	const key = createHash("sha256")
		.update(`${source}\0${layout}\0${pad}\0v1`)
		.digest("hex")
		.slice(0, 16);
	const out = join(cacheDir, `${key}.svg`);
	if (!existsSync(out)) {
		mkdirSync(cacheDir, { recursive: true });
		execFileSync(
			"d2",
			[
				`--layout=${layout}`,
				"--theme=0",
				`--pad=${pad}`,
				`--font-regular=${fonts.regular}`,
				`--font-bold=${fonts.bold}`,
				`--font-semibold=${fonts.semibold}`,
				`--font-italic=${fonts.italic}`,
				file,
				out,
			],
			{ cwd: root, stdio: ["ignore", "ignore", "pipe"] },
		);
	}
	// Drop the XML prolog; keep the outer <svg> (it carries the viewBox).
	return readFileSync(out, "utf8").replace(/^<\?xml[^>]*>\s*/, "");
}
