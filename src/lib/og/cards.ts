/**
 * Every OG card the build makes (S14): one per static page under src/pages, one per entry of each
 * routed content collection, and the fallback. The endpoint (src/pages/og/[...slug].png.ts) and
 * Seo both read this list, so a page and its card can't drift apart.
 *
 * New pages need no change here: a static page is found on disk, and a collection page is found
 * through its collection. v2's companies collection (plan §10) gets cards at /og/for/<slug>.png as
 * soon as it is defined in src/content.config.ts.
 */
import { type CollectionEntry, getCollection } from "astro:content";
import { collections } from "../../content.config";
import { homeCopy, pageCopy } from "../../data/og";
import { fact } from "../facts";
import { collectionRoutes, entryCard, fromCopy, staticPageRoutes } from "./content";
import { cardKey, DEFAULT_CARD_KEY, normalizeRoute } from "./routes";
import type { OgCard } from "./types";

async function build(): Promise<OgCard[]> {
	const cards: OgCard[] = [fromCopy(DEFAULT_CARD_KEY, null, homeCopy)];
	for (const route of staticPageRoutes()) {
		const copy = pageCopy[route];
		if (!copy)
			console.warn(`[og] no card copy for ${route} in src/data/og.ts; using the home copy`);
		cards.push(fromCopy(cardKey(route), route, copy ?? homeCopy));
	}
	const projects = Object.fromEntries(
		(await getCollection("work")).map((w) => [w.id, w.data.project]),
	);
	for (const name of Object.keys(collections) as (keyof typeof collections)[]) {
		if (!collectionRoutes[name]) continue;
		const entries: CollectionEntry<typeof name>[] = await getCollection(name);
		for (const e of entries) {
			const data = e.data as Record<string, unknown>;
			if (data.draft === true) continue;
			cards.push(entryCard(name, e.id, data, projects));
		}
	}
	const seen = new Set<string>();
	for (const c of cards) {
		if (seen.has(c.key)) throw new Error(`og: two cards share the key ${c.key}`);
		seen.add(c.key);
		// Unknown or unverified ids already throw in fact(); this keeps figures tied to facts.
		for (const p of c.proofs) if (p.factId) fact(p.factId);
	}
	return cards;
}

let memo: Promise<OgCard[]> | undefined;
/** Every card, built once per process. */
export function ogCards(): Promise<OgCard[]> {
	memo ??= build();
	return memo;
}

/** The card for a page, or the fallback card when the page has none (404, kitchen sink). */
export async function cardFor(pathname: string): Promise<OgCard> {
	const cards = await ogCards();
	const route = normalizeRoute(pathname);
	const own = cards.find((c) => c.route === route);
	const fallback = cards.find((c) => c.key === DEFAULT_CARD_KEY);
	if (!fallback) throw new Error("og: the fallback card is missing");
	return own ?? fallback;
}
