/**
 * JSON-LD for the Seo component (plan §13): a Person (inside a ProfilePage on / and /cv) and an
 * Article for each design note. Pure functions of site.ts, so they're unit-tested.
 *
 * The Person has no worksFor on purpose: it would imply current employment and dates.
 */
import { site } from "../data/site";

export type JsonLd = Record<string, unknown>;

/** The job title used in structured data and on the CV. */
export const JOB_TITLE = "Backend & Full Stack Engineer";

const personId = (origin: URL) => new URL("/#person", origin).href;

export function person(origin: URL): JsonLd {
	return {
		"@type": "Person",
		"@id": personId(origin),
		name: site.name,
		jobTitle: JOB_TITLE,
		description: site.headline,
		url: new URL("/", origin).href,
		address: {
			"@type": "PostalAddress",
			addressLocality: site.city,
			addressCountry: "IN",
		},
		sameAs: [site.github, site.linkedin],
		knowsAbout: [
			"Payments",
			"Subscription billing",
			"Stripe Billing",
			"Usage-based billing",
			"Double-entry ledgers",
			"PostgreSQL",
			"Redis",
			"TypeScript",
			"Node.js",
			"NestJS",
			"Python",
			"FastAPI",
			"React",
			"LLM infrastructure",
			"LLM evaluation",
			"Retrieval-augmented generation",
			"Voice AI agents",
		],
	};
}

/** A ProfilePage whose main entity is the Person (Google's "Profile page" rich result). */
export function profilePage(pageUrl: URL, origin: URL, name: string): JsonLd {
	return {
		"@context": "https://schema.org",
		"@type": "ProfilePage",
		"@id": pageUrl.href,
		url: pageUrl.href,
		name,
		mainEntity: person(origin),
	};
}

export function article(opts: {
	pageUrl: URL;
	origin: URL;
	headline: string;
	description: string;
	datePublished: Date;
	dateModified?: Date | undefined;
	image?: URL | undefined;
}): JsonLd {
	const { pageUrl, origin, headline, description, datePublished, dateModified, image } = opts;
	return {
		"@context": "https://schema.org",
		"@type": "Article",
		"@id": pageUrl.href,
		mainEntityOfPage: pageUrl.href,
		headline,
		description,
		datePublished: datePublished.toISOString(),
		dateModified: (dateModified ?? datePublished).toISOString(),
		...(image ? { image: [image.href] } : {}),
		author: { "@type": "Person", "@id": personId(origin), name: site.name, url: origin.href },
	};
}

/** Serialises JSON-LD for an inline <script>: "<" is escaped so the text can't close the tag. */
export function serializeJsonLd(data: JsonLd | readonly JsonLd[]): string {
	return JSON.stringify(data).replace(/</g, "\\u003c");
}
