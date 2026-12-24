/**
 * "Try to overspend this wallet" (plan §7): a seeded discrete-event simulation of N requests
 * fired at one prepaid wallet, posted to two ledgers side by side. Pure TS, no DOM.
 *
 * - naive (check, then charge): on arrival a request reads the balance and passes if the read
 *   covers its price; after the provider call it charges the actual cost. The check and the
 *   write are separated by the provider latency, so every request that arrives before the first
 *   charge reads the opening balance, and they all pass. The real bug, in miniature.
 * - reserve (reserve, settle, release): on arrival an atomic reserve(bound) succeeds only if the
 *   available balance covers the bound (serialised, like the row lock in Postgres). After the
 *   call it settles the actual cost (≤ bound) and releases the rest back to available.
 *
 * Both lanes see the exact same requests (arrival, latency, price). The output is an ordered
 * trace of events, a summary per lane, and an FNV-1a hash of the canonical trace (the replay ID).
 */
import { Fnv1a } from "./hash";
import { intBetween, mulberry32 } from "./prng";

export type CostMode = "fixed" | "variable";
export type Lane = "naive" | "reserve";
/** naive: read · refuse · charge. reserve: reserve · refuse · settle. */
export type EventKind = "read" | "refuse" | "charge" | "reserve" | "settle";
export type Account = "available" | "reserved" | "revenue";

export interface PostingLine {
	account: Account;
	side: "dr" | "cr";
	amount: number;
}

export interface TraceEvent {
	/** Simulated milliseconds since the burst was fired. */
	t: number;
	lane: Lane;
	reqId: number;
	kind: EventKind;
	/** Credits the event is about: the price checked or reserved, or the actual cost charged. */
	amount: number;
	/** The lane's available balance after the event. For a naive read it is the value read. */
	balanceAfter: number;
	/** The journal entry the event posts (charge, reserve, settle). Each one sums to zero. */
	posting?: readonly PostingLine[];
}

export interface SimRequest {
	/** Ids follow arrival order, so the dot grid fills in the order requests arrive. */
	id: number;
	arrive: number;
	latency: number;
	/** Worst-case price, known up front (what reserve holds and what the naive check compares). */
	bound: number;
	/** Actual cost, known only after the call (≤ bound). */
	actual: number;
}

export interface SimParams {
	seed: number;
	n: number;
	walletCredits: number;
	costMode: CostMode;
	latencyMs: readonly [number, number];
	arrivalWindowMs: number;
}

export type SimInput = Pick<SimParams, "seed" | "n"> & Partial<Omit<SimParams, "seed" | "n">>;

export interface LaneSummary {
	succeeded: number;
	refused: number;
	/** Charges that pushed the balance below zero (always 0 in the reserve lane). */
	overspent: number;
	finalBalance: number;
	minBalance: number;
	/** Credits that reached revenue. */
	spent: number;
	/** Credits a settle returned to available (variable cost only). */
	released: number;
}

export interface SimResult {
	params: SimParams;
	requests: readonly SimRequest[];
	trace: readonly TraceEvent[];
	summary: Record<Lane, LaneSummary>;
	/** Time of the last event. */
	endT: number;
}

export const DEFAULTS = {
	walletCredits: 100,
	costMode: "fixed",
	// The whole burst arrives before the fastest provider call returns: every naive read sees the
	// opening balance. That is the "fire N requests at once" of the story.
	latencyMs: [500, 1500],
	arrivalWindowMs: 400,
} as const satisfies Omit<SimParams, "seed" | "n">;

export const N_MAX = 1000;
/** In variable-price mode a request holds 1 … this many credits and uses less. */
export const VARIABLE_MAX_BOUND = 5;

