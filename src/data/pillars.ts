/**
 * The two pillars (plan §1). PillarSection takes a pillar id and an order, so a v2 company page
 * can lead with either one without touching the component.
 */
export type PillarId = "payments" | "ai-infra";

export const pillars: Record<
	PillarId,
	{ anchor: string; title: string; accent: string; dek: string }
> = {
	payments: {
		anchor: "pillar-billing",
		title: "Payments and billing,",
		accent: "to the last credit.",
		dek: "SparrowPay at scale, then the hard part rebuilt as a ledger you can test: reserve before the provider call, settle after it, and never let a wallet go below zero.",
	},
	"ai-infra": {
		anchor: "pillar-ai",
		title: "AI infrastructure,",
		accent: "measured honestly.",
		dek: "A real-time voice agent with an eval harness strict enough to lower its own score, retrieval tested on held-out questions, and the gateway’s provider routing and streaming.",
	},
};

export const ROMAN = ["I.", "II.", "III.", "IV."] as const;
