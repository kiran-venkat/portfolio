import NumberFlow from "@number-flow/react";
import { describeSnapshot, type SimEvent } from "../../lib/sim";
import { useLedgerSim } from "../../lib/useLedgerSim";
import "./live-ledger-hero.css";

const VISIBLE = 8;

function lineFor(e: SimEvent) {
	const no = `№${String(e.id + 1).padStart(3, "0")}`;
	if (e.kind === "hold")
		return {
			no,
			ref: false,
			what: `reserve up to ${e.bound}`,
			amt: `−${e.bound}.00`,
			extra: "",
			stamp: "held" as const,
		};
	if (e.kind === "settle") {
		const back = e.bound - e.actual;
		// A settle refers back to its own earlier reserve line (↳ №020), so it can sit below later
		// requests: the statement is in time order, not number order.
		return {
			no,
			ref: true,
			what: `settle ${e.actual} of ${e.bound}`,
			amt: back > 0 ? `+${back}.00` : "0.00",
			extra: back > 0 ? "unused, returned" : "",
			stamp: "paid" as const,
		};
	}
	return {
		no,
		ref: false,
		what: `asks for ${e.bound}`,
		amt: "—",
		extra: `only ${e.available} left`,
		stamp: "refused" as const,
	};
}

const STAMP_TEXT = { held: "held", paid: "paid ✓", refused: "refused ✕" } as const;

export default function LiveLedgerHero() {
	// Slower than D1: the motion personality is a printer, not a telemetry feed.
	const { cycle, snap, reduced, toggle, rootRef, cycleNo, toppingUp, userPaused } = useLedgerSim(
		VISIBLE,
		0.62,
	);
	const lines = snap.lastEvents.slice().reverse(); // oldest first, newest at the bottom
	const credits = cycle.credits;

	return (
		<div className="stmt-wrap" ref={rootRef as React.RefObject<HTMLDivElement>}>
			<article className="stmt" aria-labelledby="stmt-title">
				<header className="stmt-head">
					<div>
						<h2 id="stmt-title" className="serif stmt-title">
							Statement of account
						</h2>
						<p className="small-print">
							demo wallet · seed {cycle.seed} · opening balance {credits}.00 cr
						</p>
					</div>
					<button
						type="button"
						className="stmt-pause"
						onClick={toggle}
						aria-pressed={userPaused}
						disabled={reduced}
					>
						{reduced ? "Printing off" : userPaused ? "Resume printing" : "Pause printing"}
					</button>
				</header>
				<div className="stmt-cols small-print" aria-hidden="true">
					<span>ref</span>
					<span>entry</span>
					<span className="r">credits</span>
					<span className="r">status</span>
				</div>
				<ol
					className="stmt-lines"
					key={cycleNo}
					aria-hidden="true"
					style={{ height: `calc(${VISIBLE} * var(--lh))` }}
				>
					{lines.map((e, i) => {
						const l = lineFor(e);
						const fromBottom = lines.length - 1 - i;
						return (
							<li
								key={`${e.t}-${e.id}-${e.kind}`}
								className={`stmt-line k-${l.stamp}${fromBottom === 0 ? " newest" : ""}`}
								style={{ transform: `translateY(calc(${VISIBLE - 1 - fromBottom} * var(--lh)))` }}
							>
								<span className={`mono no${l.ref ? " ref" : ""}`}>
									{l.ref && (
										<svg className="hook" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
											<path d="M2.5 1V6.5H8.5M6.5 4.5L8.5 6.5L6.5 8.5" />
										</svg>
									)}
									{l.no}
								</span>
								<span className="what">
									{l.what}
									{l.extra && (
										<em>
											{"\u00a0· "}
											{l.extra}
										</em>
									)}
								</span>
								<span className="mono amt r">{l.amt}</span>
								<span className="r">
									<span className={`stamp stamp-${l.stamp}`}>{STAMP_TEXT[l.stamp]}</span>
								</span>
							</li>
						);
					})}
				</ol>
				<footer className="stmt-foot">
					<div className="stmt-bal">
						<span className="serif stmt-bal-label">Available balance</span>
						<span className="mono stmt-bal-fig" aria-hidden="true">
							<NumberFlow
								value={snap.available}
								format={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }}
								willChange
							/>
							<small> cr</small>
						</span>
					</div>
					<p className="small-print stmt-sub" aria-hidden="true">
						held {snap.held}.00 · spent {snap.spent}.00 · {snap.refusedCount} refused at the door
						{toppingUp && (
							<span className="stmt-topup"> · statement closed, topping up to {credits}.00</span>
						)}
					</p>
					<p className="small-print stmt-floor">
						The balance can’t go below 0.00: a request is refused before it can overspend.
					</p>
				</footer>
				<p className="sr-only">{describeSnapshot(snap, credits)}</p>
			</article>
		</div>
	);
}
