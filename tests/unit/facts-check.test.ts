import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
	check,
	loadFacts,
	readMdxPage,
	renderedFacts,
	routeOf,
} from "../../scripts/facts-check.ts";

const facts = loadFacts(readFileSync("src/data/facts.yaml", "utf8"));
const page = (fm: string, body = "") =>
	readMdxPage("work/demo", "demo.mdx", `---\n${fm}\n---\n${body}`);

describe("facts gate", () => {
	it("loads every fact in the register", () => {
		expect(facts.get("sp-subs")?.display).toBe("775K+");
	});

	it("reads rendered ids from data-fact and data-facts", () => {
		expect(renderedFacts('<span data-fact="a-b">x</span><div data-facts="c-d e-f">')).toEqual([
			"a-b",
			"c-d",
			"e-f",
		]);
	});

	it("maps dist files to routes", () => {
		expect(routeOf("dist", "dist/work/demo/index.html")).toBe("work/demo");
		expect(routeOf("dist", "dist/index.html")).toBe("");
	});

	it("fails on an unknown fact rendered anywhere", () => {
		const problems = check(facts, [], [{ route: "", text: '<span data-fact="fake-id">1</span>' }]);
		expect(problems).toHaveLength(1);
		expect(problems[0]?.message).toMatch(/unknown fact id "fake-id"/);
	});

	it("fails on an unverified fact without allowWithCaption", () => {
		const withBad = new Map(facts);
		const base = facts.get("sp-subs");
		if (!base) throw new Error("fixture");
		withBad.set("xx-bad", { ...base, id: "xx-bad", status: "unverified" });
		const problems = check(withBad, [], [{ route: "", text: '<span data-fact="xx-bad">1</span>' }]);
		expect(problems[0]?.message).toMatch(/unverified/);
	});

	it("allows an unverified fact that has allowWithCaption (sp-fx)", () => {
		expect(check(facts, [], [{ route: "", text: '<span data-fact="sp-fx">1</span>' }])).toEqual([]);
	});

	it("an MDX page may render only the facts its frontmatter declares", () => {
		const p = page('heroFacts: ["gw-mixed", "gw-500-100", "gw-tests"]\nfacts: ["gw-prop"]');
		const ok = '<span data-fact="gw-mixed"></span><span data-fact="gw-prop"></span>';
		expect(check(facts, [p], [{ route: "work/demo", text: ok }])).toEqual([]);
		const bad = '<span data-fact="sp-subs"></span>';
		const problems = check(facts, [p], [{ route: "work/demo", text: bad }]);
		expect(problems[0]?.message).toMatch(/doesn't declare/);
	});

	it("flags <Fact id> in MDX source that facts[] doesn't declare", () => {
		const p = page('facts: ["gw-prop"]', 'Text <Fact id="sp-subs" /> more.');
		expect(check(facts, [p], [])[0]?.message).toMatch(/uses <Fact id="sp-subs">/);
	});

	it("key numbers count as declared, and are validated like heroFacts", () => {
		const p = page(
			'facts: ["gw-prop"]\natAGlance:\n  keyNumbers:\n    - id: gw-mixed\n    - id: no-such-fact',
		);
		expect(p.declared).toEqual(["gw-mixed", "no-such-fact", "gw-prop"]);
		const ok = '<span data-fact="gw-mixed"></span>';
		const problems = check(facts, [p], [{ route: "work/demo", text: ok }]);
		expect(problems.map((x) => x.message)).toEqual(['declares unknown fact id "no-such-fact"']);
	});

	it("flags a frontmatter {fact:id} token that facts[] doesn't declare", () => {
		const p = page('title: "Billing for {fact:sp-products number} products"\nfacts: ["gw-prop"]');
		expect(check(facts, [p], [])[0]?.message).toMatch(/uses <Fact id="sp-products">/);
	});

	it("flags a declared id that doesn't exist", () => {
		const p = page('facts: ["no-such-fact"]');
		expect(check(facts, [p], [])[0]?.message).toMatch(/declares unknown fact id/);
	});
});
