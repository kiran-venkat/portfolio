/**
 * robots.txt (plan §13): allow everything and point to the sitemap. No Disallow for /for/ on
 * purpose: a crawler must be able to fetch those pages to see their noindex (meta + X-Robots-Tag).
 */
import type { APIRoute } from "astro";

export const GET: APIRoute = ({ site }) => {
	const sitemap = new URL("/sitemap-index.xml", site).href;
	return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${sitemap}\n`, {
		headers: { "Content-Type": "text/plain; charset=utf-8" },
	});
};
