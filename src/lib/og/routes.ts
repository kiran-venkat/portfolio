/**
 * OG card paths (S14). Pure functions, shared by the card list (src/lib/og/cards.ts), Seo and
 * the tests. A page at /work/sparrowpay/ has its card at /og/work/sparrowpay.png; home is
 * /og/index.png. /og/default.png is the home card again: the fallback for pages with no card of
 * their own (404, the kitchen sink).
 */

/** The fallback card's key: the same image as home. */
export const DEFAULT_CARD_KEY = "default";

/** "/work/sparrowpay", "/work/sparrowpay/" and "/work/sparrowpay/index.html" → "/work/sparrowpay/". */
export function normalizeRoute(pathname: string): string {
	let p = pathname.replace(/[?#].*$/, "").replace(/\/index\.html$/, "/");
	p = p.replace(/\.html$/, "");
	if (!p.startsWith("/")) p = `/${p}`;
	if (!p.endsWith("/")) p = `${p}/`;
	return p.replace(/\/{2,}/g, "/");
}

/** "/" → "index"; "/work/sparrowpay/" → "work/sparrowpay". */
export function cardKey(route: string): string {
	const trimmed = normalizeRoute(route).replace(/^\/|\/$/g, "");
	return trimmed === "" ? "index" : trimmed;
}

/** The served path of a card: "/og/work/sparrowpay.png". */
export function cardPath(key: string): string {
	return `/og/${key}.png`;
}

/**
 * A static page file under src/pages (relative, "/" separators) → its route, or null when the
 * file isn't a static HTML page that gets its own card: dynamic routes (their cards come from the
 * content collections), endpoints, underscore files, error pages and internal pages.
 */
export function pageFileToRoute(
	file: string,
	internalPaths: readonly string[] = [],
): string | null {
	const m = file.match(/^(.*)\.(astro|md|mdx|html)$/);
	if (!m?.[1]) return null;
	const stem = m[1];
	if (stem.includes("[")) return null;
	if (stem.split("/").some((part) => part.startsWith("_"))) return null;
	if (/^(404|500)$/.test(stem)) return null;
	const route = normalizeRoute(stem === "index" ? "/" : `/${stem.replace(/\/index$/, "")}`);
	// An internal path covers its subpages too (/proto → /proto/a/), as isUnlisted does.
	if (internalPaths.some((p) => route.startsWith(normalizeRoute(p)))) return null;
	return route;
}

/** Title size for the card: the largest step whose estimated wrap fits the box. */
export function fitTitle(
	text: string,
	box: { width: number; height: number },
	steps: readonly number[] = [80, 76, 72, 68, 64, 60, 56, 52, 48, 44],
	/** Average advance as a share of the size (Instrument Serif is narrow: about 0.42). */
	advance = 0.42,
	lineHeight = 1.04,
): number {
	const chars = [...text].length;
	for (const size of steps) {
		const perLine = Math.max(1, Math.floor(box.width / (size * advance)));
		// Word wrap wastes some of each line; 12 % covers it for headline-length text.
		const lines = Math.ceil((chars * 1.12) / perLine);
		if (lines * size * lineHeight <= box.height) return size;
	}
	return steps[steps.length - 1] ?? 44;
}

/** Size for a Commit Mono figure (advance 0.6 em) so it fits `width`, capped at `max`. */
export function fitFigure(display: string, width: number, max: number): number {
	const chars = Math.max([...display].length, 1);
	return Math.min(max, Math.floor(width / (chars * 0.6)));
}
