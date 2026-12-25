// @ts-check
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import d2 from "astro-d2";
import { site as siteData } from "./src/data/site.ts";
import { isUnlisted } from "./src/lib/links.ts";
import { sidenotesPlugin } from "./src/lib/sidenotes-plugin.ts";

// The canonical origin. Set SITE_URL to switch to a custom domain later.
const site = process.env.SITE_URL ?? "https://kiranrv.pages.dev";

/**
 * client:afterpaint: hydrate after load + a painted frame + idle (src/directives/afterpaint.js).
 * Typed in src/directives.d.ts.
 * @type {import('astro').AstroIntegration}
 */
const afterPaint = {
	name: "client-afterpaint",
	hooks: {
		"astro:config:setup": ({ addClientDirective }) => {
			addClientDirective({ name: "afterpaint", entrypoint: "./src/directives/afterpaint.js" });
		},
	},
};

/**
 * <Sidenote> numbering + the footnote list, as a Sätteri mdast plugin on the default Markdown
 * processor (MDX inherits it). See src/lib/sidenotes-plugin.ts.
 * @type {import('astro').AstroIntegration}
 */
const sidenotes = {
	name: "sidenotes",
	hooks: {
		"astro:config:setup": ({ config }) => {
			const processor = /** @type {{ name?: string, options?: { mdastPlugins?: unknown[] } }} */ (
				config.markdown.processor
			);
			if (processor?.name !== "satteri" || !processor.options?.mdastPlugins) {
				throw new Error("sidenotes: expected Astro's default Sätteri Markdown processor");
			}
			processor.options.mdastPlugins.push(() => sidenotesPlugin());
		},
	},
};

/**
 * virtual:pglite-data: the URL of PGlite's filesystem bundle for the demo's Postgres panel. In a
 * build it emits a gzip-compressed copy (6.3 MB → 1.9 MB): CDNs don't compress that file type,
 * so the worker inflates it with DecompressionStream. In dev it points at the raw file.
 * @returns {import('vite').Plugin}
 */
function pgliteDataGz() {
	const id = "virtual:pglite-data";
	const resolved = `\0${id}`;
	let serve = false;
	return {
		name: "pglite-data-gz",
		configResolved(config) {
			serve = config.command === "serve";
		},
		resolveId(source) {
			return source === id ? resolved : null;
		},
		load(loadId) {
			if (loadId !== resolved) return null;
			const file = fileURLToPath(import.meta.resolve("@electric-sql/pglite/pglite.data"));
			if (serve) return `export default { url: ${JSON.stringify(`/@fs${file}`)}, gzip: false };`;
			const ref = this.emitFile({
				type: "asset",
				name: "pglite.data.gz",
				source: gzipSync(readFileSync(file), { level: 9 }),
			});
			return `export default { url: import.meta.ROLLUP_FILE_URL_${ref}, gzip: true };`;
		},
	};
}

/**
 * Keeps PGlite's raw filesystem bundle (pglite.data, 6.3 MB) out of dist. PGlite only fetches it
 * when no `fsBundle` is passed, and the demo's worker always passes the gzip copy above, but Vite
 * still emits any `new URL("./pglite.data", import.meta.url)` it sees as an asset. This swaps that
 * one expression for a throw, so the dead path can't silently fetch a missing file either.
 * @returns {import('vite').Plugin}
 */
function pgliteNoRawData() {
	const ref = 'new URL("./pglite.data",import.meta.url)';
	return {
		name: "pglite-no-raw-data",
		enforce: "pre",
		transform(code, id) {
			if (!id.includes("@electric-sql/pglite") || !code.includes(ref)) return null;
			const msg = "pglite.data is not shipped: pass fsBundle (virtual:pglite-data)";
			return {
				code: code.replaceAll(ref, `(()=>{throw new Error(${JSON.stringify(msg)})})()`),
				map: null,
			};
		},
	};
}

// https://astro.build/config
export default defineConfig({
	site,
	output: "static",
	compressHTML: true,
	integrations: [
		sidenotes,
		mdx(),
		react(),
		// v2 hook (plan §10): the filter reads site.unlistedPrefixes, so /for/ pages stay out.
		sitemap({ filter: (page) => !isUnlisted(new URL(page).pathname, siteData) }),
		// ```d2 fences in MDX. Colours come from the site tokens (src/styles/d2.css), so one
		// inline SVG follows the light/dark toggle; D2's own dark theme would only follow the OS.
		d2({
			inline: true,
			layout: "dagre",
			pad: 24,
			theme: { default: "0", dark: false },
			fonts: {
				regular: "src/assets/fonts-ttf/Geist-Regular.ttf",
				bold: "src/assets/fonts-ttf/Geist-SemiBold.ttf",
				semibold: "src/assets/fonts-ttf/Geist-SemiBold.ttf",
				italic: "src/assets/fonts-ttf/InstrumentSerif-Italic.ttf",
			},
		}),
		afterPaint,
	],
	// Inline the small page CSS: fonts are discovered from the HTML, not after a CSS round trip.
	build: { inlineStylesheets: "always" },
	devToolbar: { enabled: false },
	vite: {
		plugins: [tailwindcss(), pgliteDataGz()],
		// The PGlite worker (demo panel) is an ES module worker.
		worker: { format: "es", plugins: () => [pgliteNoRawData()] },
		optimizeDeps: { exclude: ["@electric-sql/pglite"] },
	},
});
