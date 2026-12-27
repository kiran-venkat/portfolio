/**
 * Surface language (rework plan §3, rules 1–2). The surface layer (the home page, cards and the
 * first screen of each case study) is read by recruiters, hiring managers and founders in 30–90 s,
 * so it carries no statement metaphor in its wording and no engineering jargon. Both may still
 * appear in the depth layer (case-study bodies, the demo, notes), after a plain explanation.
 *
 * Public words only: nothing private belongs here. The e2e gates (tests/e2e/surface.spec.ts, and
 * the home page gate) read these lists.
 */

/** Rule 1: the metaphor is styling only. These phrases leave visible surface copy. */
export const BANNED_SURFACE_WORDS = [
	"Amount due",
	"Balance due",
	"Paid in full",
	"Statement of account",
	"Questions about this statement",
	"Exhibit",
	"Schedule 1",
	"auditor's adjustments",
	"posted in five movements",
	"remit",
] as const;

/** Rule 2: jargon that appears only in case-study bodies and notes, after a plain explanation. */
export const SURFACE_JARGON = [
	"hit@5",
	"mean reciprocal rank",
	"idempotent",
	"idempotency",
	"invariant",
	"journal entry",
	"Dr/Cr",
	"SSE",
	"µcr",
	"deferrable",
	"posting",
] as const;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/**
 * A case-insensitive matcher for one term: whole words only (so "remit" doesn't match inside
 * another word, and "SSE" doesn't match "class"), plurals included, and either apostrophe
 * ("auditor's", "auditor’s").
 */
export function surfaceMatcher(term: string): RegExp {
	const body = escapeRe(term).replace(/'/g, "['’]");
	const start = /^\w/.test(term) ? "\\b" : "";
	// A word-final term also matches its plural ("postings", "invariants").
	const end = /\w$/.test(term) ? "s?\\b" : "";
	return new RegExp(`${start}${body}${end}`, "i");
}

/** Every banned surface word and jargon term found in `text` (empty when the text is clean). */
export function surfaceViolations(text: string): string[] {
	return [...BANNED_SURFACE_WORDS, ...SURFACE_JARGON].filter((t) => surfaceMatcher(t).test(text));
}
