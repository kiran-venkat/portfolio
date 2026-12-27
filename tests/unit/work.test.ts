import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
	BANNED_SURFACE_WORDS,
	SURFACE_JARGON,
	surfaceViolations,
} from "../../src/data/surface-language";
import { atAGlanceSchema, tokenIds } from "../../src/lib/schemas";
import { factText, segments, storyBlocks, withFacts } from "../../src/lib/text";

const DIR = "src/content/work";
const entries = readdirSync(DIR)
	.filter((f) => f.endsWith(".mdx"))
	.map((f) => {
		const text = readFileSync(`${DIR}/${f}`, "utf8");
		return { file: f, fm: parse(text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "") };
	});

describe("frontmatter {fact:id} tokens", () => {
	it("split into text and facts, with modes", () => {
		expect(segments("for {fact:sp-products number} SaaS, {fact:sp-subs label}.")).toEqual([
			{ text: "for " },
			{ id: "sp-products", mode: "number" },
			{ text: " SaaS, " },
			{ id: "sp-subs", mode: "label" },
			{ text: "." },
		]);
	});

	it("resolve to the fact's own text", () => {
		expect(factText("sp-products", "number")).toBe("4");
		expect(factText("sp-subs", "label")).toBe("775K+ subscriptions on the platform");
		expect(withFacts("serving {fact:sp-products}.").text).toBe("serving 4 products.");
		expect(() => factText("gw-500-100", "number")).toThrow(/no single leading number/);
		expect(tokenIds("{fact:a-b} and {fact:c-d claim}")).toEqual(["a-b", "c-d"]);
	});

	it("story blocks: paragraphs and bullet lists", () => {
		expect(storyBlocks("One\ntwo.\n\n- a;\n- b.\n\nEnd.")).toEqual([
			{ kind: "p", text: "One two." },
			{ kind: "ul", items: ["a;", "b."] },
			{ kind: "p", text: "End." },
		]);
	});
});

describe("work entries (rework plan §5)", () => {
	it("all three have an At a glance block and a story in short", () => {
		expect(entries).toHaveLength(3);
		for (const e of entries) {
			expect(() => atAGlanceSchema.parse(e.fm.atAGlance), e.file).not.toThrow();
			expect(String(e.fm.storyShort).length, e.file).toBeGreaterThan(400);
			expect(e.fm.tldr, `${e.file}: the TL;DR duplicates At a glance`).toBeUndefined();
		}
	});

	it("summaries and What it is lines stay ≤ 160 characters once resolved (meta descriptions)", () => {
		for (const e of entries) {
			expect(withFacts(e.fm.summary).text.length, e.file).toBeLessThanOrEqual(160);
			expect(withFacts(e.fm.atAGlance.whatItIs).text.length, e.file).toBeLessThanOrEqual(160);
		}
	});

	it("the story is about 150 words", () => {
		for (const e of entries) {
			const words = withFacts(e.fm.storyShort).text.split(/\s+/).filter(Boolean).length;
			expect(words, e.file).toBeGreaterThan(90);
			expect(words, e.file).toBeLessThan(200);
		}
	});
});

describe("surface language (rework plan §3)", () => {
	it("lists the plan's rule 1 and rule 2 terms", () => {
		expect(BANNED_SURFACE_WORDS).toContain("Amount due");
		expect(SURFACE_JARGON).toContain("hit@5");
	});

	it("matches whole words, plurals and either apostrophe", () => {
		expect(surfaceViolations("The auditor’s adjustments")).toEqual(["auditor's adjustments"]);
		expect(surfaceViolations("postings and invariants")).toEqual(["invariant", "posting"]);
		expect(surfaceViolations("Server-Sent Events, classes, remittance, posted")).toEqual([]);
		expect(surfaceViolations("SSE streams; 0.905 hit@5")).toEqual(["hit@5", "SSE"]);
	});
});
