/**
 * Content collections (plan §11). No `companies` collection: per-company pages are v2 (plan §10).
 */
import { defineCollection } from "astro:content";
import { file, glob } from "astro/loaders";
import { factSchema, noteSchema, workSchema } from "./lib/schemas";

const work = defineCollection({
	loader: glob({ pattern: "*.mdx", base: "./src/content/work" }),
	schema: workSchema,
});

const notes = defineCollection({
	loader: glob({ pattern: "*.mdx", base: "./src/content/notes" }),
	schema: noteSchema,
});

const facts = defineCollection({
	loader: file("src/data/facts.yaml"),
	schema: factSchema,
});

export const collections = { work, notes, facts };
