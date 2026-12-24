/**
 * Playback state for the demo: applies trace events one at a time, so the UI can play, pause,
 * step and replay without re-simulating. Pure and allocation-light: dot states live in typed
 * arrays, and apply() reports which dot changed so the canvas redraws only that cell.
 */
import type { Lane, SimResult, TraceEvent } from "./overspend";

/** Dot states, in the order the legend shows them. */
export const DOT = {
	pending: 0,
	held: 1,
	succeeded: 2,
	refused: 3,
	overspent: 4,
} as const;
export type DotState = (typeof DOT)[keyof typeof DOT];

export interface LaneState {
	dots: Uint8Array;
	balance: number;
	held: number;
	spent: number;
	succeeded: number;
	refused: number;
	overspent: number;
	inFlight: number;
	minBalance: number;
}

export interface PlaybackState {
	/** Number of trace events applied so far (0 … trace.length). */
	cursor: number;
	t: number;
	lanes: Record<Lane, LaneState>;
}

function laneState(n: number, credits: number): LaneState {
	return {
		dots: new Uint8Array(n),
		balance: credits,
		held: 0,
		spent: 0,
		succeeded: 0,
		refused: 0,
		overspent: 0,
		inFlight: 0,
		minBalance: credits,
	};
}

export function initialState(result: SimResult): PlaybackState {
	const { n, walletCredits } = result.params;
	return {
		cursor: 0,
		t: 0,
		lanes: { naive: laneState(n, walletCredits), reserve: laneState(n, walletCredits) },
	};
}

/** Apply one event in place. Returns the request id whose dot changed. */
export function applyEvent(
	s: PlaybackState,
	e: TraceEvent,
	requests: SimResult["requests"],
): number {
	const L = s.lanes[e.lane];
	const bound = requests[e.reqId]?.bound ?? e.amount;
	switch (e.kind) {
		case "read":
			L.dots[e.reqId] = DOT.held;
			L.inFlight++;
			break;
		case "reserve":
			L.dots[e.reqId] = DOT.held;
			L.inFlight++;
			L.held += e.amount;
			break;
		case "refuse":
			L.dots[e.reqId] = DOT.refused;
			L.refused++;
			break;
		case "charge":
			L.inFlight--;
			L.spent += e.amount;
			L.succeeded++;
			if (e.balanceAfter < 0) {
				L.overspent++;
				L.dots[e.reqId] = DOT.overspent;
			} else L.dots[e.reqId] = DOT.succeeded;
			break;
		case "settle":
			L.inFlight--;
			L.held -= bound;
			L.spent += e.amount;
			L.succeeded++;
			L.dots[e.reqId] = DOT.succeeded;
			break;
	}
	L.balance = e.balanceAfter;
	if (L.balance < L.minBalance) L.minBalance = L.balance;
	s.t = e.t;
	s.cursor++;
	return e.reqId;
}

/** Apply every event with t ≤ time. Calls onChange(lane, reqId) for each dot that changed. */
export function advanceTo(
	s: PlaybackState,
	result: SimResult,
	time: number,
	onChange?: (lane: Lane, reqId: number) => void,
): void {
	const { trace, requests } = result;
	while (s.cursor < trace.length) {
		const e = trace[s.cursor] as TraceEvent;
		if (e.t > time) break;
		applyEvent(s, e, requests);
		onChange?.(e.lane, e.reqId);
	}
	if (time > s.t) s.t = Math.min(time, result.endT);
}

/** Apply exactly one event (Step). Returns it, or null at the end. */
export function step(
	s: PlaybackState,
	result: SimResult,
	onChange?: (lane: Lane, reqId: number) => void,
): TraceEvent | null {
	const e = result.trace[s.cursor];
	if (!e) return null;
	applyEvent(s, e, result.requests);
	onChange?.(e.lane, e.reqId);
	return e;
}

export function isDone(s: PlaybackState, result: SimResult): boolean {
	return s.cursor >= result.trace.length;
}
