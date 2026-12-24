// Journal shapes from the public llm-gateway repo (docs/plans/usage-billing.md §3.2).
// Amounts in the journey are a worked EXAMPLE (labelled as such on the page), not claims.

export interface Posting {
	side: "Dr" | "Cr";
	account: "customer_available" | "customer_reserved" | "revenue_usage" | "grants" | "write_off";
	amount: string;
}

export interface JournalShape {
	kind: "Grant" | "Reserve" | "Settle" | "Settle, overrun" | "Release";
	when: string;
	formula: Posting[];
}

/** The three shapes for the LedgerTable (symbolic amounts R and A). */
export const journalShapes: JournalShape[] = [
	{
		kind: "Reserve",
		when: "before the provider is called",
		formula: [
			{ side: "Dr", account: "customer_available", amount: "R" },
			{ side: "Cr", account: "customer_reserved", amount: "R" },
		],
	},
	{
		kind: "Settle",
		when: "the stream ends; actual cost A ≤ R",
		formula: [
			{ side: "Dr", account: "customer_reserved", amount: "R" },
			{ side: "Cr", account: "revenue_usage", amount: "A" },
			{ side: "Cr", account: "customer_available", amount: "R − A" },
		],
	},
	{
		kind: "Release",
		when: "the call failed before any output",
		formula: [
			{ side: "Dr", account: "customer_reserved", amount: "R" },
			{ side: "Cr", account: "customer_available", amount: "R" },
		],
	},
];

export interface JourneyStep {
	key: string;
	title: string;
	body: string;
	/** postings written when this step becomes active (example amounts) */
	postings: Posting[];
	note?: string;
}

// Worked example: a wallet with 100 credits, a request that could cost up to 8 and actually costs 5.
export const journey: JourneyStep[] = [
	{
		key: "reserve",
		title: "Reserve",
		body: "Before anything is sent, the gateway holds the most this request could cost. If the wallet can’t cover it, the request is refused at the door, and nothing is owed.",
		postings: [
			{ side: "Dr", account: "customer_available", amount: "8" },
			{ side: "Cr", account: "customer_reserved", amount: "8" },
		],
		note: "available 100 → 92",
	},
	{
		key: "provider",
		title: "Provider",
		body: "The call goes out to OpenAI, Anthropic or Gemini. The hold is already in place, so a slow or failing provider can’t push the wallet below zero.",
		postings: [],
		note: "no posting: the hold covers it",
	},
	{
		key: "stream",
		title: "Stream",
		body: "Tokens stream back and are metered as they arrive. Each request has one server-generated usage-event ID, so a retry or a broken stream is metered once, not twice.",
		postings: [],
		note: "usage event recorded (idempotency key)",
	},
	{
		key: "settle",
		title: "Settle",
		body: "When the stream ends, the real cost is known. The hold turns into revenue and whatever wasn’t used goes straight back to the wallet.",
		postings: [
			{ side: "Dr", account: "customer_reserved", amount: "8" },
			{ side: "Cr", account: "revenue_usage", amount: "5" },
			{ side: "Cr", account: "customer_available", amount: "3" },
		],
		note: "available 92 → 95",
	},
	{
		key: "post",
		title: "Ledger posting",
		body: "Every movement is a balanced journal entry. Postgres itself rejects an entry that doesn’t sum to zero, or a debit that would take a wallet below its floor.",
		postings: [],
		note: "Σ Dr 16 = Σ Cr 16 · balance ≥ 0 enforced by CHECK",
	},
];
