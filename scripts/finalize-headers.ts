/**
 * CSP for Cloudflare Pages (plan §13), finalized after the build in dist/_headers:
 *
 * 1. Script hashes: hash every inline script in dist/**\/*.html and write the hashes in place of
 *    __INLINE_SCRIPT_HASHES__. So script-src needs no 'unsafe-inline': the theme script and
 *    Astro's inlined module scripts are allowed by hash, everything else must come from 'self' or
 *    GoatCounter.
 * 2. The WebAssembly policy: the site-wide policy (the one Content-Security-Policy line that
 *    carries the hash placeholder, in public/_headers) is the single source. The policy for the
 *    demo's Postgres panel is derived from it by adding 'wasm-unsafe-eval' to script-src, and
 *    written in place of __CSP_WASM__. So the two can't drift, and only the rules that need
 *    WebAssembly (/demo/* and the PGlite worker script) allow it. Cloudflare joins duplicate
 *    headers with commas (a browser then enforces both policies), so every rule that sets
 *    __CSP_WASM__ must first detach the site-wide one with "! Content-Security-Policy".
 *
 *   node scripts/finalize-headers.ts [dist]      (default: dist)
 *
 * Exits 1 when dist/_headers is missing or lacks a placeholder (so a stale or hand-edited file
 * can't ship without the hashes), when a __CSP_WASM__ rule doesn't detach the site-wide policy,
 * when the site-wide policy already allows WebAssembly, or when a page uses an inline event
 * handler (onclick="…"), which a hash can't allow.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const PLACEHOLDER = "__INLINE_SCRIPT_HASHES__";
export const WASM_PLACEHOLDER = "__CSP_WASM__";
const WASM = "'wasm-unsafe-eval'";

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

/** The site-wide policy with 'wasm-unsafe-eval' added to script-src (right after 'self'). */
export function withWasm(policy: string): string {
	const directives = policy.split(";").map((d) => d.trim());
	const i = directives.findIndex((d) => /^script-src\s/.test(d));
	const script = directives[i];
	if (script === undefined) throw new Error("the site-wide CSP has no script-src");
	if (script.includes(WASM)) {
		throw new Error(
			`the site-wide CSP already has ${WASM}; keep it to the ${WASM_PLACEHOLDER} rules`,
		);
	}
	const [name, ...sources] = script.split(/\s+/);
	const at = sources[0] === "'self'" ? 1 : 0;
	sources.splice(at, 0, WASM);
	directives[i] = [name, ...sources].join(" ");
	return directives.filter(Boolean).join("; ");
}

/** Rules in a _headers file: a path line followed by its indented header lines. */
function rules(headers: string): { path: string; lines: string[] }[] {
	const out: { path: string; lines: string[] }[] = [];
	for (const line of headers.split("\n")) {
		if (/^\S/.test(line) && !line.startsWith("#")) out.push({ path: line.trim(), lines: [] });
		else if (/^\s+\S/.test(line)) out.at(-1)?.lines.push(line.trim());
	}
	return out;
}

const CSP_LINE = /^Content-Security-Policy:\s*(.*)$/;

/** Resolve __CSP_WASM__ from the site-wide policy line; check each such rule detaches it first. */
export function deriveWasmPolicy(headers: string): string {
	if (!headers.includes(WASM_PLACEHOLDER)) {
		throw new Error(`_headers has no ${WASM_PLACEHOLDER}; is it already finalized?`);
	}
	const all = rules(headers);
	const site = all.flatMap((r) =>
		r.lines.flatMap((l) => {
			const v = l.match(CSP_LINE)?.[1];
			return v?.includes(PLACEHOLDER) ? [v] : [];
		}),
	);
	if (site.length !== 1) {
		throw new Error(`expected one site-wide CSP line with ${PLACEHOLDER}, found ${site.length}`);
	}
	for (const r of all) {
		const at = r.lines.findIndex((l) => l.includes(WASM_PLACEHOLDER));
		if (at === -1) continue;
		const detach = r.lines.indexOf("! Content-Security-Policy");
		if (detach === -1 || detach > at) {
			throw new Error(
				`${r.path}: detach the site-wide policy ("! Content-Security-Policy") before ${WASM_PLACEHOLDER}`,
			);
		}
	}
	return headers.replaceAll(WASM_PLACEHOLDER, withWasm(site[0] ?? ""));
}

export function finalize(headers: string, pages: readonly { file: string; html: string }[]) {
	if (!headers.includes(PLACEHOLDER)) {
		throw new Error(`_headers has no ${PLACEHOLDER}; is it already finalized?`);
	}
	const derived = deriveWasmPolicy(headers);
	const handlers = pages.flatMap((p) => inlineHandlers(p.html).map((h) => `${p.file}: ${h}`));
	if (handlers.length > 0) {
		throw new Error(`inline event handlers break the CSP: ${handlers.join(", ")}`);
	}
	const hashes = [...new Set(pages.flatMap((p) => inlineScripts(p.html).map(cspHash)))].sort();
	return { text: derived.replaceAll(PLACEHOLDER, hashes.join(" ")), hashes };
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
