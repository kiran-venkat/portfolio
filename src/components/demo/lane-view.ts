/**
 * LaneView: everything one ledger pane shows, wired to fixed DOM nodes and updated in place on
 * every frame (balance figure, meter, counters, dot grid, mini-ledger). Framework-free, shared by
 * the React demo and the case-study embed. The elements are found by data-od attributes inside
 * the pane root, so both hosts can render the markup however they like.
 */
import type { Lane, SimResult } from "../../lib/sim/overspend";
import type { LaneState, PlaybackState } from "../../lib/sim/playback";
import { DotGrid } from "./dot-grid";
import { Journal } from "./journal";
import { credits } from "./player";

export class LaneView {
	readonly grid: DotGrid;
	private journal: Journal | null;
	private q = <T extends Element>(name: string) =>
		this.root.querySelector<T>(`[data-od="${name}"]`);
	private negExtent = 1;
	private cursor = 0;

	constructor(
		private root: HTMLElement,
		private lane: Lane,
		private getState: () => PlaybackState,
		reducedMotion: () => boolean,
	) {
		const canvas = this.q<HTMLCanvasElement>("canvas");
		if (!canvas) throw new Error("LaneView: no canvas");
		this.grid = new DotGrid(canvas, () => this.getState().lanes[this.lane].dots);
		const rows = Array.from(root.querySelectorAll<HTMLElement>('[data-od="row"]'));
		this.journal = rows.length
			? new Journal(
					lane,
					() => rows,
					() => !reducedMotion(),
				)
			: null;
	}

	/** Both meters share one scale: the deepest the naive lane goes in this run. */
	setScale(result: SimResult): void {
		const credits0 = result.params.walletCredits;
		this.negExtent = Math.max(credits0 * 0.25, -result.summary.naive.minBalance);
		const min = this.q<HTMLElement>("meter-min");
		if (min) min.textContent = credits(-Math.round(this.negExtent));
		const max = this.q<HTMLElement>("meter-max");
		if (max) max.textContent = credits(credits0);
	}

	layout(result: SimResult): void {
		const canvas = this.q<HTMLCanvasElement>("canvas");
		const w = canvas?.parentElement?.clientWidth ?? 300;
		this.grid.layout(result.params.n, w);
	}

	reset(result: SimResult, state: PlaybackState): void {
		this.cursor = state.cursor;
		this.grid.redraw();
		this.journal?.reset();
		if (state.cursor > 0) this.journal?.feed(result, 0, state.cursor);
		this.paint(state.lanes[this.lane], result);
	}

	frame(result: SimResult, state: PlaybackState): void {
		this.grid.flush();
		this.journal?.feed(result, this.cursor, state.cursor);
		this.cursor = state.cursor;
		this.paint(state.lanes[this.lane], result);
	}

	private paint(L: LaneState, result: SimResult): void {
		const credits0 = result.params.walletCredits;
		const bal = this.q<HTMLElement>("balance");
		if (bal) bal.textContent = credits(L.balance);
		this.root.dataset.negative = L.balance < 0 ? "true" : "false";
		const pos = this.q<HTMLElement>("fill-pos");
		const neg = this.q<HTMLElement>("fill-neg");
		if (pos) pos.style.transform = `scaleX(${Math.max(0, Math.min(1, L.balance / credits0))})`;
		if (neg)
			neg.style.transform = `scaleX(${Math.max(0, Math.min(1, -L.balance / this.negExtent))})`;
		const set = (name: string, v: number) => {
			const el = this.q<HTMLElement>(name);
			if (el) el.textContent = String(v);
		};
		set("succeeded", L.succeeded);
		set("refused", L.refused);
		set("overspent", L.overspent);
		set("inflight", L.inFlight);
		const held = this.q<HTMLElement>("held");
		if (held) held.textContent = credits(L.held);
	}

	/** The canvas's text alternative, for the current state. */
	describe(L: LaneState, n: number): string {
		const pending = n - L.succeeded - L.refused - L.inFlight;
		const parts = [
			`${L.succeeded - L.overspent} paid`,
			L.overspent ? `${L.overspent} overspent` : "",
			L.refused ? `${L.refused} refused` : "",
			L.inFlight ? `${L.inFlight} in flight` : "",
			pending ? `${pending} not yet arrived` : "",
		].filter(Boolean);
		return `${n} requests, one dot each: ${parts.join(", ")}. Balance ${credits(L.balance)}.`;
	}
}
