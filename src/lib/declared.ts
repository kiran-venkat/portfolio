import type { NoteData, WorkData } from "./schemas";

/**
 * The facts a page may render, in mark order: heroFacts first, then the At a glance key numbers,
 * then facts[] (deduplicated).
 */
export function declaredFactsFor(
	d: Pick<WorkData, "heroFacts" | "facts" | "atAGlance"> | Pick<NoteData, "facts">,
): string[] {
	const hero = "heroFacts" in d ? d.heroFacts : [];
	const keys = "atAGlance" in d ? d.atAGlance.keyNumbers.map((k) => k.id) : [];
	return [...new Set([...hero, ...keys, ...d.facts])];
}
