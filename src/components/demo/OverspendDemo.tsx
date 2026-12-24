/**
 * OverspendDemo (plan §7): "Try to overspend this wallet". The same burst of N requests is
 * posted to two ledgers: check-then-charge on the left, reserve-then-settle on the right.
 *
 * React owns the controls, the URL and the summary. The per-frame work (dot grids, balance
 * meters, counters, mini-ledgers) is imperative, in Player and LaneView, so a run at N = 1,000
 * never re-renders React on a frame. Hydrated client:visible.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
	describeSummary,
	type Lane,
	type SimResult,
	simulate,
	traceHash,
	VARIABLE_MAX_BOUND,
} from "../../lib/sim/overspend";
import {
	clampN,
	clampSeed,
	DEMO_DEFAULTS,
	type DemoParams,
	demoQuery,
	N_MIN,
	N_STEP,
	N_UI_MAX,
	newSeed,
	parseDemoParams,
	SEED_MAX,
} from "../../lib/sim/url";
import { JOURNAL_ROWS } from "./journal";
import { LaneView } from "./lane-view";
import { credits, Player, type PlayerStatus } from "./player";
import { TraceTable } from "./TraceTable";
import "./overspend-demo.css";

const SPEEDS = [0.25, 0.5, 1, 2, 4] as const;
const LANES: Lane[] = ["naive", "reserve"];

const COPY: Record<Lane, { ledger: string; title: string; how: string; floor: string }> = {
	naive: {
		ledger: "Ledger A",
		title: "Check, then charge",
		how: "Reads the balance on arrival, calls the provider, and charges when the call returns. By then the read is stale.",
		floor: "no floor: the charge lands whatever the balance",
	},
	reserve: {
		ledger: "Ledger B",
		title: "Reserve, then settle",
		how: "Holds the price before the call, in one atomic step. Settles the real cost after it and returns the rest.",
		floor: "floor 0.00: CHECK (balance >= min_balance)",
	},
};

function runFor(p: DemoParams): SimResult {
	return simulate({ seed: p.seed, n: p.n, costMode: p.cost });
}

function fmtSpeed(s: number): string {
	return s === 0.25 ? "¼×" : s === 0.5 ? "½×" : `${s}×`;
}

export default function OverspendDemo() {
	const [params, setParams] = useState<DemoParams>(DEMO_DEFAULTS);
	const [speedIdx, setSpeedIdx] = useState(2);
	const [status, setStatus] = useState<PlayerStatus>("idle");
	const [summary, setSummary] = useState("");
	const [labels, setLabels] = useState<Record<Lane, string>>({ naive: "", reserve: "" });
	const [copied, setCopied] = useState(false);
	const [hydrated, setHydrated] = useState(false);
	const result = useMemo(() => runFor(params), [params]);
	const replayId = useMemo(() => traceHash(result), [result]);

	const rootRef = useRef<HTMLDivElement>(null);
	const paneRefs = useRef<Record<Lane, HTMLElement | null>>({ naive: null, reserve: null });
	const clockRef = useRef<HTMLSpanElement>(null);
	const playerRef = useRef<Player | null>(null);
	const viewsRef = useRef<Record<Lane, LaneView> | null>(null);
	const reducedRef = useRef(false);
	const resultRef = useRef(result);
	resultRef.current = result;

	const describeLanes = useCallback(() => {
		const p = playerRef.current;
		const v = viewsRef.current;
		if (!p || !v) return;
		setLabels({
			naive: v.naive.describe(p.state.lanes.naive, p.result.params.n),
			reserve: v.reserve.describe(p.state.lanes.reserve, p.result.params.n),
		});
	}, []);

	// Mount: read the URL, build the player and the two lane views. Runs once; later param
	// changes are handled by the next effect.
	// biome-ignore lint/correctness/useExhaustiveDependencies: mount-only setup
	useEffect(() => {
		const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
		reducedRef.current = mq.matches;
		const onMq = () => {
			reducedRef.current = mq.matches;
		};
		mq.addEventListener("change", onMq);

		const fromUrl = parseDemoParams(window.location.search);
		const start = runFor(fromUrl);
		const tick = (state: Player["state"]) => {
			const el = clockRef.current;
			if (el) {
				const total = resultRef.current.trace.length;
				el.textContent = `t = ${(state.t / 1000).toFixed(3)} s simulated · event ${state.cursor.toLocaleString("en")} of ${total.toLocaleString("en")}`;
			}
		};
		const player = new Player(start, {
			reset(state) {
				const v = viewsRef.current;
				if (!v) return;
				for (const lane of LANES) v[lane].reset(player.result, state);
				tick(state);
			},
			frame(state, changed) {
				const v = viewsRef.current;
				if (!v) return;
				for (const [lane, id] of changed) v[lane].grid.mark(id);
				for (const lane of LANES) v[lane].frame(player.result, state);
				tick(state);
			},
			status(s) {
				setStatus(s);
				if (s === "done") {
					setSummary(describeSummary(player.result.summary));
				} else if (s === "playing" || s === "idle") setSummary("");
				if (s !== "playing") describeLanes();
			},
		});
		playerRef.current = player;
		const views = {} as Record<Lane, LaneView>;
		for (const lane of LANES) {
			const el = paneRefs.current[lane];
			if (!el) return;
			views[lane] = new LaneView(
				el,
				lane,
				() => player.state,
				() => reducedRef.current,
			);
		}
		viewsRef.current = views;
		const layoutAll = () => {
			for (const lane of LANES) {
				views[lane].setScale(player.result);
				views[lane].layout(player.result);
				views[lane].reset(player.result, player.state);
			}
		};
		layoutAll();
		if (fromUrl.n !== params.n || fromUrl.seed !== params.seed || fromUrl.cost !== params.cost) {
			setParams(fromUrl);
		}
		describeLanes();
		setHydrated(true);

		const ro = new ResizeObserver(() => {
			for (const lane of LANES) {
				views[lane].layout(player.result);
				views[lane].reset(player.result, player.state);
			}
		});
		for (const lane of LANES) {
			const c = paneRefs.current[lane]?.querySelector(".od-grid");
			if (c) ro.observe(c);
		}
		const mo = new MutationObserver(() => {
			for (const lane of LANES) {
				views[lane].grid.readColours();
				views[lane].grid.redraw();
			}
		});
		mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
		return () => {
			player.destroy();
			ro.disconnect();
			mo.disconnect();
			mq.removeEventListener("change", onMq);
		};
	}, []);

	// A new run (N, seed or price changed): load it, re-layout, and keep the URL in step.
	useEffect(() => {
		const p = playerRef.current;
		const v = viewsRef.current;
		if (!p || !v) return;
		if (p.result !== result) {
			p.load(result);
			for (const lane of LANES) {
				v[lane].setScale(result);
				v[lane].layout(result);
				v[lane].reset(result, p.state);
			}
			describeLanes();
		}
		const q = demoQuery(params);
		if (window.location.search !== q) {
			window.history.replaceState(
				null,
				"",
				`${window.location.pathname}${q}${window.location.hash}`,
			);
		}
	}, [result, params, describeLanes]);

	useEffect(() => {
		if (playerRef.current) playerRef.current.speed = SPEEDS[speedIdx] ?? 1;
	}, [speedIdx]);

	const fire = useCallback(() => {
		const p = playerRef.current;
		if (!p) return;
		if (reducedRef.current) p.jumpToEnd();
		else p.fire();
		// The ledgers are the show: if they sit mostly below the fold, bring them up.
		const panes = rootRef.current?.querySelector(".od-panes");
		if (panes && panes.getBoundingClientRect().top > window.innerHeight * 0.55) {
			panes.scrollIntoView({ behavior: reducedRef.current ? "auto" : "smooth", block: "start" });
		}
	}, []);
	const toggle = useCallback(() => {
		const p = playerRef.current;
		if (!p) return;
		if (p.status === "idle" || p.status === "done") fire();
		else p.toggle();
	}, [fire]);
	const step = useCallback(() => {
		playerRef.current?.step();
	}, []);

	// Keyboard: Space play/pause, → step, R replay. Only while the demo is on screen, never while
	// typing in a field, and Space is left to buttons (it presses them) and the page elsewhere.
	useEffect(() => {
		let onScreen = false;
		const root = rootRef.current;
		const io = new IntersectionObserver(([e]) => {
			onScreen = !!e?.isIntersecting;
		});
		if (root) io.observe(root);
		const onKey = (e: KeyboardEvent) => {
			if (!onScreen || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
			const t = e.target as HTMLElement | null;
			const tag = t?.tagName;
			if (tag === "TEXTAREA" || tag === "SELECT" || t?.isContentEditable) return;
			const isInput = tag === "INPUT";
			const isRange = isInput && (t as HTMLInputElement).type === "range";
			if (e.key === " " || e.code === "Space") {
				if (isInput || tag === "BUTTON" || tag === "SUMMARY" || tag === "A") return;
				e.preventDefault();
				toggle();
			} else if (e.key === "ArrowRight") {
				if (isInput || isRange) return;
				e.preventDefault();
				step();
			} else if (e.key === "r" || e.key === "R") {
				if (isInput) return;
				e.preventDefault();
				fire();
			}
		};
		window.addEventListener("keydown", onKey);
		return () => {
			window.removeEventListener("keydown", onKey);
			io.disconnect();
		};
	}, [toggle, step, fire]);

	const update = (next: Partial<DemoParams>) => setParams((p) => ({ ...p, ...next }));

	const copyLink = async () => {
		try {
			await navigator.clipboard.writeText(window.location.href);
			setCopied(true);
			window.setTimeout(() => setCopied(false), 2000);
		} catch {
			setCopied(false);
		}
	};

	const playing = status === "playing";
	const fired = status !== "idle";
	const s = result.summary;
	const done = status === "done";

	return (
		<div className="od" ref={rootRef} data-status={status} data-hydrated={hydrated}>
			<form className="od-form" aria-label="Run the burst" onSubmit={(e) => e.preventDefault()}>
				<div className="od-actions">
					<button
						type="button"
						className="btn-primary od-fire"
						onClick={fire}
						disabled={!hydrated}
						data-goatcounter-click="demo-run"
					>
						Fire {params.n.toLocaleString("en")} requests{" "}
						<span className="arrow" aria-hidden="true">
							▸
						</span>
					</button>
					<fieldset className="od-transport">
						<legend className="sr-only">Playback</legend>
						<button type="button" onClick={toggle} disabled={!hydrated}>
							{playing ? <IconPause /> : <IconPlay />}
							<span>{playing ? "Pause" : "Play"}</span>
						</button>
						<button type="button" onClick={step} disabled={!hydrated}>
							<IconStep />
							<span>Step</span>
						</button>
						<button type="button" onClick={fire} disabled={!hydrated || !fired}>
							<IconReplay />
							<span>Replay</span>
						</button>
					</fieldset>
				</div>

				<div className="od-settings">
					<div className="od-field od-field-n">
						<label htmlFor="od-n">Requests, all at once</label>
						<div className="od-range">
							<input
								id="od-n"
								type="range"
								min={N_MIN}
								max={N_UI_MAX}
								step={N_STEP}
								value={params.n}
								onChange={(e) => update({ n: clampN(Number(e.target.value)) })}
								aria-describedby="od-n-out"
							/>
							<output id="od-n-out" htmlFor="od-n" className="mono">
								{params.n.toLocaleString("en")}
							</output>
						</div>
					</div>
					<div className="od-field od-field-seed">
						<label htmlFor="od-seed">Seed</label>
						<div className="od-seed">
							<input
								id="od-seed"
								className="mono"
								type="number"
								inputMode="numeric"
								min={0}
								max={SEED_MAX}
								value={params.seed}
								onChange={(e) => {
									const v = Number(e.target.value);
									if (Number.isFinite(v)) update({ seed: clampSeed(v) });
								}}
							/>
							<button
								type="button"
								className="od-link-btn"
								onClick={() => update({ seed: newSeed(Math.random, params.seed) })}
							>
								New seed
							</button>
						</div>
					</div>
					<fieldset className="od-field od-field-cost">
						<legend>Price of a request</legend>
						<label>
							<input
								type="radio"
								name="od-cost"
								value="fixed"
								checked={params.cost === "fixed"}
								onChange={() => update({ cost: "fixed" })}
							/>
							<span>1 credit each</span>
						</label>
						<label>
							<input
								type="radio"
								name="od-cost"
								value="variable"
								checked={params.cost === "variable"}
								onChange={() => update({ cost: "variable" })}
							/>
							<span>varies: up to {VARIABLE_MAX_BOUND} held, less used</span>
						</label>
					</fieldset>
					<div className="od-field od-field-speed">
						<label htmlFor="od-speed">Speed</label>
						<div className="od-range">
							<input
								id="od-speed"
								type="range"
								min={0}
								max={SPEEDS.length - 1}
								step={1}
								value={speedIdx}
								onChange={(e) => setSpeedIdx(Number(e.target.value))}
								aria-valuetext={`${SPEEDS[speedIdx]} times`}
							/>
							<output htmlFor="od-speed" className="mono">
								{fmtSpeed(SPEEDS[speedIdx] ?? 1)}
							</output>
						</div>
					</div>
				</div>
				<p className="small-print od-keys">
					Keys while the demo is on screen: <kbd>Space</kbd> play or pause · <kbd>→</kbd> one event
					· <kbd>R</kbd> replay
				</p>
			</form>

			<div className="od-panes">
				{LANES.map((lane) => {
					const c = COPY[lane];
					const final = s[lane];
					const over = final.finalBalance < 0;
					return (
						<article
							key={lane}
							className={`od-pane od-${lane}`}
							aria-labelledby={`od-${lane}-title`}
							ref={(el) => {
								paneRefs.current[lane] = el;
							}}
						>
							<header className="od-pane-head">
								<p className="small-print od-ledger">{c.ledger}</p>
								<h2 id={`od-${lane}-title`} className="serif">
									{c.title}
								</h2>
								<p className="od-how">{c.how}</p>
							</header>

							<div className="od-bal">
								<span className="serif od-bal-label">Available balance</span>
								<span className="mono od-bal-fig">
									<span data-od="balance">{credits(result.params.walletCredits)}</span>
									<small> cr</small>
								</span>
							</div>
							<div className="od-meter" aria-hidden="true">
								<div className="od-meter-track">
									<div className="od-meter-neg">
										<i data-od="fill-neg" />
									</div>
									<div className="od-meter-pos">
										<i data-od="fill-pos" />
									</div>
								</div>
								<div className="od-meter-scale small-print">
									<span data-od="meter-min">−</span>
									<span className="od-zero">0.00</span>
									<span data-od="meter-max">{credits(result.params.walletCredits)}</span>
								</div>
								<p className="small-print od-floor">{c.floor}</p>
							</div>

							<div className="od-grid">
								<canvas
									data-od="canvas"
									role="img"
									aria-label={labels[lane] || `${params.n} requests, one dot each, none fired yet.`}
								/>
								<div className={`od-final${done ? " on" : ""}`} aria-hidden="true">
									<span className={`stamp ${over ? "stamp-refused" : "stamp-paid"}`}>
										{over ? "overdrawn ✕" : "balanced ✓"}
									</span>
								</div>
							</div>

							<dl className="od-counts">
								<div>
									<dt>paid</dt>
									<dd className="mono" data-od="succeeded">
										0
									</dd>
								</div>
								{lane === "naive" ? (
									<div className="od-c-over">
										<dt>of them overspent</dt>
										<dd className="mono" data-od="overspent">
											0
										</dd>
									</div>
								) : (
									<div className="od-c-ref">
										<dt>refused at the door</dt>
										<dd className="mono" data-od="refused">
											0
										</dd>
									</div>
								)}
								<div>
									<dt>in flight</dt>
									<dd className="mono" data-od="inflight">
										0
									</dd>
								</div>
								{lane === "reserve" && (
									<div>
										<dt>held</dt>
										<dd className="mono" data-od="held">
											0.00
										</dd>
									</div>
								)}
							</dl>

							<div className="od-journal" aria-hidden="true">
								<p className="small-print od-journal-h">Journal · newest last</p>
								<ol>
									{Array.from({ length: JOURNAL_ROWS }, (_, i) => (
										// biome-ignore lint/suspicious/noArrayIndexKey: fixed rows, rewritten in place
										<li key={i} data-od="row" data-tone="empty">
											<span className="mono" />
											<span />
											<span className="mono" />
										</li>
									))}
								</ol>
							</div>
						</article>
					);
				})}
			</div>

			<Legend />

			<div className="od-foot">
				<p className="small-print od-clock">
					<span ref={clockRef}>
						t = 0.000 s simulated · event 0 of {result.trace.length.toLocaleString("en")}
					</span>
				</p>
				<p className="od-summary" role="status" aria-live="polite" aria-atomic="true">
					{summary}
				</p>
				{!done && (
					<p className="od-ready" aria-hidden={summary ? true : undefined}>
						{playing
							? "Firing…"
							: `One wallet of ${result.params.walletCredits} credits. Press Fire to send ${params.n.toLocaleString("en")} requests at once.`}
					</p>
				)}
				<div className="od-replay">
					<span className="small-print">Replay ID</span>
					<code className="mono od-hash" data-testid="replay-id">
						{replayId}
					</code>
					<span className="small-print od-params">
						seed {params.seed} · N {params.n} ·{" "}
						{params.cost === "fixed" ? "1 credit each" : "variable price"}
					</span>
					<button type="button" className="od-link-btn" onClick={copyLink} disabled={!hydrated}>
						{copied ? "Link copied" : "Copy link to this run"}
					</button>
				</div>
			</div>

			<TraceTable result={result} replayId={replayId} hydrated={hydrated} />
		</div>
	);
}

function Legend() {
	return (
		<ul className="od-legend small-print" aria-label="Legend">
			<li>
				<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
					<circle cx="6" cy="6" r="1.4" className="g-pending" />
				</svg>
				not yet arrived
			</li>
			<li>
				<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
					<circle cx="6" cy="6" r="3.6" className="g-held" />
				</svg>
				in flight: held (or read, on the left)
			</li>
			<li>
				<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
					<circle cx="6" cy="6" r="4" className="g-paid" />
				</svg>
				paid
			</li>
			<li>
				<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
					<rect x="2.8" y="2.8" width="6.4" height="6.4" className="g-refused" />
				</svg>
				refused at the door
			</li>
			<li>
				<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
					<rect x="2" y="2" width="8" height="8" className="g-over" />
					<rect x="3.8" y="5.4" width="4.4" height="1.2" className="g-over-minus" />
				</svg>
				overspent: paid with credit that wasn't there
			</li>
		</ul>
	);
}

function IconPlay() {
	return (
		<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
			<path d="M5 3.5v9l7-4.5z" fill="currentColor" />
		</svg>
	);
}
function IconPause() {
	return (
		<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
			<path d="M4.5 3.5h2.4v9H4.5zM9.1 3.5h2.4v9H9.1z" fill="currentColor" />
		</svg>
	);
}
function IconStep() {
	return (
		<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
			<path d="M3.5 3.5v9l6-4.5zM10.5 3.5h2v9h-2z" fill="currentColor" />
		</svg>
	);
}
function IconReplay() {
	return (
		<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
			<path
				d="M3.2 8a4.8 4.8 0 1 0 1.4-3.4M3.2 2.6v2.6h2.6"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}
