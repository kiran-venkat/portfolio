import { fact } from "./facts";

/** Replaces {fact:id} tokens with the fact's display, so frontmatter text never types a number. */
export function withFacts(text: string): { text: string; ids: string[] } {
	const ids: string[] = [];
	const out = text.replace(/\{fact:([a-z0-9-]+)\}/g, (_, id: string) => {
		ids.push(id);
		return fact(id).display;
	});
	return { text: out, ids };
}
