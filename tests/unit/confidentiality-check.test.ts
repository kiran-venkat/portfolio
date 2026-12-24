import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import {
	formatHit,
	main,
	PUBLIC_RULES,
	parseDenylist,
	scanDir,
	scanText,
	unscannedPdfs,
} from "../../scripts/confidentiality-check.ts";

/*
 * Inputs that should trip a public rule are assembled at runtime with j(), never written out
 * whole: the repo is scanned with the private denylist before every push, and that list repeats
 * the public patterns, so a literal here would be a hit. The private side is tested with a
 * synthetic token, never with a real secret term.
 */
const j = (...parts: string[]): string => parts.join("");
const TOKEN = "zzforbiddenzz";
const YEARS = j("4", "+ years");
const REVENUE = j("A", "RR");

const fixture = (name: string): string =>
	fileURLToPath(new URL(`../fixtures/confidentiality/${name}`, import.meta.url));
const script = fileURLToPath(new URL("../../scripts/confidentiality-check.ts", import.meta.url));

/** The parent env minus the gate's own variables, so CI's real DENYLIST never leaks into tests. */
const isolatedEnv = (extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv => {
	const { DENYLIST: _d, REQUIRE_DENYLIST: _r, CI: _c, ...rest } = process.env;
	return { ...rest, ...extra };
};

/** Sites written at test time, so no committed fixture holds a public-rule hit. */
const tempRoot = mkdtempSync(join(tmpdir(), "confidentiality-"));
afterAll(() => rmSync(tempRoot, { recursive: true, force: true }));
const tempSite = (name: string, files: Record<string, string>): string => {
	const dir = join(tempRoot, name);
	for (const [path, text] of Object.entries(files)) {
		mkdirSync(dirname(join(dir, path)), { recursive: true });
		writeFileSync(join(dir, path), text);
	}
	return dir;
};

const hitsFor = (text: string) => scanText("page.html", text, PUBLIC_RULES).map((h) => h.match);

describe("public rules", () => {
	it.each([
		[YEARS, `${YEARS} of work`],
		[j("four", " years"), `${j("four", " years")} of work`],
		[j("contributed to the ", "design"), `I ${j("contributed to the ", "design")} of an agent`],
		[j("built an internal ", "LLM"), `I ${j("built an internal ", "LLM")} agent`],
		[j("built the internal ", "LLM"), `I ${j("built the internal ", "LLM")} agent`],
		[j("PLAT", "-1234"), `fixed in ${j("PLAT", "-1234")}`],
		[REVENUE, `grew ${REVENUE} by`],
		[j("M", "RR"), `${j("M", "RR")} went up`],
		[j("s3-", "website"), `http://x.${j("s3-", "website")}.ap-south-1.amazonaws.com`],
	])("flags %s", (expected, text) => {
		expect(hitsFor(text)).toContain(expected);
	});

	it.each([
		"~3 years building and running a billing platform",
		"Contributed to an internal LLM agent for billing ops.",
		"14 years ago",
		"an array of arrows",
		"PLATFORM-wide",
		"an s3 bucket behind a website",
	])("passes %j", (text) => {
		expect(hitsFor(text)).toEqual([]);
	});

	it("reports every match with its line number", () => {
		const hits = scanText("p.html", `ok\n${REVENUE} and ${REVENUE}\nok\n${YEARS}`, PUBLIC_RULES);
		expect(hits.map((h) => [h.line, h.match])).toEqual([
			[2, REVENUE],
			[2, REVENUE],
			[4, YEARS],
		]);
	});
});

describe("parseDenylist", () => {
	it("skips blank lines and # comments, matches case-insensitively", () => {
		const rules = parseDenylist(`# private terms\n\n  ${TOKEN}  \nzz-other-zz\n`);
		expect(rules.map((r) => r.label)).toEqual(["denylist line 3", "denylist line 4"]);
		const text = `uses ${TOKEN.toUpperCase()} and ZZ-OTHER-ZZ`;
		expect(scanText("p.html", text, rules)).toHaveLength(2);
	});

	it("returns no rules for an empty or missing value", () => {
		expect(parseDenylist(undefined)).toEqual([]);
		expect(parseDenylist("")).toEqual([]);
		expect(parseDenylist("# only a comment\n")).toEqual([]);
	});

	it("fails closed on an invalid regex without echoing the pattern", () => {
		expect(() => parseDenylist(`${TOKEN}\n(unclosed-zz`)).toThrow(
			/^DENYLIST line 2 is not a valid regular expression$/,
		);
	});
});

describe("formatHit", () => {
	it("prints file:line:match, and redacts private matches when asked", () => {
		const [pub] = scanText("a.html", REVENUE, PUBLIC_RULES);
		const [priv] = scanText("b.html", TOKEN, parseDenylist(TOKEN));
		if (!pub || !priv) throw new Error("expected hits");
		expect(formatHit(pub, true)).toBe(`a.html:1: "${REVENUE}" (revenue metric)`);
		expect(formatHit(priv, false)).toBe(`b.html:1: "${TOKEN}" (denylist line 1)`);
		expect(formatHit(priv, true)).toBe("b.html:1: [redacted] (denylist line 1)");
	});
});

describe("fixtures and main", () => {
	afterEach(() => vi.restoreAllMocks());
	const quiet = (): void => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		vi.spyOn(console, "log").mockImplementation(() => {});
	};
	const publicDirty = tempSite("public-dirty", {
		"index.html": `<!doctype html>\n<p>ok</p>\n<p>${YEARS} of work</p>\n`,
	});

	it("the dirty fixture holds only the synthetic token, which DENYLIST catches", () => {
		expect(scanDir(fixture("dirty"), PUBLIC_RULES)).toEqual({ files: 1, hits: [] });
		const { files, hits } = scanDir(fixture("dirty"), parseDenylist(TOKEN));
		expect(files).toBe(1);
		expect(hits.map((h) => [h.line, h.match])).toEqual([[6, TOKEN]]);
	});

	it("fails on a public-rule hit written at test time", () => {
		const { hits } = scanDir(publicDirty, PUBLIC_RULES);
		expect(hits.map((h) => [h.line, h.match, h.rule.label])).toEqual([[3, YEARS, "years claim"]]);
	});

	it("passes on clean HTML and XML, including nested folders", () => {
		expect(scanDir(fixture("clean"), PUBLIC_RULES)).toEqual({ files: 2, hits: [] });
	});

	it("main returns 1 on a public hit or a DENYLIST hit, 0 on clean", () => {
		quiet();
		expect(main([publicDirty], {})).toBe(1);
		expect(main([fixture("dirty")], {})).toBe(0);
		expect(main([fixture("dirty")], { DENYLIST: TOKEN })).toBe(1);
		expect(main([fixture("clean")], { DENYLIST: TOKEN })).toBe(0);
	});

	it("main fails closed", () => {
		quiet();
		const noPages = tempSite("no-pages", { "image.png": "" });
		expect(main([fixture("does-not-exist")], {})).toBe(1);
		expect(main([noPages], {})).toBe(1);
		expect(main([fixture("clean")], { REQUIRE_DENYLIST: "1" })).toBe(1);
		expect(main([fixture("clean")], { REQUIRE_DENYLIST: "1", DENYLIST: "# only" })).toBe(1);
		expect(main([fixture("clean")], { DENYLIST: "(unclosed" })).toBe(1);
		expect(main([fixture("clean")], { REQUIRE_DENYLIST: "1", DENYLIST: TOKEN })).toBe(0);
	});

	it("exits 1 as a CLI and redacts DENYLIST hits under CI", () => {
		const both = tempSite("both", { "index.html": `<p>${REVENUE}</p>\n<p>${TOKEN}</p>\n` });
		const run = spawnSync(process.execPath, [script, both], {
			encoding: "utf8",
			env: isolatedEnv({ CI: "true", DENYLIST: TOKEN }),
		});
		expect(run.status).toBe(1);
		expect(run.stderr).toContain(`:1: "${REVENUE}" (revenue metric)`);
		expect(run.stderr).toContain(":2: [redacted] (denylist line 1)");
		expect(run.stderr).not.toContain(TOKEN);
	});

	it("shows DENYLIST hits outside CI, for local debugging", () => {
		const run = spawnSync(process.execPath, [script, fixture("dirty")], {
			encoding: "utf8",
			env: isolatedEnv({ DENYLIST: TOKEN }),
		});
		expect(run.status).toBe(1);
		expect(run.stderr).toContain(`:6: "${TOKEN}" (denylist line 1)`);
	});

	it("exits 0 as a CLI on clean", () => {
		const run = spawnSync(process.execPath, [script, fixture("clean")], {
			encoding: "utf8",
			env: isolatedEnv(),
		});
		expect(run.status).toBe(0);
		expect(run.stdout).toContain("confidentiality: passed, 2 files");
	});
});

describe("PDF text", () => {
	it("scans a PDF through its extracted .pdf.txt", () => {
		const site = tempSite("pdf-dirty", {
			"index.html": "<p>clean</p>\n",
			"cv.pdf": "%PDF-1.7",
			"cv.pdf.txt": `line one\n${TOKEN}\n`,
		});
		expect(main([site], isolatedEnv({ DENYLIST: TOKEN }))).toBe(1);
	});

	it("fails closed on a PDF with no extracted text", () => {
		const site = tempSite("pdf-missing-text", {
			"index.html": "<p>clean</p>\n",
			"cv.pdf": "%PDF-1.7",
		});
		expect(unscannedPdfs(site)).toEqual([join(site, "cv.pdf")]);
		expect(main([site], isolatedEnv())).toBe(1);
	});
});
