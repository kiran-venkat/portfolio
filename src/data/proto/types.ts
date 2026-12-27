/**
 * The shape of one home-page copy deck (R1 prototypes). Text fields may carry fact tokens
 * ({fact:id}, {fact:id label}, {fact:id|plain label}); <Rich> renders them through <Fact>.
 * Each variant keeps its whole deck in its own module, so a copy change is one file.
 */
export interface Link {
	label: string;
	href: string;
	/** GoatCounter click event name. */
	event?: string;
}
export interface HomeCopy {
	proto: { label: string; note: string };
	meta: { title: string; description: string };
	hero: {
		eyebrow: string;
		story: string;
		ctas: { cv: string; email: string; linkedin: string; github: string };
		sources: string;
	};
	glance: { title: string; rows: { k: string; v: string; stamp?: boolean }[] };
	experience: {
		heading: string;
		intro: string;
		role: {
			title: string;
			company: string;
			product: string;
			tenure: string;
			summary: string;
			bullets: { lead: string; text: string }[];
			link: Link;
		};
		before: {
			heading: string;
			items: { title: string; org: string; tenure: string; text: string }[];
		};
		education: { label: string; degree: string; school: string; years: string };
	};
	projects: {
		heading: string;
		intro: string;
		cards: {
			id: string;
			title: string;
			body: string[];
			proofLabel: string;
			proofs: string[];
			links: Link[];
			stack: string;
		}[];
	};
	how: { heading: string; items: { title: string; text: string; links: Link[] }[] };
	demo: { heading: string; title: string; lead: string; href: string };
	notes: { heading: string; intro: string; all: string };
	contact: { heading: string; lead: string; cv: string; linkedin: string; github: string };
}
