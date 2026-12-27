/**
 * OG card content (S14), without astro:content, so unit tests can call it: the copy for static
 * pages (src/data/og.ts) and for collection entries (from their frontmatter). The list itself is
 * src/lib/og/cards.ts.
 */
import { readdirSync } from "node:fs";
import { sep } from "node:path";
import { type PageCopy, proofFromFact } from "../../data/og";
import { site } from "../../data/site";
import { withFacts } from "../text";
import { cardKey, normalizeRoute, pageFileToRoute } from "./routes";
import type { OgCard, OgProof } from "./types";

/** Routed collections: the URL prefix of their pages and the card's document word. */
export const collectionRoutes: Readonly<
	Record<string, { prefix: string; doc: string; proofHeading: string }>
> = {
	work: { prefix: "/work/", doc: "Case study", proofHeading: "Key numbers" },
	notes: { prefix: "/notes/", doc: "Design note", proofHeading: "Measured" },
	// v2 (plan §10): inert until the collection exists. "Prepared for <company>".
	companies: { prefix: "/for/", doc: "Prepared for", proofHeading: "Already built" },
};

/** Small print under the document word; the city is on the home card. */
const FROM = `${site.name} · ${site.role.toLowerCase()}`;
const dateFmt = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "long",
	year: "numeric",
});

function alt(c: Pick<OgCard, "title" | "accent" | "proofs" | "kicker">): string {
	const head = [c.kicker, c.title, c.accent].filter(Boolean).join(" ");
	const proofs = c.proofs.map((p) => [p.figure, p.label].filter(Boolean).join(" ")).join("; ");
	return `${site.name}. ${head} ${proofs}`.trim();
}

export function fromCopy(key: string, route: string | null, copy: PageCopy): OgCard {
	const card = {
		...copy,
		key,
		route,
		from: copy.variant === "statement" ? `${site.name} · ${site.city}, ${site.country}` : FROM,
	};
	return { ...card, alt: alt(card) };
}

/** "github.com/kiran-venkat/llm-gateway@02fd9a7" or "LinkedIn". */
function sourceValue(publicSource: unknown, repoSha: unknown): string | undefined {
	if (publicSource === "linkedin") return "LinkedIn";
	if (typeof publicSource !== "string") return undefined;
	const repo = publicSource.replace(/^https:\/\//, "");
	return typeof repoSha === "string" ? `${repo}@${repoSha.slice(0, 7)}` : repo;
}

const str = (v: unknown) => (typeof v === "string" && v.length > 0 ? v : undefined);
const ids = (v: unknown) =>
	Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

/** A collection entry → its card, reading whichever of the known frontmatter fields it has. */
export function entryCard(
	collection: string,
	id: string,
	data: Record<string, unknown>,
	/** Work slug → project name, so a note's relatedWork reads as a name. */
	projects: Readonly<Record<string, string>> = {},
): OgCard {
	const r = collectionRoutes[collection];
	if (!r) throw new Error(`og: collection ${collection} has no route`);
	const route = normalizeRoute(`${r.prefix}${id}`);
	const meta: { label: string; value: string }[] = [];
	const company = str(data.company); // v2: named in the document word instead
	const role = str(data.role);
	if (role) meta.push({ label: "Role", value: role });
	const project = str(data.project);
	if (project) meta.push({ label: "Project", value: project });
	if (data.date instanceof Date) meta.push({ label: "Dated", value: dateFmt.format(data.date) });
	const related = str(data.relatedWork);
	if (related && !project) meta.push({ label: "From", value: projects[related] ?? related });
	const source = sourceValue(data.publicSource, data.repoSha);
	if (source) meta.push({ label: "Source", value: source });

	// The lead figure: the case study's first key number (with its plain label), else the first
	// hero, card or highlighted fact.
	const glance = (data.atAGlance ?? {}) as { keyNumbers?: { id?: unknown; label?: unknown }[] };
	const key = glance.keyNumbers?.[0];
	const keyId = typeof key?.id === "string" ? key.id : undefined;
	const lead =
		keyId ??
		ids(data.heroFacts)[0] ??
		str(data.cardFact) ??
		ids(data.highlights)[0] ??
		ids(data.facts)[0];
	const summary = str(data.summary);
	const proofs: OgProof[] = lead
		? [proofFromFact(lead, lead === keyId ? str(key?.label) : undefined)]
		: [{ figure: "", label: summary ? withFacts(summary).text : site.headline }];
	const rawTitle = str(data.headline) ?? str(data.title);
	const title = rawTitle ? withFacts(rawTitle).text : id;
	const card: Omit<OgCard, "alt"> = {
		key: cardKey(route),
		route,
		variant: "document",
		doc: company ? `${r.doc} ${company}` : r.doc,
		from: FROM,
		meta: meta.slice(0, 3),
		title,
		proofHeading: lead ? r.proofHeading : "In one line",
		proofs,
	};
	return { ...card, alt: alt(card) };
}

/** Static pages under src/pages (no dynamic segments). Read from disk at build time. */
export function staticPageRoutes(pagesDir = "src/pages"): string[] {
	const files = readdirSync(pagesDir, { recursive: true, encoding: "utf8" });
	const routes = files
		.map((f) => pageFileToRoute(f.split(sep).join("/"), site.internalPaths))
		.filter((r): r is string => r !== null);
	return [...new Set(routes)].sort();
}
