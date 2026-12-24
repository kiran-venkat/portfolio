/**
 * OG card copy for the static pages (S14). Pages built from a content collection (work, notes,
 * and v2's companies) take their copy from their frontmatter instead: see src/lib/og/cards.ts.
 * Numbers come from facts (plan §2 rule 5); none are typed here.
 */
import { fact } from "../lib/facts";
import type { OgCard, OgProof } from "../lib/og/types";
import { site } from "./site";

export type PageCopy = Omit<OgCard, "key" | "route" | "alt" | "from">;

/** A fact as a proof line: its display, and its label (or an override). */
export function proofFromFact(id: string, label?: string): OgProof {
	const f = fact(id);
	return { figure: f.display, label: label ?? f.label ?? f.claim, factId: id };
}

/** "Backend & full stack engineer: payments, … infrastructure that stay correct at scale." */
function splitHeadline(headline: string) {
	const [kicker = "", rest = headline] = headline.split(/:\s+/, 2);
	const at = rest.lastIndexOf(" that ");
	return at > 0
		? { kicker: `${kicker}:`, title: rest.slice(0, at), accent: rest.slice(at + 1) }
		: { kicker: `${kicker}:`, title: rest, accent: undefined };
}

const h = splitHeadline(site.headline);

/** Home (plan §4 headline) and the fallback card. */
export const homeCopy: PageCopy = {
	variant: "statement",
	doc: "Statement of account",
	meta: [],
	kicker: h.kicker,
	title: h.title,
	accent: h.accent,
	proofHeading: "Summary",
	// The home proof strip (plan §4), with its labels.
	proofs: [
		proofFromFact("sp-subs"),
		proofFromFact("sp-events"),
		proofFromFact("gw-500-100", "parallel debits on a 100-credit wallet: exactly 100 succeed"),
		proofFromFact("va-audit", "my voice agent’s pass rate after I audited my own grader"),
	],
	stamp: site.availability,
};

/** Keyed by route. A static page missing here gets the home copy (and a build warning). */
export const pageCopy: Readonly<Record<string, PageCopy>> = {
	"/": homeCopy,
	"/cv/": {
		variant: "document",
		doc: "Curriculum vitae",
		meta: [{ label: "Format", value: "web page and PDF" }],
		title: `${site.name}: ${site.role.toLowerCase()} for payments, billing and AI infrastructure.`,
		proofHeading: "Tenure",
		proofs: [
			proofFromFact(
				"sp-tenure",
				`on SparrowPay, SurveySparrow’s billing platform for ${fact("sp-products").display}`,
			),
		],
		stamp: site.availability,
	},
	"/demo/overspend/": {
		variant: "document",
		doc: "Live demo",
		meta: [
			{ label: "Project", value: "The LLM gateway billing engine" },
			{ label: "Runs", value: "in your browser" },
		],
		title: "Try to overspend this wallet.",
		proofHeading: "Amount due",
		proofs: [proofFromFact("gw-500-100")],
	},
	"/notes/": {
		variant: "document",
		doc: "Design notes",
		meta: [{ label: "Feed", value: "/rss.xml" }],
		title: "The decisions behind the ledger, the webhooks, the evals and the retrieval.",
		proofHeading: "For example",
		proofs: [proofFromFact("gw-guess")],
	},
};
