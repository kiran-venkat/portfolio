/**
 * RSS for the design notes (plan §4, §13): one item per published note, newest first.
 * Item links end in a slash, matching the built /notes/<slug>/ pages.
 */

import { getCollection } from "astro:content";
import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { NOTE_ORDER } from "../data/notes";
import { site } from "../data/site";

export const notesFeed = {
	title: `${site.name} · Design notes`,
	description:
		"Short, opinionated notes on the design decisions behind my payments, billing and AI infrastructure work.",
};

export async function GET(context: APIContext) {
	const rank = (id: string) => (NOTE_ORDER as readonly string[]).indexOf(id);
	// Newest first; notes published the same day keep the reading order.
	const notes = (await getCollection("notes", ({ data }) => !data.draft)).sort(
		(a, b) => b.data.date.getTime() - a.data.date.getTime() || rank(a.id) - rank(b.id),
	);
	const origin = context.site ?? new URL("https://kiranrv.pages.dev");
	return rss({
		...notesFeed,
		site: origin,
		xmlns: { atom: "http://www.w3.org/2005/Atom" },
		items: notes.map((n) => ({
			title: n.data.title,
			description: n.data.summary,
			pubDate: n.data.date,
			link: `/notes/${n.id}/`,
			categories: n.data.tags,
		})),
		customData: `<language>en</language><atom:link href="${new URL("/rss.xml", origin).href}" rel="self" type="application/rss+xml"/>`,
		trailingSlash: true,
	});
}
