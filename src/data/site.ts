/**
 * Site-wide settings (plan §11). One place for the things that change: availability, links,
 * the launch switch. Everything here is public.
 */
export const site = {
	name: "Kiran RV",
	role: "Backend & full stack engineer",
	/** Plan §4: fixed text. The h1 sets "Backend & full stack engineer:" as a smaller first line. */
	headline:
		"Backend & full stack engineer: payments, billing and AI infrastructure that stay correct at scale.",
	description:
		"Kiran RV, backend & full stack engineer: payments, billing and AI infrastructure that stay correct at scale.",
	city: "Chennai",
	country: "India",
	email: "kirven05@gmail.com",
	github: "https://github.com/kiran-venkat",
	linkedin: "https://www.linkedin.com/in/kiran-venkatachalam/",
	repo: "https://github.com/kiran-venkat/portfolio",
	availability: "Available immediately",
	cvPath: "/cv",
	/** Rendered from /cv by scripts/render-cv-pdf.ts after every build. */
	cvPdf: "/kiran-rv-cv.pdf",
	goatcounterCode: "kiranrv",
	/** v2 per-company pages live under these prefixes: unlisted, noindex, out of the sitemap. */
	unlistedPrefixes: ["/for/"],
	/** Internal pages that are never indexed or listed (design QA, the R1 home prototypes). */
	internalPaths: ["/kitchen-sink", "/proto"],
	/**
	 * Until the S8 release, every page is noindex. S8 flips this to true; nothing else changes.
	 */
	launched: false,
} as const;

export type Site = typeof site;