export function resolveParams(input: SimInput): SimParams {
	const n = Math.trunc(input.n);
	if (!Number.isFinite(n) || n < 1 || n > N_MAX) throw new RangeError(`n must be 1–${N_MAX}`);
	const latency = input.latencyMs ?? DEFAULTS.latencyMs;
	// ≥ 1 ms: a completion sorts before an arrival at the same millisecond, so a call must take time.
	if (latency[0] < 1 || latency[1] < latency[0]) throw new RangeError("bad latency range");
	return {
		seed: input.seed >>> 0,
		n,
		walletCredits: input.walletCredits ?? DEFAULTS.walletCredits,
		costMode: input.costMode ?? DEFAULTS.costMode,
		latencyMs: [Math.trunc(latency[0]), Math.trunc(latency[1])],
		arrivalWindowMs: Math.max(1, Math.trunc(input.arrivalWindowMs ?? DEFAULTS.arrivalWindowMs)),
	};
}

/** The requests of a run. Four draws per request in every mode, so a seed has one arrival pattern. */
export function makeRequests(p: SimParams): SimRequest[] {
	const rnd = mulberry32(p.seed);
	const raw: Omit<SimRequest, "id">[] = [];
	for (let i = 0; i < p.n; i++) {
		const arrive = Math.floor(rnd() * p.arrivalWindowMs);
		const latency = intBetween(rnd, p.latencyMs[0], p.latencyMs[1]);
		const b = intBetween(rnd, 1, VARIABLE_MAX_BOUND);
		const share = 0.3 + 0.7 * rnd();
		const fixed = p.costMode === "fixed";
		const bound = fixed ? 1 : b;
		const actual = fixed ? 1 : Math.max(1, Math.ceil(bound * share));
		raw.push({ arrive, latency, bound, actual });
	}
	// Stable sort by arrival (ties keep draw order), then number them.
	const order = raw.map((_, i) => i).sort((a, b) => (raw[a]?.arrive ?? 0) - (raw[b]?.arrive ?? 0));
	return order.map((idx, id) => ({ id, ...(raw[idx] as Omit<SimRequest, "id">) }));
}

// A point in time where something may happen to one request in one lane.
// Completions sort before arrivals at the same millisecond (a settle frees credit first).
const COMPLETE = 0;
const ARRIVE = 1;

