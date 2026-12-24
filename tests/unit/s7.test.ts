import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
	cspHash,
	finalize,
	inlineHandlers,
	inlineScripts,
	PLACEHOLDER,
} from "../../scripts/finalize-headers.ts";
import { fileFor } from "../../scripts/render-cv-pdf.ts";
import { analyticsEnabled } from "../../src/lib/analytics.ts";
import { article, JOB_TITLE, person, profilePage, serializeJsonLd } from "../../src/lib/jsonld.ts";

describe("finalize-headers", () => {
	const html = [
		"<script>a()</script>",
		'<script type="module">b()</script>',
		'<script type="application/ld+json">{"x":1}</script>',
		'<script src="/x.js"></script>',
		'<script async data-goatcounter="u" src="https://gc.zgo.at/count.v4.js"></script>',
	].join("");

	it("collects only inline, executable scripts", () => {
		expect(inlineScripts(html)).toEqual(["a()", "b()"]);
	});

	it("hashes like the browser does (sha256, base64)", () => {
		expect(cspHash("")).toBe("'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='");
	});

	it("replaces the placeholder with the sorted, unique hashes", () => {
		const { text, hashes } = finalize(`script-src 'self' ${PLACEHOLDER};`, [
			{ file: "a.html", html },
			{ file: "b.html", html: "<script>a()</script>" },
		]);
		expect(hashes).toHaveLength(2);
		expect(text).toBe(`script-src 'self' ${hashes.join(" ")};`);
		expect(text).not.toContain(PLACEHOLDER);
	});

	it("fails without the placeholder, and on inline event handlers", () => {
		expect(() => finalize("script-src 'self';", [])).toThrow(/placeholder|__INLINE/);
		expect(inlineHandlers('<img src="x" onerror="y()">')).toEqual(["onerror"]);
		expect(inlineHandlers('<p data-on="x">based on=it</p>')).toEqual([]);
		expect(() =>
			finalize(PLACEHOLDER, [{ file: "a.html", html: '<button onclick="x()">' }]),
		).toThrow(/a\.html: onclick/);
	});
});

describe("render-cv-pdf static server", () => {
	const root = mkdtempSync(join(tmpdir(), "cv-pdf-"));
	afterAll(() => rmSync(root, { recursive: true, force: true }));
	mkdirSync(join(root, "cv"));
	writeFileSync(join(root, "cv", "index.html"), "cv");
	writeFileSync(join(root, "404.html"), "nf");

	it("maps paths like Cloudflare Pages and refuses to leave the root", () => {
		expect(fileFor(root, "/cv/")).toBe(join(root, "cv", "index.html"));
		expect(fileFor(root, "/cv")).toBe(join(root, "cv", "index.html"));
		expect(fileFor(root, "/404")).toBe(join(root, "404.html"));
		expect(fileFor(root, "/nope/")).toBeNull();
		expect(fileFor(root, "/../../etc/passwd")).toBeNull();
	});
});

describe("JSON-LD", () => {
	const origin = new URL("https://example.test/");

	it("Person: job title, Chennai, GitHub and LinkedIn, and no worksFor", () => {
		const p = person(origin);
		expect(p.jobTitle).toBe(JOB_TITLE);
		expect(p.jobTitle).toBe("Backend & Full Stack Engineer");
		expect(p.address).toMatchObject({ addressLocality: "Chennai", addressCountry: "IN" });
		expect(p.sameAs).toEqual([
			"https://github.com/kiran-venkat",
			"https://www.linkedin.com/in/kiran-venkatachalam/",
		]);
		expect(p).not.toHaveProperty("worksFor");
		expect(JSON.stringify(p).toLowerCase()).not.toContain("now for ai");
	});

	it("ProfilePage wraps the Person", () => {
		const page = profilePage(new URL("/cv/", origin), origin, "CV");
		expect(page["@type"]).toBe("ProfilePage");
		expect(page.mainEntity).toMatchObject({ "@type": "Person", name: "Kiran RV" });
	});

	it("Article has dates, an author and an image", () => {
		const a = article({
			pageUrl: new URL("/notes/x/", origin),
			origin,
			headline: "H",
			description: "D",
			datePublished: new Date("2026-12-24T00:00:00Z"),
			image: new URL("/og/default.png", origin),
		});
		expect(a).toMatchObject({
			"@type": "Article",
			headline: "H",
			datePublished: "2026-12-24T00:00:00.000Z",
			dateModified: "2026-12-24T00:00:00.000Z",
			image: ["https://example.test/og/default.png"],
			author: { "@type": "Person", name: "Kiran RV" },
		});
	});

	it("serialises safely inside a <script>", () => {
		expect(serializeJsonLd({ x: "</script><b>" })).toBe('{"x":"\\u003c/script>\\u003cb>"}');
	});
});

describe("analyticsEnabled", () => {
	it("is on only when CI marks the build as main's production build", () => {
		expect(analyticsEnabled({ ANALYTICS: "goatcounter" })).toBe(true);
		expect(analyticsEnabled({})).toBe(false);
		expect(analyticsEnabled({ ANALYTICS: "" })).toBe(false);
		expect(analyticsEnabled({ ANALYTICS: "1" })).toBe(false);
	});
});
