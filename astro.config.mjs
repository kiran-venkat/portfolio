// @ts-check
import mdx from "@astrojs/mdx";
import preact from "@astrojs/preact";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

// The canonical origin. Set SITE_URL to switch to a custom domain later.
const site = process.env.SITE_URL ?? "https://kiranrv.pages.dev";

// https://astro.build/config
export default defineConfig({
	site,
	output: "static",
	integrations: [mdx(), preact(), sitemap()],
	vite: {
		plugins: [tailwindcss()],
	},
});
