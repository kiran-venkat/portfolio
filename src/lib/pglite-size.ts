/**
 * What "Start Postgres" downloads, measured at build from the installed PGlite package: the two
 * WebAssembly modules and the filesystem bundle, gzip-compressed as they travel (the CDN gzips or
 * brotli-compresses wasm; the bundle ships pre-gzipped), plus PGlite's own JavaScript. Brotli on
 * the wasm makes the real transfer a little smaller, so this is an honest upper estimate.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";

let cached: number | null = null;

export function pgliteDownloadBytes(): number {
	if (cached !== null) return cached;
	const require = createRequire(import.meta.url);
	const dist = dirname(require.resolve("@electric-sql/pglite"));
	const files = ["pglite.wasm", "initdb.wasm", "pglite.data", "index.js", "worker/index.js"];
	cached = files.reduce(
		(sum, f) => sum + gzipSync(readFileSync(join(dist, f)), { level: 6 }).length,
		0,
	);
	return cached;
}

/** "5.4 MB" (decimal megabytes, one decimal). */
export function formatMB(bytes: number): string {
	return `${(bytes / 1_000_000).toFixed(1)} MB`;
}
