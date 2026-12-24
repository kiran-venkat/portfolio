/**
 * DotGrid: one dot per request on a canvas, coloured and shaped by state. No DOM node per dot:
 * a state change marks its cell dirty, and flush() repaints only the dirty cells (dirty-rect
 * redraw), so a frame costs a handful of tiny fills even at N = 1,000.
 *
 * Shapes follow the site's rubber stamps, so colour is never the only signal:
 *   pending · a small grey point        held · an amber dashed ring (HELD is a dashed stamp)
 *   succeeded · a green disc (PAID)     refused · a red outlined box (REFUSED is a heavy box)
 *   overspent · a solid red box with a notch: money that wasn't there
 */
import { DOT } from "../../lib/sim/playback";

interface Palette {
	pending: string;
	held: string;
	credit: string;
	refused: string;
	paper: string;
}

export class DotGrid {
	private ctx: CanvasRenderingContext2D | null;
	private n = 0;
	private cols = 1;
	private rows = 1;
	private cell = 10;
	private offX = 0;
	private dpr = 1;
	private cssW = 0;
	private dirty = new Set<number>();
	private colours: Palette = {
		pending: "#6a6355",
		held: "#8f5600",
		credit: "#1d7346",
		refused: "#b8321c",
		paper: "#fbf8f1",
	};

	constructor(
		private canvas: HTMLCanvasElement,
		private dots: () => Uint8Array,
	) {
		this.ctx = canvas.getContext("2d");
	}

	/** Columns for n dots: a little wider than tall, never fewer than 10. */
	static colsFor(n: number, narrow: boolean): number {
		const aspect = narrow ? 1.1 : 1.45;
		return Math.max(10, Math.ceil(Math.sqrt(n * aspect)));
	}

	layout(n: number, cssWidth: number): void {
		this.n = n;
		this.cssW = Math.max(120, Math.floor(cssWidth));
		this.cols = DotGrid.colsFor(n, this.cssW < 420);
		this.rows = Math.ceil(n / this.cols);
		this.cell = Math.max(4, Math.floor(this.cssW / this.cols));
		this.offX = Math.floor((this.cssW - this.cell * this.cols) / 2);
		this.dpr = Math.min(2, window.devicePixelRatio || 1);
		const h = this.cell * this.rows;
		this.canvas.style.height = `${h}px`;
		this.canvas.width = Math.round(this.cssW * this.dpr);
		this.canvas.height = Math.round(h * this.dpr);
		this.readColours();
		this.redraw();
	}

	readColours(): void {
		const cs = getComputedStyle(this.canvas);
		const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
		this.colours = {
			pending: v("--ink-3", this.colours.pending),
			held: v("--held", this.colours.held),
			credit: v("--credit", this.colours.credit),
			refused: v("--refused", this.colours.refused),
			paper: v("--paper", this.colours.paper),
		};
	}

	mark(id: number): void {
		this.dirty.add(id);
	}

	redraw(): void {
		const ctx = this.ctx;
		if (!ctx) return;
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
		this.dirty.clear();
		for (let i = 0; i < this.n; i++) this.drawCell(i);
	}

	flush(): void {
		if (!this.dirty.size) return;
		for (const id of this.dirty) this.drawCell(id);
		this.dirty.clear();
	}

	private drawCell(id: number): void {
		const ctx = this.ctx;
		if (!ctx || id >= this.n) return;
		const state = this.dots()[id] ?? DOT.pending;
		const c = this.cell;
		const x = this.offX + (id % this.cols) * c;
		const y = Math.floor(id / this.cols) * c;
		const d = this.dpr;
		ctx.setTransform(d, 0, 0, d, 0, 0);
		ctx.clearRect(x, y, c, c);
		const cx = x + c / 2;
		const cy = y + c / 2;
		const k = this.colours;
		ctx.setLineDash([]);
		switch (state) {
			case DOT.pending: {
				ctx.fillStyle = k.pending;
				ctx.globalAlpha = 0.45;
				ctx.beginPath();
				ctx.arc(cx, cy, Math.max(0.9, c * 0.11), 0, Math.PI * 2);
				ctx.fill();
				ctx.globalAlpha = 1;
				break;
			}
			case DOT.held: {
				ctx.strokeStyle = k.held;
				ctx.lineWidth = Math.max(1, c * 0.1);
				if (c >= 9) ctx.setLineDash([c * 0.16, c * 0.1]);
				ctx.beginPath();
				ctx.arc(cx, cy, c * 0.3, 0, Math.PI * 2);
				ctx.stroke();
				break;
			}
			case DOT.succeeded: {
				ctx.fillStyle = k.credit;
				ctx.beginPath();
				ctx.arc(cx, cy, c * 0.33, 0, Math.PI * 2);
				ctx.fill();
				break;
			}
			case DOT.refused: {
				const s = c * 0.52;
				ctx.strokeStyle = k.refused;
				ctx.lineWidth = Math.max(1, c * 0.11);
				ctx.strokeRect(cx - s / 2, cy - s / 2, s, s);
				break;
			}
			case DOT.overspent: {
				const s = c * 0.64;
				ctx.fillStyle = k.refused;
				ctx.fillRect(cx - s / 2, cy - s / 2, s, s);
				// a paper-coloured minus inside: a debit with nothing behind it
				if (c >= 8) {
					ctx.fillStyle = k.paper;
					ctx.fillRect(
						cx - s * 0.28,
						cy - Math.max(0.6, c * 0.05),
						s * 0.56,
						Math.max(1.2, c * 0.1),
					);
				}
				break;
			}
		}
	}
}
