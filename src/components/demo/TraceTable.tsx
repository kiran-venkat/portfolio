/**
 * TraceTable: the event-table alternative to the canvas (plan §7 accessibility). The first 50
 * events of the run as a real table, server-rendered for the default run (so it works with JS
 * off), plus a download of the full trace as JSON.
 */
import type { SimResult, TraceEvent } from "../../lib/sim/overspend";
import { credits } from "./player";

export const TABLE_ROWS = 50;

const KIND: Record<TraceEvent["kind"], string> = {
	read: "reads the balance",
	refuse: "refused",
	charge: "charged",
	reserve: "reserved",
	settle: "settled",
};

export function traceJson(result: SimResult, replayId: string): string {
	return JSON.stringify(
		{
			replayId,
			params: result.params,
			summary: result.summary,
			events: result.trace,
		},
		null,
		1,
	);
}

export function TraceTable({
	result,
	replayId,
	hydrated,
}: {
	result: SimResult;
	replayId: string;
	hydrated: boolean;
}) {
	const rows = result.trace.slice(0, TABLE_ROWS);
	const total = result.trace.length;
	const p = result.params;

	const download = () => {
		const blob = new Blob([traceJson(result, replayId)], { type: "application/json" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `overspend-seed${p.seed}-n${p.n}-${p.costMode}-${replayId}.json`;
		document.body.appendChild(a);
		a.click();
		a.remove();
		window.setTimeout(() => URL.revokeObjectURL(url), 1000);
	};

	return (
		<details className="od-trace">
			<summary>
				The run as a table: the first {Math.min(TABLE_ROWS, total)} of {total.toLocaleString("en")}{" "}
				events
			</summary>
			<div className="od-trace-body">
				<p className="small-print">
					Times are simulated milliseconds after the burst. Both ledgers get the same requests; the
					balance is each ledger’s available credit after the event.
				</p>
				{/* biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be focusable */}
				<section className="od-trace-scroll" aria-label="Trace events" tabIndex={0}>
					<table>
						<thead>
							<tr>
								<th scope="col">t (ms)</th>
								<th scope="col">Ledger</th>
								<th scope="col">Request</th>
								<th scope="col">Event</th>
								<th scope="col" className="r">
									Credits
								</th>
								<th scope="col" className="r">
									Balance after
								</th>
							</tr>
						</thead>
						<tbody>
							{rows.map((e, i) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: the trace is append-only and ordered
								<tr key={i}>
									<td className="mono">{e.t}</td>
									<td>
										{e.lane === "naive" ? "A · check, then charge" : "B · reserve, then settle"}
									</td>
									<td className="mono">№{String(e.reqId + 1).padStart(4, "0")}</td>
									<td>{KIND[e.kind]}</td>
									<td className="mono r">{e.amount}</td>
									<td className="mono r">{credits(e.balanceAfter)}</td>
								</tr>
							))}
						</tbody>
					</table>
				</section>
				<button type="button" className="od-link-btn" onClick={download} hidden={!hydrated}>
					Download the full trace as JSON ({total.toLocaleString("en")} events)
				</button>
			</div>
		</details>
	);
}
