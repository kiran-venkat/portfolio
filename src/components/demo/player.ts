/**
 * Player: the demo's clock. Owns one simulated run and its playback state, advances it on
 * requestAnimationFrame at the chosen speed, and tells its listener after each frame which dots
 * changed. Framework-free, so the full React demo and the case-study embed share it.
 */
import type { Lane, SimResult, TraceEvent } from "../../lib/sim/overspend";
import {
	advanceTo,
	initialState,
	isDone,
	type PlaybackState,
	step as stepOnce,
} from "../../lib/sim/playback";

/** Real milliseconds per simulated millisecond at 1×: a default run takes about six seconds. */
export const REAL_PER_SIM = 3.2;

export type PlayerStatus = "idle" | "playing" | "paused" | "done";

export interface PlayerListener {
	/** After every frame or step that changed something. */
	frame(state: PlaybackState, changed: ReadonlyArray<readonly [Lane, number]>): void;
	status(status: PlayerStatus): void;
	/** A full reset (new run, replay): repaint everything. */
	reset(state: PlaybackState): void;
}

export class Player {
	state: PlaybackState;
	status: PlayerStatus = "idle";
	speed = 1;
	private simT = 0;
	private raf = 0;
	private last = 0;
	private changed: Array<readonly [Lane, number]> = [];

	constructor(
		public result: SimResult,
		private listener: PlayerListener,
	) {
		this.state = initialState(result);
	}

	load(result: SimResult): void {
		this.stopLoop();
		this.result = result;
		this.resetState();
		this.setStatus("idle");
	}

	/** Start from the first event (Fire, Replay). */
	fire(): void {
		this.resetState();
		this.play();
	}

	play(): void {
		if (this.status === "done") this.resetState();
		this.setStatus("playing");
		this.last = performance.now();
		this.stopLoop();
		this.raf = requestAnimationFrame(this.tick);
	}

	pause(): void {
		if (this.status !== "playing") return;
		this.stopLoop();
		this.setStatus("paused");
	}

	toggle(): void {
		if (this.status === "playing") this.pause();
		else this.play();
	}

	/** One event. From the end, Step starts again from the top. */
	step(): TraceEvent | null {
		this.stopLoop();
		if (this.status === "done" || isDone(this.state, this.result)) this.resetState();
		const e = stepOnce(this.state, this.result, (lane, id) => this.changed.push([lane, id]));
		if (e) this.simT = e.t;
		this.emitFrame();
		this.setStatus(isDone(this.state, this.result) ? "done" : "paused");
		return e;
	}

	/** Reduced motion: no animation, straight to the final state. */
	jumpToEnd(): void {
		this.stopLoop();
		this.resetState();
		advanceTo(this.state, this.result, Number.POSITIVE_INFINITY);
		this.listener.reset(this.state);
		this.setStatus("done");
	}

	destroy(): void {
		this.stopLoop();
	}

	get simTime(): number {
		return this.simT;
	}

	private tick = (now: number) => {
		const dt = Math.min(64, now - this.last);
		this.last = now;
		this.simT += (dt * this.speed) / REAL_PER_SIM;
		advanceTo(this.state, this.result, this.simT, (lane, id) => this.changed.push([lane, id]));
		this.emitFrame();
		if (isDone(this.state, this.result)) {
			this.raf = 0;
			this.setStatus("done");
			return;
		}
		this.raf = requestAnimationFrame(this.tick);
	};

	private emitFrame(): void {
		const changed = this.changed;
		this.changed = [];
		this.listener.frame(this.state, changed);
	}

	private resetState(): void {
		this.state = initialState(this.result);
		this.simT = 0;
		this.changed = [];
		this.listener.reset(this.state);
	}

	private setStatus(s: PlayerStatus): void {
		if (this.status === s) return;
		this.status = s;
		this.listener.status(s);
	}

	private stopLoop(): void {
		if (this.raf) cancelAnimationFrame(this.raf);
		this.raf = 0;
	}
}

/** Credits as the statement prints them: 100.00, −400.00 (a real minus sign). */
export function credits(v: number): string {
	const abs = Math.abs(v).toFixed(2);
	return v < 0 ? `−${abs}` : abs;
}
