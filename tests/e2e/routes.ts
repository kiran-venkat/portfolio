import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

/** Every HTML page in dist/ as a route ("/", "/cv/", "/404.html"), sorted. Run after a build. */
export function builtRoutes(dist = "dist"): string[] {
	const walk = (dir: string): string[] =>
		readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
			const p = join(dir, d.name);
			return d.isDirectory() ? walk(p) : d.name.endsWith(".html") ? [p] : [];
		});
	return walk(dist)
		.map((f) => `/${relative(dist, f).split(sep).join("/")}`)
		.map((r) => (r.endsWith("/index.html") ? r.slice(0, -"index.html".length) : r))
		.sort();
}
