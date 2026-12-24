/**
 * withRef(url, ref): tags a CTA link with ?ref=<campaign> (plan §10), so outreach links and
 * v2 company pages keep their campaign through to the CV, GitHub and LinkedIn clicks.
 * mailto: links are returned unchanged (a query there would become part of the address).
 */
export function withRef(url: string, ref?: string | null): string {
	if (!ref || url.startsWith("mailto:") || url.startsWith("tel:") || url.startsWith("#"))
		return url;
	const [beforeHash = "", hash] = url.split(/#(.*)/s, 2);
	const [path = "", query = ""] = beforeHash.split(/\?(.*)/s, 2);
	const params = new URLSearchParams(query);
	params.set("ref", ref);
	return `${path}?${params.toString()}${hash !== undefined ? `#${hash}` : ""}`;
}

/** True for paths that must stay out of the sitemap and search (v2 /for/ pages, /kitchen-sink). */
export function isUnlisted(
	pathname: string,
	opts: { unlistedPrefixes: readonly string[]; internalPaths: readonly string[] },
): boolean {
	const p = pathname.endsWith("/") ? pathname : `${pathname}/`;
	return (
		opts.unlistedPrefixes.some((prefix) => p.startsWith(prefix)) ||
		opts.internalPaths.some((ip) => p === `${ip}/` || p.startsWith(`${ip}/`))
	);
}
