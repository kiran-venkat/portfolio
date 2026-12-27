import { fact, splitDisplay } from "./facts";
import { FACT_TOKEN } from "./schemas";

export type FactMode = "display" | "label" | "claim" | "number";

/** A piece of frontmatter text: plain text, or one `{fact:id}` token. */
export type Segment = { text: string } | { id: string; mode: FactMode };

/** The leading number of a fact's display ("4" from "4 products"); throws if it has none. */
export function factNumber(id: string): string {
	const f = fact(id);
	const m = f.display.match(/[0-9][0-9,]*(?:\.[0-9]+)?/);
	if (!m || !splitDisplay(f.display)) {
		throw new Error(`{fact:${id} number}: "${f.display}" has no single leading number`);
	}
	return m[0];
}

/** The plain text a token stands for. */
export function factText(id: string, mode: FactMode = "display"): string {
	const f = fact(id);
	if (mode === "claim") return f.claim;
	if (mode === "number") return factNumber(id);
	if (mode === "label" && f.label) return `${f.display} ${f.label}`;
	return f.display;
}

/**
 * Splits text on `{fact:id}` tokens (also `{fact:id label}`, `{fact:id claim}` and
 * `{fact:id number}`), so a component can render each token through <Fact>.
 */
export function segments(text: string): Segment[] {
	const out: Segment[] = [];
	let at = 0;
	for (const m of text.matchAll(FACT_TOKEN)) {
		const i = m.index ?? 0;
		if (i > at) out.push({ text: text.slice(at, i) });
		out.push({ id: m[1] ?? "", mode: (m[2] as FactMode | undefined) ?? "display" });
		at = i + m[0].length;
	}
	if (at < text.length) out.push({ text: text.slice(at) });
	return out;
}

/** Replaces {fact:id} tokens with the fact's text, so frontmatter text never types a number. */
export function withFacts(text: string): { text: string; ids: string[] } {
	const ids: string[] = [];
	const out = segments(text)
		.map((s) => {
			if ("text" in s) return s.text;
			ids.push(s.id);
			return factText(s.id, s.mode);
		})
		.join("");
	return { text: out, ids };
}

/** "The story in short" as blocks: paragraphs (blank-line separated) and bullet lists ("- "). */
export type StoryBlock = { kind: "p"; text: string } | { kind: "ul"; items: string[] };

export function storyBlocks(markdown: string): StoryBlock[] {
	return markdown
		.trim()
		.split(/\n\s*\n/)
		.map((block) => {
			const lines = block
				.split("\n")
				.map((l) => l.trim())
				.filter(Boolean);
			if (lines.every((l) => l.startsWith("- "))) {
				return { kind: "ul" as const, items: lines.map((l) => l.slice(2).trim()) };
			}
			return { kind: "p" as const, text: lines.join(" ") };
		});
}
