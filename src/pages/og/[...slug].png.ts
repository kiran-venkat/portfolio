/**
 * OG cards (S14): /og/<route>.png for every page, built at build time. The list comes from
 * src/lib/og/cards.ts (static pages on disk + the routed content collections), so a new page or
 * a v2 company page gets its card with no change here.
 */
import type { APIRoute, GetStaticPaths } from "astro";
import { ogCards } from "../../lib/og/cards";
import { cardPng } from "../../lib/og/render";
import type { OgCard } from "../../lib/og/types";

export const getStaticPaths = (async () =>
	(await ogCards()).map((card) => ({
		params: { slug: card.key },
		props: { card },
	}))) satisfies GetStaticPaths;

export const GET: APIRoute<{ card: OgCard }> = async ({ props, site }) => {
	const { card } = props;
	const origin = site ?? new URL("https://kiranrv.pages.dev");
	// The footer prints the page's own address; home and the fallback print the bare host.
	const path = card.route && card.route !== "/" ? card.route.replace(/\/$/, "") : "";
	const url = `${origin.host}${path}`;
	const png = await cardPng(card, url);
	return new Response(png, { headers: { "Content-Type": "image/png" } });
};
