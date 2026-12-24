/**
 * CV PDF (plan §13): after the build, render /cv with Playwright's Chromium to
 * dist/kiran-rv-cv.pdf, so the PDF never drifts from the page. Then extract the PDF's text to
 * dist/kiran-rv-cv.pdf.txt, which the confidentiality gate scans with everything else.
 *
 *   node scripts/render-cv-pdf.ts [dist]      (default: dist)
 *
 * Exits 1 when the page fails to load, the PDF runs over MAX_PAGES A4 pages, or the text is
 * empty. Serves dist/ itself on a free port, so it never collides with another server.
 */
import { createReadStream, existsSync, statSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize, resolve, sep } from "node:path";
import { chromium } from "@playwright/test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

export const PDF_NAME = "kiran-rv-cv.pdf";
export const MAX_PAGES = 2;

const TYPES: Record<string, string> = {
	".html": "text/html; charset=utf-8",
	".css": "text/css",
	".js": "text/javascript",
	".svg": "image/svg+xml",
	".png": "image/png",
	".woff2": "font/woff2",
	".json": "application/json",
	".xml": "application/xml",
	".txt": "text/plain; charset=utf-8",
};

/** Maps a URL path to a file in root the way Cloudflare Pages does (/cv/ → cv/index.html). */
export function fileFor(root: string, urlPath: string): string | null {
	const clean = normalize(decodeURIComponent(urlPath.split("?")[0] ?? "/"));
	const base = resolve(root);
	const candidate = resolve(join(base, clean));
	if (candidate !== base && !candidate.startsWith(base + sep)) return null;
	for (const p of [candidate, join(candidate, "index.html"), `${candidate}.html`]) {
		if (existsSync(p) && statSync(p).isFile()) return p;
	}
	return null;
}

function serve(root: string): Promise<Server> {
	const server = createServer((req, res) => {
		const file = fileFor(root, req.url ?? "/");
		if (!file) {
			res.writeHead(404).end("not found");
			return;
		}
		res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
		createReadStream(file).pipe(res);
	});
	return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}

/** The PDF's page count and its text, one line per text run that ends a line. */
export async function pdfText(data: Uint8Array): Promise<{ pages: number; text: string }> {
	const doc = await getDocument({ data, useSystemFonts: false }).promise;
	const out: string[] = [];
	for (let n = 1; n <= doc.numPages; n++) {
		const content = await (await doc.getPage(n)).getTextContent();
		let line = "";
		for (const item of content.items) {
			if (!("str" in item)) continue;
			line += item.str;
			if (item.hasEOL) {
				out.push(line);
				line = "";
			}
		}
		if (line) out.push(line);
		out.push(`--- page ${n} ---`);
	}
	const pages = doc.numPages;
	await doc.cleanup();
	return { pages, text: `${out.join("\n")}\n` };
}

export async function render(dist: string): Promise<{ pages: number; bytes: number }> {
	const server = await serve(dist);
	const { port } = server.address() as AddressInfo;
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage();
		const errors: string[] = [];
		page.on("pageerror", (e) => errors.push(e.message));
		// Third-party analytics has no place in a PDF render.
		await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
		const res = await page.goto(`http://127.0.0.1:${port}/cv/`, { waitUntil: "networkidle" });
		if (res?.status() !== 200) throw new Error(`/cv/ returned ${res?.status()}`);
		await page.emulateMedia({ media: "print", colorScheme: "light" });
		await page.evaluate(() => document.fonts.ready);
		if (errors.length > 0) throw new Error(`page errors on /cv/: ${errors.join("; ")}`);
		const pdf = await page.pdf({ format: "A4", preferCSSPageSize: true, printBackground: true });
		writeFileSync(join(dist, PDF_NAME), pdf);
		const { pages, text } = await pdfText(new Uint8Array(pdf));
		writeFileSync(join(dist, `${PDF_NAME}.txt`), text);
		if (text.replace(/--- page \d+ ---/g, "").trim().length < 500) {
			throw new Error("the PDF has almost no text; is the CV rendering?");
		}
		return { pages, bytes: pdf.byteLength };
	} finally {
		await browser.close();
		server.close();
	}
}

if (import.meta.main) {
	const dist = process.argv[2] ?? "dist";
	try {
		const { pages, bytes } = await render(dist);
		const summary = `${PDF_NAME}: ${pages} A4 page(s), ${(bytes / 1024).toFixed(1)} KB`;
		if (pages > MAX_PAGES) {
			console.error(`cv-pdf: FAILED, ${summary}; the CV must fit on ${MAX_PAGES}`);
			process.exit(1);
		}
		console.log(`cv-pdf: passed, ${summary}; text in ${PDF_NAME}.txt`);
	} catch (error) {
		console.error(`cv-pdf: FAILED, ${(error as Error).message}`);
		process.exit(1);
	}
}
