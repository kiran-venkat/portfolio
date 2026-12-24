// @ts-check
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
		plugins: [tailwindcss()],
	},
});
