/**
 * The mini-ledger: the last few events of one lane, printed like statement lines. Rows are fixed
 * DOM nodes rewritten in place (no React render per frame), oldest at the top, newest at the foot.
 */
import type { Lane, SimResult, TraceEvent } from "../../lib/sim/overspend";
import { credits } from "./player";

export const JOURNAL_ROWS = 5;

export interface JournalLine {
	no: string;
	what: string;
	amt: string;
	tone: "read" | "held" | "paid" | "refused" | "over";
}

const ACCOUNT = { available: "available", reserved: "reserved", revenue: "revenue" } as const;

export function lineFor(e: TraceEvent): JournalLine {
	const no = `№${String(e.reqId + 1).padStart(4, "0")}`;
	const post = e.posting
		?.map((l) => `${l.side === "dr" ? "Dr" : "Cr"} ${ACCOUNT[l.account]} ${l.amount}`)
		.join(" · ");
	switch (e.kind) {
		case "read":
			return {
				no,
				what: `reads ${credits(e.balanceAfter)}, needs ${e.amount}: passes`,
				amt: "—",
				tone: "read",
			};
		case "refuse":
			return {
				no,
				what: `asks ${e.amount}, ${credits(Math.max(0, e.balanceAfter))} free: refused`,
				amt: "—",
				tone: "refused",
			};
		case "charge":
			return {
				no,
				what: `charge · ${post}`,
				amt: credits(e.balanceAfter),
				tone: e.balanceAfter < 0 ? "over" : "paid",
			};
		case "reserve":
			return { no, what: `reserve · ${post}`, amt: credits(e.balanceAfter), tone: "held" };
		case "settle":
			return { no, what: `settle · ${post}`, amt: credits(e.balanceAfter), tone: "paid" };
	}
}

/** Keeps the last JOURNAL_ROWS events of one lane and writes them into the row elements. */
export class Journal {
	private ring: TraceEvent[] = [];
	private lastAnim = 0;

	constructor(
		private lane: Lane,
		private rows: () => HTMLElement[],
		private animate: () => boolean,
	) {}

	reset(): void {
		this.ring = [];
		this.paint(false);
	}

	/** Feed the events applied since the last frame: trace[from, to). */
	feed(result: SimResult, from: number, to: number): void {
		// Walk back from the newest event: only the last JOURNAL_ROWS of this lane can show.
		const fresh: TraceEvent[] = [];
		for (let i = to - 1; i >= from && fresh.length < JOURNAL_ROWS; i--) {
			const e = result.trace[i];
			if (e && e.lane === this.lane) fresh.push(e);
		}
		if (!fresh.length) return;
		this.ring = this.ring.concat(fresh.reverse()).slice(-JOURNAL_ROWS);
		this.paint(true);
	}

	private paint(fresh: boolean): void {
		const rows = this.rows();
		for (let r = 0; r < rows.length; r++) {
			const row = rows[r];
			if (!row) continue;
			const e = this.ring[r - (rows.length - this.ring.length)];
			const [noEl, whatEl, amtEl] = row.children as unknown as HTMLElement[];
			if (!e) {
				row.dataset.tone = "empty";
				if (noEl) noEl.textContent = "";
				if (whatEl) whatEl.textContent = "";
				if (amtEl) amtEl.textContent = "";
				continue;
			}
			const l = lineFor(e);
			row.dataset.tone = l.tone;
			if (noEl) noEl.textContent = l.no;
			if (whatEl) whatEl.textContent = l.what;
			if (amtEl) amtEl.textContent = l.amt;
		}
		// The newest line prints in, like the statement on the home page (throttled, motion only).
		const now = performance.now();
		const last = rows[rows.length - 1];
		if (fresh && last && this.animate() && now - this.lastAnim > 90 && "animate" in last) {
			this.lastAnim = now;
			last.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], {
				duration: 220,
				easing: "steps(12)",
			});
		}
	}
}
