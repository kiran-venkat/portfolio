import type { NoteData, WorkData } from "./schemas";

/** The facts a page may render, in mark order: heroFacts first, then facts[] (deduplicated). */
export function declaredFactsFor(
	d: Pick<WorkData, "heroFacts" | "facts"> | Pick<NoteData, "facts">,
): string[] {
	const hero = "heroFacts" in d ? d.heroFacts : [];
	return [...new Set([...hero, ...d.facts])];
}
