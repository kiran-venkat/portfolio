/**
 * The text of every OG card (S14), as JSON. A card's words are pixels in its PNG, so the
 * confidentiality gate (which scans dist/**\/*.json) reads them here; the e2e tests use it to
 * check that every page's og:image exists. Noindex (public/_headers).
 */
import type { APIRoute } from "astro";
import { ogCards } from "../../lib/og/cards";
import { cardPath } from "../../lib/og/routes";

export const GET: APIRoute = async () => {
	const cards = (await ogCards()).map((c) => ({
		route: c.route,
		image: cardPath(c.key),
		doc: c.doc,
		from: c.from,
		meta: c.meta,
		stamp: c.stamp ?? null,
		kicker: c.kicker ?? null,
		title: c.title,
		accent: c.accent ?? null,
		proofHeading: c.proofHeading,
		proofs: c.proofs,
		alt: c.alt,
	}));
	return new Response(`${JSON.stringify({ width: 1200, height: 630, cards }, null, "\t")}\n`, {
		headers: { "Content-Type": "application/json" },
	});
};
