/** An OG card's content (S14). Layout lives in src/lib/og/Card.tsx. */
export interface OgProof {
	/** The figure, set in Commit Mono. Empty for a text-only proof line. */
	figure: string;
	label: string;
	/** The fact the figure comes from (always set when there is a figure). */
	factId?: string | undefined;
}

export interface OgCard {
	key: string;
	/** The page this card belongs to; null for the fallback card. */
	route: string | null;
	/** "statement" is home: headline + the proof strip. "document" is every other page. */
	variant: "statement" | "document";
	/** The document word in the header, in italic serif: "Case study", "Design note". */
	doc: string;
	/** Small print under the document word. */
	from: string;
	/** Header rows on the right: Project, Source, Dated… */
	meta: readonly { label: string; value: string }[];
	/** A short sans line above the title (home: "Backend & full stack engineer:"). */
	kicker?: string | undefined;
	title: string;
	/** Italic accent run after the title (home: "that stay correct at scale."). */
	accent?: string | undefined;
	/** The box heading over the proof ("Amount due"). */
	proofHeading: string;
	/** One proof for a document; the four-figure strip for the statement. */
	proofs: readonly OgProof[];
	/** A green PAID-style pill in the header (home and CV: the availability line). */
	stamp?: string | undefined;
	/** og:image:alt and twitter:image:alt. */
	alt: string;
}