export function simulate(input: SimInput): SimResult {
	const p = resolveParams(input);
	const requests = makeRequests(p);
	const n = requests.length;

	// Encode (t, phase, lane, id) into one sortable number per point: no object allocation.
	// t ≤ window + max latency, which is far below 2^31 / (2·2·1024).
	const keys = new Float64Array(n * 4);
	let k = 0;
	for (const r of requests) {
		for (let lane = 0; lane < 2; lane++) {
			keys[k++] = ((r.arrive * 2 + ARRIVE) * 2 + lane) * 1024 + r.id;
			keys[k++] = (((r.arrive + r.latency) * 2 + COMPLETE) * 2 + lane) * 1024 + r.id;
		}
	}
	keys.sort();

	const trace: TraceEvent[] = [];
	const credits = p.walletCredits;
	// naive lane
	let nBal = credits;
	let nMin = credits;
	let nSucc = 0;
	let nRef = 0;
	let nOver = 0;
	let nSpent = 0;
	const nPassed = new Uint8Array(n);
	// reserve lane
	let avail = credits;
	let rMin = credits;
	let reserved = 0;
	let rSucc = 0;
	let rRef = 0;
	let rSpent = 0;
	let rReleased = 0;
	const rHeld = new Uint8Array(n);

	for (let i = 0; i < keys.length; i++) {
		const key = keys[i] as number;
		const id = key % 1024;
		const rest = (key - id) / 1024;
		const lane = rest % 2;
		const rest2 = (rest - lane) / 2;
		const phase = rest2 % 2;
		const t = (rest2 - phase) / 2;
		const r = requests[id] as SimRequest;

		if (lane === 0) {
			if (phase === ARRIVE) {
				if (nBal >= r.bound) {
					nPassed[id] = 1;
					trace.push({
						t,
						lane: "naive",
						reqId: id,
						kind: "read",
						amount: r.bound,
						balanceAfter: nBal,
					});
				} else {
					nRef++;
					trace.push({
						t,
						lane: "naive",
						reqId: id,
						kind: "refuse",
						amount: r.bound,
						balanceAfter: nBal,
					});
				}
			} else if (nPassed[id]) {
				// The check passed on a stale read; the charge lands regardless of the balance now.
				nBal -= r.actual;
				nSpent += r.actual;
				nSucc++;
				if (nBal < 0) nOver++;
				if (nBal < nMin) nMin = nBal;
				trace.push({
					t,
					lane: "naive",
					reqId: id,
					kind: "charge",
					amount: r.actual,
					balanceAfter: nBal,
					posting: [
						{ account: "available", side: "dr", amount: r.actual },
						{ account: "revenue", side: "cr", amount: r.actual },
					],
				});
			}
		} else if (phase === ARRIVE) {
			// Atomic: the check and the hold are one step, as under the wallet's row lock.
			if (avail >= r.bound) {
				avail -= r.bound;
				reserved += r.bound;
				rHeld[id] = 1;
				if (avail < rMin) rMin = avail;
				trace.push({
					t,
					lane: "reserve",
					reqId: id,
					kind: "reserve",
					amount: r.bound,
					balanceAfter: avail,
					posting: [
						{ account: "available", side: "dr", amount: r.bound },
						{ account: "reserved", side: "cr", amount: r.bound },
					],
				});
			} else {
				rRef++;
				trace.push({
					t,
					lane: "reserve",
					reqId: id,
					kind: "refuse",
					amount: r.bound,
					balanceAfter: avail,
				});
			}
		} else if (rHeld[id]) {
			const back = r.bound - r.actual;
			reserved -= r.bound;
			avail += back;
			rSpent += r.actual;
			rReleased += back;
			rSucc++;
			const posting: PostingLine[] = [
				{ account: "reserved", side: "dr", amount: r.bound },
				{ account: "revenue", side: "cr", amount: r.actual },
			];
			if (back > 0) posting.push({ account: "available", side: "cr", amount: back });
			trace.push({
				t,
				lane: "reserve",
				reqId: id,
				kind: "settle",
				amount: r.actual,
				balanceAfter: avail,
				posting,
			});
		}
	}
	if (reserved !== 0) throw new Error("invariant: holds left open at the end of the run");

	return {
		params: p,
		requests,
		trace,
		summary: {
			naive: {
				succeeded: nSucc,
				refused: nRef,
				overspent: nOver,
				finalBalance: nBal,
				minBalance: nMin,
				spent: nSpent,
				released: 0,
			},
			reserve: {
				succeeded: rSucc,
				refused: rRef,
				overspent: 0,
				finalBalance: avail,
				minBalance: rMin,
				spent: rSpent,
				released: rReleased,
			},
		},
		endT: trace.length ? (trace[trace.length - 1] as TraceEvent).t : 0,
	};
}

const LANE_CODE: Record<Lane, string> = { naive: "N", reserve: "R" };

/** One canonical line per event: what the hash is computed over (and what the JSON download mirrors). */
export function canonicalLine(e: TraceEvent): string {
	return `${e.t}|${LANE_CODE[e.lane]}|${e.reqId}|${e.kind}|${e.amount}|${e.balanceAfter}`;
}

export function canonicalHeader(p: SimParams): string {
	return `overspend-v1|${p.seed}|${p.n}|${p.walletCredits}|${p.costMode}|${p.latencyMs[0]}-${p.latencyMs[1]}|${p.arrivalWindowMs}`;
}

/** The replay ID: FNV-1a over the header and every canonical event line. */
export function traceHash(result: Pick<SimResult, "params" | "trace">): string {
	const h = new Fnv1a().update(canonicalHeader(result.params));
	for (const e of result.trace) h.update("\n").update(canonicalLine(e));
	return h.hex();
}

/** The sentence the live region reads when a run ends. */
export function describeSummary(s: Record<Lane, LaneSummary>): string {
	const n = s.naive;
	const r = s.reserve;
	const naive = `Naive: ${n.succeeded} succeeded${n.refused ? `, ${n.refused} refused` : ""}, balance ${fmtSigned(n.finalBalance)}.`;
	const reserve = `Reserve: ${r.succeeded} succeeded, ${r.refused} refused, balance ${fmtSigned(r.finalBalance)}.`;
	return `${naive} ${reserve}`;
}

function fmtSigned(v: number): string {
	return v < 0 ? `−${-v}` : String(v);
}
