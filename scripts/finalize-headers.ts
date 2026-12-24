/**
 * CSP script hashes (plan §13): after the build, hash every inline script in dist/**\/*.html and
 * write the hashes into dist/_headers in place of __INLINE_SCRIPT_HASHES__. So script-src needs
 * no 'unsafe-inline': the theme script and Astro's inlined module scripts are allowed by hash,
 * everything else must come from 'self' or GoatCounter.
 *
 *   node scripts/finalize-headers.ts [dist]      (default: dist)
 *
 * Exits 1 when dist/_headers is missing or has no placeholder (so a stale or hand-edited file
 * can't ship without the hashes), or when a page uses an inline event handler (onclick="…"),
 * which a hash can't allow.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const PLACEHOLDER = "__INLINE_SCRIPT_HASHES__";

/** Script types the browser executes; JSON-LD and other data blocks need no hash. */
const EXECUTABLE = new Set(["", "module", "text/javascript", "application/javascript"]);

/** The text of every inline, executable <script> in an HTML document. */
export function inlineScripts(html: string): string[] {
	const out: string[] = [];
	for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
		const attrs = m[1] ?? "";
		if (/\ssrc\s*=/i.test(attrs)) continue;
		const type = (attrs.match(/\stype\s*=\s*["']?([^"'\s>]+)/i)?.[1] ?? "").toLowerCase();
		if (!EXECUTABLE.has(type)) continue;
		out.push(m[2] ?? "");
	}
	return out;
}

/** CSP source expression for a script body: 'sha256-<base64>'. */
export function cspHash(body: string): string {
	return `'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`;
}

/** Inline event handler attributes (onload="…"): CSP hashes can't allow these. */
export function inlineHandlers(html: string): string[] {
	return [...html.matchAll(/<[a-z][^>]*?\s(on[a-z]+)\s*=/gi)].map((m) => m[1] ?? "");
}

function listHtml(dir: string): string[] {
	const out: string[] = [];
	for (const name of readdirSync(dir).sort()) {
		const p = join(dir, name);
		if (statSync(p).isDirectory()) out.push(...listHtml(p));
		else if (name.endsWith(".html")) out.push(p);
	}
	return out;
}

export function finalize(headers: string, pages: readonly { file: string; html: string }[]) {
	if (!headers.includes(PLACEHOLDER)) {
		throw new Error(`_headers has no ${PLACEHOLDER}; is it already finalized?`);
	}
	const handlers = pages.flatMap((p) => inlineHandlers(p.html).map((h) => `${p.file}: ${h}`));
	if (handlers.length > 0) {
		throw new Error(`inline event handlers break the CSP: ${handlers.join(", ")}`);
	}
	const hashes = [...new Set(pages.flatMap((p) => inlineScripts(p.html).map(cspHash)))].sort();
	return { text: headers.replaceAll(PLACEHOLDER, hashes.join(" ")), hashes };
}

if (import.meta.main) {
	const dist = process.argv[2] ?? "dist";
	try {
		const path = join(dist, "_headers");
		const pages = listHtml(dist).map((file) => ({ file, html: readFileSync(file, "utf8") }));
		const { text, hashes } = finalize(readFileSync(path, "utf8"), pages);
		writeFileSync(path, text);
		console.log(
			`headers: passed, ${hashes.length} inline script hash(es) from ${pages.length} pages`,
		);
	} catch (error) {
		console.error(`headers: FAILED, ${(error as Error).message}`);
		process.exit(1);
	}
}
