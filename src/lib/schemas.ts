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

export const workSchema = z.object({
	title: z.string().min(1),
	/** ≤ 160 characters: meta description and card line. */
	summary: z.string().min(1).max(160),
	order: z.number().int(),
	kind: z.enum(["employer", "personal"]),
	/** "linkedin" or the public repo URL. */
	publicSource: z.union([z.literal("linkedin"), z.url()]),
	repoSha: z
		.string()
		.regex(/^[0-9a-f]{7,40}$/)
		.optional(),
	stack: z.array(z.string()).default([]),
	/** Three fact ids for the invoice header. */
	heroFacts: z.array(factIdSchema).length(3),
	/** Card title and the invoice's "Project" line, e.g. "The LLM gateway billing engine". */
	project: z.string().min(1),
	/** The figure on the home card (defaults to heroFacts[0]). */
	cardFact: factIdSchema.optional(),
	/** The home card's line. Write numbers as {fact:id}; they render from facts.yaml. */
	cardLine: z.string().optional(),
	/** Invoice "In three lines" box. */
	tldr: z.array(z.string()).optional(),
	pillar: z.enum(["payments", "ai-infra"]),
	/** Path under src/diagrams/, e.g. "gateway-reserve.d2". */
	diagram: z.string().optional(),
	og: z.string().optional(),
	/** Every fact id the page may render (heroFacts and cardFact count as declared). */
	facts: z.array(factIdSchema).default([]),
	/** "coming-soon" pages render a placeholder body and stay noindex. */
	status: z.enum(["coming-soon", "published"]).default("published"),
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
