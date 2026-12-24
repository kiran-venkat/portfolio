/**
 * Confidentiality gate (plan §13). Scans the built site for banned terms and exits 1 on any hit.
 *
 *   node scripts/confidentiality-check.ts [dir]      (default: dist)
 *
 * Two rule sources:
 *  1. PUBLIC_RULES below: safe to publish, so they live in the repo.
 *  2. DENYLIST env var: private regexes, one per line, '#' starts a comment line,
 *     matched case-insensitively. CI passes it from the DENYLIST secret.
 *
 * Denylist hits are redacted when CI=true: the Actions logs of a public repo are public,
 * so printing the match would publish the very term the gate exists to keep out.
 * Set REQUIRE_DENYLIST=1 to fail when DENYLIST is empty (CI does this).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export type Rule = {
	/** Shown in the report. For denylist rules this is "denylist line N", never the pattern. */
	label: string;
	pattern: RegExp;
	private: boolean;
};

export type Hit = {
	file: string;
	line: number;
	match: string;
	rule: Rule;
};

/**
 * Extensions scanned under dist/. A PDF is scanned through its extracted text, dist/<name>.pdf.txt
 * (scripts/render-cv-pdf.ts writes it); a PDF without one fails the gate.
 */
export const SCANNED_EXTENSIONS = [".html", ".xml", ".txt", ".json"] as const;

const rule = (label: string, pattern: RegExp): Rule => ({ label, pattern, private: false });

/**
 * The public patterns from plan §13: generic wording rules, harmless to publish.
 * A term that is itself secret (names, dates, phrases) lives only in the DENYLIST secret,
 * never here. Each source below is written so it does not match its own text, which keeps
 * this file clean under the same denylist scan the repo gets before every push.
 */
export const PUBLIC_RULES: readonly Rule[] = [
	rule("years claim", /\b(?:4|four)\s*\+?\s*years?\b/i),
	rule("design-credit wording", /contributed\s+to\s+the\s+design/i),
	rule("built-the-agent wording", /\bbuilt\s+(?:an|the)\s+internal\s+LLM/i),
	rule("ticket id", /\bPLAT-\d+/i),
	rule("revenue metric", /\b(?:A|M)RR\b/),
	rule("old dashboard host", /s3[-]website/i),
];

/** Parses the DENYLIST secret. Throws on an invalid regex, so a typo fails closed. */
export function parseDenylist(text: string | undefined): Rule[] {
	if (!text) return [];
	const rules: Rule[] = [];
	text.split(/\r?\n/).forEach((raw, index) => {
		const source = raw.trim();
		if (source === "" || source.startsWith("#")) return;
		let pattern: RegExp;
		try {
			pattern = new RegExp(source, "i");
		} catch {
			// The pattern itself is private: report only its line number.
			throw new Error(`DENYLIST line ${index + 1} is not a valid regular expression`);
		}
		rules.push({ label: `denylist line ${index + 1}`, pattern, private: true });
	});
	return rules;
}

/** Every match of every rule in one file's text, with 1-based line numbers. */
export function scanText(file: string, text: string, rules: readonly Rule[]): Hit[] {
	const hits: Hit[] = [];
	text.split(/\r?\n/).forEach((lineText, index) => {
		for (const r of rules) {
			const global = new RegExp(r.pattern.source, `${r.pattern.flags.replace("g", "")}g`);
			for (const m of lineText.matchAll(global)) {
				hits.push({ file, line: index + 1, match: m[0], rule: r });
			}
		}
	});
	return hits;
}

/** All scannable files under dir, sorted for stable output. */
export function listFiles(dir: string): string[] {
	const out: string[] = [];
	const walk = (d: string): void => {
		for (const name of readdirSync(d).sort()) {
			const path = join(d, name);
			if (statSync(path).isDirectory()) walk(path);
			else if (SCANNED_EXTENSIONS.some((ext) => name.endsWith(ext))) out.push(path);
		}
	};
	walk(dir);
	return out;
}

/** PDFs under dir with no extracted <name>.pdf.txt beside them: the gate can't read those. */
export function unscannedPdfs(dir: string): string[] {
	const out: string[] = [];
	const walk = (d: string): void => {
		const names = readdirSync(d).sort();
		for (const name of names) {
			const path = join(d, name);
			if (statSync(path).isDirectory()) walk(path);
			else if (name.endsWith(".pdf") && !names.includes(`${name}.txt`)) out.push(path);
		}
	};
	walk(dir);
	return out;
}

export function scanDir(dir: string, rules: readonly Rule[]): { files: number; hits: Hit[] } {
	const files = listFiles(dir);
	const hits = files.flatMap((f) =>
		scanText(relative(process.cwd(), f), readFileSync(f, "utf8"), rules),
	);
	return { files: files.length, hits };
}

export function formatHit(hit: Hit, redactPrivate: boolean): string {
	const shown = hit.rule.private && redactPrivate ? "[redacted]" : JSON.stringify(clip(hit.match));
	return `${hit.file}:${hit.line}: ${shown} (${hit.rule.label})`;
}

const clip = (s: string): string => (s.length > 80 ? `${s.slice(0, 77)}...` : s);

/** CLI entry. Returns the exit code instead of exiting, so tests can call it. */
export function main(argv: readonly string[], env: NodeJS.ProcessEnv): number {
	const dir = argv[0] ?? "dist";
	let denylist: Rule[];
	try {
		denylist = parseDenylist(env.DENYLIST);
	} catch (error) {
		console.error(`confidentiality: ${(error as Error).message}`);
		return 1;
	}
	if (env.REQUIRE_DENYLIST === "1" && denylist.length === 0) {
		console.error("confidentiality: REQUIRE_DENYLIST=1 but DENYLIST is empty. Set the secret.");
		return 1;
	}
	let result: { files: number; hits: Hit[] };
	try {
		const pdfs = unscannedPdfs(dir);
		if (pdfs.length > 0) {
			console.error(
				`confidentiality: no extracted text for ${pdfs.join(", ")}. Run npm run cv-pdf.`,
			);
			return 1;
		}
		result = scanDir(dir, [...PUBLIC_RULES, ...denylist]);
	} catch (error) {
		console.error(`confidentiality: cannot scan ${dir}: ${(error as Error).message}`);
		return 1;
	}
	if (result.files === 0) {
		console.error(`confidentiality: no files to scan in ${dir}. Run the build first.`);
		return 1;
	}
	const redact = env.CI === "true";
	for (const hit of result.hits) console.error(formatHit(hit, redact));
	const summary = `${result.files} files, ${PUBLIC_RULES.length} public + ${denylist.length} private rules`;
	if (result.hits.length > 0) {
		console.error(`confidentiality: FAILED, ${result.hits.length} hit(s) in ${summary}`);
		return 1;
	}
	console.log(`confidentiality: passed, ${summary}`);
	return 0;
}

if (import.meta.main) {
	process.exit(main(process.argv.slice(2), process.env));
}
