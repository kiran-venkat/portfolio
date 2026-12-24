/**
 * The only source of numbers (plan §2 rule 5). Reads src/data/facts.yaml at build time,
 * validates it with the shared schema and throws on an unknown or unrenderable id, so a bad id
 * fails the build. Sync on purpose: data modules and components can call fact() inline.
 */
import { parse } from "yaml";
import raw from "../data/facts.yaml?raw";
import { type Fact, factsFileSchema, isRenderable } from "./schemas";

export type { Fact } from "./schemas";

const all: Fact[] = factsFileSchema.parse(parse(raw));
const byId = new Map(all.map((f) => [f.id, f]));

export function fact(id: string): Fact {
	const f = byId.get(id);
	if (!f) throw new Error(`Unknown fact id: ${id}`);
	if (!isRenderable(f)) throw new Error(`Unverified fact without allowWithCaption: ${id}`);
	return f;
}

export function allFacts(): readonly Fact[] {
	return all;
}

/** Short source label for a source mark: "LinkedIn" or "voice-agent@9759a89 · rag.md#L11". */
export function sourceLabel(f: Fact): string {
	if (f.publicSource.kind === "linkedin") return "LinkedIn";
	const m = f.publicSource.url.match(
		/github\.com\/[^/]+\/([^/]+)\/blob\/([0-9a-f]{7})[0-9a-f]*\/(.+?)(#.*)?$/,
	);
	if (!m) return "repo";
	const file = (m[3] ?? "").split("/").pop();
	return `${m[1]}@${m[2]} · ${file}${m[4] ?? ""}`;
}

/**
 * Split a display string into prefix / number / suffix so a number can roll.
 * Returns null when the display has no single leading number (e.g. "500 → 100").
 */
export function splitDisplay(
	display: string,
): { prefix: string; value: number; suffix: string; decimals: number } | null {
	const m = display.match(/^([^0-9]*?)([0-9][0-9,]*(?:\.[0-9]+)?)(.*)$/);
	if (!m) return null;
	const [, prefix = "", digits = "", suffix = ""] = m;
	if (/[0-9]/.test(suffix)) return null;
	const num = digits.replace(/,/g, "");
	const decimals = num.includes(".") ? (num.split(".")[1]?.length ?? 0) : 0;
	return { prefix, value: Number(num), suffix, decimals };
}
