declare namespace App {
	interface Locals {
		/**
		 * The fact ids this page declares (work/notes frontmatter facts[]). Set by the page before
		 * rendering; Fact refuses an undeclared id, and SourceMark numbers marks by their index here.
		 */
		declaredFacts?: readonly string[];
	}
}

/** The gzip-compressed PGlite filesystem bundle (astro.config.mjs, pgliteDataGz). */
declare module "virtual:pglite-data" {
	const data: { url: string; gzip: boolean };
	export default data;
}
