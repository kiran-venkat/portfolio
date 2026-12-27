/**
 * Zod schemas shared by the content collections (src/content.config.ts), the sync facts helper
 * (src/lib/facts.ts) and the facts gate (scripts/facts-check.ts). Plan §11.
 */
import { z } from "astro/zod";

export const factIdSchema = z
	.string()
	.regex(/^[a-z]+(?:-[a-z0-9]+)+$/, "fact ids look like sp-subs");

export const factSchema = z.object({
	id: factIdSchema,
	/** Short text shown inline (hero, tables). */
	display: z.string().min(1),
	label: z.string().optional(),
	/** The exact sentence allowed when the fact is stated in prose. */
	claim: z.string().min(1),
	caption: z.string().optional(),
	note: z.string().optional(),
	value: z.number().optional(),
	unit: z.string().optional(),
	publicSource: z.object({
		kind: z.enum(["linkedin", "repo"]),
		url: z.url(),
	}),
	status: z.enum(["verified", "unverified"]),
	allowWithCaption: z.boolean().optional(),
	/** Chart rows (e.g. va-waterfall). Shapes differ per fact, so values stay loose. */
	data: z.array(z.record(z.string(), z.union([z.string(), z.number()]))).optional(),
});
export type Fact = z.infer<typeof factSchema>;

export const factsFileSchema = z.array(factSchema).superRefine((facts, ctx) => {
	const seen = new Set<string>();
	for (const f of facts) {
		if (seen.has(f.id)) ctx.addIssue({ code: "custom", message: `duplicate fact id ${f.id}` });
		seen.add(f.id);
		if (f.status === "unverified" && f.allowWithCaption && !f.caption) {
			ctx.addIssue({ code: "custom", message: `${f.id}: allowWithCaption needs a caption` });
		}
	}
});

/** A fact may be rendered when it is verified, or unverified with allowWithCaption (and a caption). */
export function isRenderable(f: Fact): boolean {
	return f.status === "verified" || f.allowWithCaption === true;
}

/** `{fact:id}` tokens in frontmatter text (optionally `{fact:id label|claim|number}`). */
export const FACT_TOKEN = /\{fact:([a-z0-9-]+)(?:\s+(label|claim|number))?\}/g;

/** Every fact id a piece of frontmatter text names through `{fact:…}` tokens. */
export function tokenIds(text: string): string[] {
	return [...text.matchAll(FACT_TOKEN)].map((m) => m[1] ?? "");
}

/** A link in a case study's At a glance block: a site path or an https URL. */
const glanceLinkSchema = z.object({
	label: z.string().min(1),
	href: z.string().regex(/^(\/|https:\/\/)/, "a site path (/…) or an https URL"),
});

/**
 * A case study's plain opener (rework plan §5), rendered by WorkLayout before the depth.
 * Text may carry `{fact:id}` tokens; they render through <Fact>, so no number is typed here.
 */
export const atAGlanceSchema = z.object({
	/** One plain sentence. Also the page's meta description and the OG card's line. */
	whatItIs: z.string().min(1),
	myRole: z.string().min(1),
	/** Three bullets, verbs first. */
	whatIDid: z.array(z.string().min(1)).length(3),
	whyItMattered: z.string().min(1),
	/** 2–3 numbers. `label` overrides the fact's own label (its claim stays the fact's own). */
	keyNumbers: z
		.array(z.object({ id: factIdSchema, label: z.string().min(1).optional() }))
		.min(2)
		.max(3),
	links: z.array(glanceLinkSchema).min(1),
});
export type AtAGlance = z.infer<typeof atAGlanceSchema>;

const workObject = z.object({
	title: z.string().min(1),
	/**
	 * The "What it is" line, kept for listings. May carry {fact:id} tokens; resolved it stays
	 * ≤ 160 characters (tests/unit/work.test.ts), as it feeds meta descriptions.
	 */
	summary: z.string().min(1).max(200),
	order: z.number().int(),
	kind: z.enum(["employer", "personal"]),
	/** "linkedin" or the public repo URL. */
	publicSource: z.union([z.literal("linkedin"), z.url()]),
	repoSha: z
		.string()
		.regex(/^[0-9a-f]{7,40}$/)
		.optional(),
	stack: z.array(z.string()).default([]),
	/** Three fact ids: the home card figure (heroFacts[0]) and the first source marks. The case study shows atAGlance.keyNumbers. */
	heroFacts: z.array(factIdSchema).length(3),
	/** Card title and the invoice's "Project" line, e.g. "The LLM gateway billing engine". */
	project: z.string().min(1),
	/** The figure on the home card (defaults to heroFacts[0]). */
	cardFact: factIdSchema.optional(),
	/** The home card's line. Write numbers as {fact:id}; they render from facts.yaml. */
	cardLine: z.string().optional(),
	pillar: z.enum(["payments", "ai-infra"]),
	/** Path under src/diagrams/, e.g. "gateway-reserve.d2". */
	diagram: z.string().optional(),
	og: z.string().optional(),
	/** Every fact id the page may render (heroFacts and cardFact count as declared). */
	facts: z.array(factIdSchema).default([]),
	/** "coming-soon" pages render a placeholder body and stay noindex. */
	status: z.enum(["coming-soon", "published"]).default("published"),
	atAGlance: atAGlanceSchema,
	/**
	 * "The story in short": about 150 words. Paragraphs are separated by a blank line; a block
	 * whose lines all start with "- " is a bullet list. `{fact:id}` tokens allowed.
	 */
	storyShort: z.string().min(1),
});

/** Every `{fact:…}` token must name a fact the page declares (heroFacts ∪ keyNumbers ∪ facts). */
export const workSchema = workObject.superRefine((d, ctx) => {
	const declared = new Set([
		...d.heroFacts,
		...d.facts,
		...d.atAGlance.keyNumbers.map((k) => k.id),
	]);
	const g = d.atAGlance;
	const texts = [
		d.title,
		d.summary,
		d.cardLine ?? "",
		d.storyShort,
		g.whatItIs,
		g.myRole,
		g.whyItMattered,
		...g.whatIDid,
	];
	for (const id of texts.flatMap(tokenIds)) {
		if (!declared.has(id)) {
			ctx.addIssue({
				code: "custom",
				message: `{fact:${id}} is not in heroFacts, facts or keyNumbers`,
			});
		}
	}
});
export type WorkData = z.infer<typeof workSchema>;

export const noteSchema = z.object({
	title: z.string().min(1),
	date: z.coerce.date(),
	summary: z.string().min(1).max(160),
	tags: z.array(z.string()).default([]),
	relatedWork: z.string().optional(),
	facts: z.array(factIdSchema).default([]),
	chart: z.string().optional(),
	draft: z.boolean().default(false),
});
export type NoteData = z.infer<typeof noteSchema>;
