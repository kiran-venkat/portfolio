/**
 * PostgresPanel (plan §7): "Don't trust the simulation? Run real Postgres in your browser."
 * Nothing of PGlite loads until the visitor presses Start: then a dynamic import brings in the
 * loader, a Web Worker downloads Postgres (PGlite), and the trimmed ledger schema is created. Three
 * experiments post real journal entries; Postgres's own errors are shown verbatim.
 * The "Show SQL" block is server-rendered by the page and passed in as children.
 */
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { Account, Pg, TapeEntry } from "./postgres";
import "./postgres-panel.css";

type Phase = "idle" | "loading" | "ready" | "failed";

const ACCOUNT_LABEL: Record<Account["code"], string> = {
	customer_available: "customer_available",
	customer_reserved: "customer_reserved",
	revenue_usage: "revenue_usage",
	grants: "grants",
};

export default function PostgresPanel({
	size,
	concurrencyUrl,
	children,
}: {
	/** e.g. "5.4 MB", measured at build. */
	size: string;
	/** The repo's test:concurrency results. */
	concurrencyUrl: string;
	children?: ReactNode;
}) {
	const [phase, setPhase] = useState<Phase>("idle");
	const [loadError, setLoadError] = useState("");
	const [busy, setBusy] = useState(false);
	const [progress, setProgress] = useState<number | null>(null);
	const [accounts, setAccounts] = useState<Account[]>([]);
	const [tape, setTape] = useState<TapeEntry[]>([]);
	const [announce, setAnnounce] = useState("");
	const [meta, setMeta] = useState({ version: "", startMs: 0 });
	const pgRef = useRef<Pg | null>(null);
	const [hydrated, setHydrated] = useState(false);
	useEffect(() => setHydrated(true), []);

	const refresh = useCallback(async () => {
		if (pgRef.current) setAccounts(await pgRef.current.accounts());
	}, []);

	const start = async () => {
		setPhase("loading");
		setAnnounce("Starting Postgres in your browser.");
		try {
			const { startPostgres } = await import("./postgres");
			const pg = await startPostgres();
			pgRef.current = pg;
			setMeta({ version: pg.version, startMs: pg.startMs });
			await refresh();
			setPhase("ready");
			setAnnounce(`Postgres ${pg.version} is running. The wallet holds 100 credits.`);
		} catch (e) {
			setLoadError(e instanceof Error ? e.message : String(e));
			setPhase("failed");
			setAnnounce("Postgres could not start in this browser.");
		}
	};

	const act = async (fn: (pg: Pg) => Promise<TapeEntry | null>) => {
		const pg = pgRef.current;
		if (!pg || busy) return;
		setBusy(true);
		try {
			const entry = await fn(pg);
			if (entry) {
				setTape((t) => [entry, ...t].slice(0, 3));
				setAnnounce(
					entry.ok
						? `${entry.title}: committed.`
						: `${entry.title}: Postgres rejected it${entry.at === "commit" ? " at COMMIT" : ""}. ERROR: ${entry.error?.message ?? ""}`,
				);
			}
			await refresh();
		} finally {
			setBusy(false);
			setProgress(null);
		}
	};

	const ready = phase === "ready";

	return (
		<div className="pg" data-phase={phase}>
			<header className="pg-head">
				<h3 className="serif pg-title">
					Don’t trust the simulation? <em>Run real Postgres in your browser.</em>
				</h3>
				<p className="pg-dek">
					PGlite is Postgres compiled to WebAssembly. On your click it starts in a Web Worker on
					this page, creates a trimmed copy of the gateway’s ledger schema, and funds one wallet
					with 100 credits. Then try to break it.
				</p>
			</header>

			{phase === "idle" || phase === "loading" ? (
				<div className="pg-start">
					<button
						type="button"
						className="btn-primary pg-go"
						onClick={start}
						disabled={phase === "loading"}
						hidden={!hydrated}
						data-goatcounter-click="demo-postgres"
					>
						{phase === "loading" ? "Starting Postgres…" : "Start Postgres"}
						<span className="pg-size mono">{size}</span>
					</button>
					<p className="small-print pg-start-note">
						{!hydrated
							? `Starting Postgres needs JavaScript (about ${size}). The SQL is below either way.`
							: phase === "loading"
								? "Downloading Postgres and creating the schema. It's cached after the first time."
								: `Downloads about ${size} once. Nothing loads until you press the button.`}
					</p>
				</div>
			) : null}

			{phase === "failed" && (
				<p className="pg-failed">
					Postgres couldn’t start in this browser ({loadError}). The SQL below is what it would have
					run.
				</p>
			)}

			{ready && (
				<div className="pg-live">
					<p className="small-print pg-status">
						<span className="stamp stamp-paid">running</span> PostgreSQL {meta.version} (PGlite) in
						a Web Worker · started in {(meta.startMs / 1000).toFixed(1)} s
					</p>
					<table className="pg-accounts">
						<caption className="small-print">
							The wallet, read back from Postgres after every action
						</caption>
						<thead>
							<tr>
								<th scope="col">ledger_accounts.code</th>
								<th scope="col">normal side</th>
								<th scope="col" className="r">
									balance
								</th>
								<th scope="col" className="r">
									min_balance
								</th>
							</tr>
						</thead>
						<tbody>
							{accounts.map((a) => (
								<tr key={a.code} data-code={a.code}>
									<td className="mono">{ACCOUNT_LABEL[a.code]}</td>
									<td>{a.normal_side}</td>
									<td className="mono r" data-testid={`bal-${a.code}`}>
										{a.balance}
									</td>
									<td className="mono r">{a.min_balance ?? "none"}</td>
								</tr>
							))}
						</tbody>
					</table>
					<div className="pg-actions">
						<button type="button" onClick={() => act((pg) => pg.balancedReserve())} disabled={busy}>
							<span className="pg-act-t">Post a balanced reserve</span>
							<span className="small-print">Dr available 1 · Cr reserved 1</span>
						</button>
						<button type="button" onClick={() => act((pg) => pg.unbalancedEntry())} disabled={busy}>
							<span className="pg-act-t">Post an unbalanced entry</span>
							<span className="small-print">Dr available 1 · Cr reserved 2</span>
						</button>
						<button
							type="button"
							onClick={() => act((pg) => pg.debit101((n) => setProgress(n)))}
							disabled={busy}
						>
							<span className="pg-act-t">Debit 101 times</span>
							<span className="small-print">
								{progress !== null ? `${progress} committed…` : "from a fresh 100, 1 credit each"}
							</span>
						</button>
						<button
							type="button"
							className="pg-reset"
							onClick={() =>
								act(async (pg) => {
									await pg.reset();
									return null;
								})
							}
							disabled={busy}
						>
							Reset the wallet to 100
						</button>
					</div>
					<ol className="pg-tape" aria-label="What Postgres said, newest first">
						{tape.map((t, i) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: newest-first log, never reordered
							<li key={tape.length - i} className={t.ok ? "ok" : "err"}>
								<p className="pg-tape-h">
									<span>{t.title}</span>
									<span className={`stamp ${t.ok ? "stamp-paid" : "stamp-refused"}`}>
										{t.ok ? "committed ✓" : "rejected ✕"}
									</span>
								</p>
								<pre className="pg-sqlrun">
									{t.sql.map((l) => (l.startsWith("--") ? l : `=> ${l}`)).join("\n")}
								</pre>
								{t.ok ? (
									<pre className="pg-out">{t.note}</pre>
								) : (
									<pre className="pg-out pg-err" data-testid="pg-error">
										{`ERROR:  ${t.error?.message ?? ""}`}
										{t.error?.where ? `\nCONTEXT:  ${t.error.where}` : ""}
										{`\nSQLSTATE ${t.error?.code ?? "?"}${t.error?.code === "23514" ? " (check_violation)" : ""}${t.error?.constraint ? ` · constraint ${t.error.constraint}` : ""}`}
									</pre>
								)}
								{!t.ok && (
									<p className="small-print pg-where">
										{t.at === "commit"
											? "Raised at COMMIT by the deferred constraint trigger: every INSERT went through, and the whole entry was rolled back."
											: "Raised by the AFTER INSERT posting trigger, under the account’s row lock. The transaction was rolled back."}
									</p>
								)}
							</li>
						))}
					</ol>
				</div>
			)}

			<p className="pg-honest">
				PGlite runs one connection, so this shows the <em>constraints</em>, not the race. The race
				was proven against real Postgres: <a href={concurrencyUrl}>test:concurrency results</a>.
			</p>
			<details className="pg-show">
				<summary>Show SQL</summary>
				<div className="pg-show-body">{children}</div>
			</details>
			<p className="sr-only" role="status" aria-live="polite">
				{announce}
			</p>
		</div>
	);
}
