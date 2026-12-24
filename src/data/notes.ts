/**
 * The design notes in reading order (plan §1 story spine: payments and billing first, then AI
 * infrastructure). Home and /notes list them in this order; RSS stays newest first.
 */
export const NOTE_ORDER = [
	"reserve-in-postgres-not-redis",
	"store-before-ack",
	"auditing-the-eval-grader",
	"when-hybrid-search-lost",
] as const;
