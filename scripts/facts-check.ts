/**
 * Facts gate (plan §2 rule 5, §11). Exits 1 when:
 *  - facts.yaml fails its schema (duplicate ids, bad source URLs, …);
 *  - a work/note page names (frontmatter facts[] / heroFacts / atAGlance.keyNumbers / cardFact) an
 *    unknown fact, or an unverified one without allowWithCaption;
 *  - the built site renders such a fact anywhere (every fact-rendering component writes
 *    data-fact="id" or data-facts="id id" into the HTML);
 *  - an MDX page renders, or its source uses <Fact id> or a frontmatter {fact:id} token, a fact
 *    its frontmatter doesn't declare.
 *
 *   node scripts/facts-check.ts [dist] [contentDir] [factsFile]
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";
import { parse } from "yaml";
import { type Fact, factsFileSchema, isRenderable, tokenIds } from "../src/lib/schemas.ts";

export type Problem = { where: string; message: string };

export type MdxPage = {
	/** Route without slashes at the ends, e.g. "work/sparrowpay". */
	route: string;
	file: string;
	declared: string[];
	/** Other ids the frontmatter names (cardFact, shown on home); validated, not declared. */
	refs: string[];
	/** Ids used as <Fact id="…"> in the MDX body, or as {fact:id} tokens in the frontmatter. */
	used: string[];
};

export function loadFacts(text: string): Map<string, Fact> {
	const facts = factsFileSchema.parse(parse(text));
	return new Map(facts.map((f) => [f.id, f]));
}

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---/;

export function readMdxPage(route: string, file: string, text: string): MdxPage {
	const raw = text.match(FRONTMATTER)?.[1] ?? "";
	const fm = (parse(raw) ?? {}) as Record<string, unknown>;
	const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
	const glance = (fm.atAGlance ?? {}) as Record<string, unknown>;
	const keyNumbers = (Array.isArray(glance.keyNumbers) ? glance.keyNumbers : []).map((k) =>
		String((k as Record<string, unknown>)?.id ?? ""),
	);
	const declared = [...new Set([...list(fm.heroFacts), ...keyNumbers, ...list(fm.facts)])];
	const refs = fm.cardFact ? [String(fm.cardFact)] : [];
	const body = text.replace(FRONTMATTER, "");
	const used = [
		...[...body.matchAll(/<Fact\b[^>]*\bid=["']([^"']+)["']/g)].map((m) => m[1] ?? ""),
		...tokenIds(raw),
	];
	return { route, file, declared, refs, used };
}

export function listMdxPages(contentDir: string): MdxPage[] {
	const pages: MdxPage[] = [];
	for (const collection of ["work", "notes"]) {
		const dir = join(contentDir, collection);
		let names: string[] = [];
		try {
			names = readdirSync(dir).filter((n) => n.endsWith(".mdx"));
		} catch {
			continue;
		}
		for (const name of names.sort()) {
			const file = join(dir, name);
			pages.push(
				readMdxPage(`${collection}/${basename(name, ".mdx")}`, file, readFileSync(file, "utf8")),
			);
		}
	}
	return pages;
}

/** Every fact id a built HTML file renders. */
export function renderedFacts(html: string): string[] {
	const ids: string[] = [];
	for (const m of html.matchAll(/\sdata-fact="([^"]+)"/g)) ids.push(m[1] ?? "");
	for (const m of html.matchAll(/\sdata-facts="([^"]*)"/g))
		ids.push(...(m[1] ?? "").split(/\s+/).filter(Boolean));
	return ids;
}

function factProblem(id: string, facts: Map<string, Fact>): string | null {
	const f = facts.get(id);
	if (!f) return `unknown fact id "${id}"`;
	if (!isRenderable(f)) return `fact "${id}" is unverified and has no allowWithCaption`;
	return null;
}

export function listHtml(dir: string): string[] {
	const out: string[] = [];
	const walk = (d: string) => {
		for (const name of readdirSync(d).sort()) {
			const p = join(d, name);
			if (statSync(p).isDirectory()) walk(p);
			else if (name.endsWith(".html")) out.push(p);
		}
	};
	walk(dir);
	return out;
}

/** dist/work/sparrowpay/index.html → "work/sparrowpay". */
export function routeOf(distDir: string, file: string): string {
	return relative(distDir, file)
		.split(sep)
		.join("/")
		.replace(/(^|\/)index\.html$/, "")
		.replace(/\.html$/, "");
}

export function check(
	facts: Map<string, Fact>,
	pages: readonly MdxPage[],
	html: readonly { route: string; text: string }[],
): Problem[] {
	const problems: Problem[] = [];
	const byRoute = new Map(pages.map((p) => [p.route, p]));
	for (const p of pages) {
		for (const id of [...p.declared, ...p.refs]) {
			const why = factProblem(id, facts);
			if (why) problems.push({ where: p.file, message: `declares ${why}` });
		}
		for (const id of p.used) {
			if (!p.declared.includes(id)) {
				problems.push({
					where: p.file,
					message: `uses <Fact id="${id}"> but facts[] doesn't declare it`,
				});
			}
		}
	}
	for (const { route, text } of html) {
		const page = byRoute.get(route);
		for (const id of new Set(renderedFacts(text))) {
			const why = factProblem(id, facts);
			if (why) problems.push({ where: `/${route}`, message: `renders ${why}` });
			else if (page && !page.declared.includes(id)) {
				problems.push({
					where: `/${route}`,
					message: `renders "${id}", which its frontmatter doesn't declare`,
				});
			}
		}
	}
	return problems;
}

export function main(argv: readonly string[]): number {
	const [distDir = "dist", contentDir = "src/content", factsFile = "src/data/facts.yaml"] = argv;
	let facts: Map<string, Fact>;
	try {
		facts = loadFacts(readFileSync(factsFile, "utf8"));
	} catch (error) {
		console.error(`facts: ${factsFile} is invalid: ${(error as Error).message}`);
		return 1;
	}
	const pages = listMdxPages(contentDir);
	let files: string[];
	try {
		files = listHtml(distDir);
	} catch {
		files = [];
	}
	if (files.length === 0) {
		console.error(`facts: no HTML in ${distDir}. Run the build first.`);
		return 1;
	}
	const html = files.map((f) => ({ route: routeOf(distDir, f), text: readFileSync(f, "utf8") }));
	const problems = check(facts, pages, html);
	for (const p of problems) console.error(`${p.where}: ${p.message}`);
	const rendered = new Set(html.flatMap((h) => renderedFacts(h.text)));
	const summary = `${facts.size} facts, ${pages.length} MDX pages, ${files.length} HTML files, ${rendered.size} distinct facts rendered`;
	if (problems.length > 0) {
		console.error(`facts: FAILED, ${problems.length} problem(s); ${summary}`);
		return 1;
	}
	console.log(`facts: passed; ${summary}`);
	return 0;
}

if (import.meta.main) {
	process.exit(main(process.argv.slice(2)));
}
