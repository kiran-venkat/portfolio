/**
 * Starts the in-browser Postgres and runs the panel's three experiments. Loaded only when the
 * visitor clicks "Start Postgres" (a dynamic import), so nothing of PGlite is fetched before.
 */

import data from "virtual:pglite-data";
import {
	type AccountCode,
	type EntrySpec,
	entrySql,
	GRANT_100,
	LEDGER_DDL,
	RESERVE_1,
	UNBALANCED,
	WALLET_SEED,
} from "./ledger-ddl";
import type { PgRequest, PgResponse, PgWireError } from "./pglite.worker";

export type PgErrorInfo = PgWireError;

export interface Account {
	code: AccountCode;
	normal_side: string;
	balance: number;
	min_balance: number | null;
}

export interface TapeEntry {
	title: string;
	sql: string[];
	ok: boolean;
	/** "COMMIT", or a short success note. */
	note?: string;
	error?: PgErrorInfo;
	/** Where the error was raised: at an INSERT, or at COMMIT. */
	at?: "insert" | "commit";
}

export interface Pg {
	version: string;
	startMs: number;
	accounts(): Promise<Account[]>;
	reset(): Promise<void>;
	balancedReserve(): Promise<TapeEntry>;
	unbalancedEntry(): Promise<TapeEntry>;
	debit101(onProgress?: (n: number) => void): Promise<TapeEntry>;
}

/** A request without its id (distributes over the union). */
type PgBody = PgRequest extends infer R ? (R extends PgRequest ? Omit<R, "id"> : never) : never;

/** The main-thread side of the worker protocol: one promise per request, answered in order. */
class PgClient {
	private next = 1;
	private waiting = new Map<number, (r: PgResponse) => void>();

	constructor(private worker: Worker) {
		worker.onmessage = (ev: MessageEvent<PgResponse>) => {
			this.waiting.get(ev.data.id)?.(ev.data);
			this.waiting.delete(ev.data.id);
		};
	}

	private send(req: PgBody): Promise<PgResponse> {
		const id = this.next++;
		return new Promise((resolve) => {
			this.waiting.set(id, resolve);
			this.worker.postMessage({ ...req, id });
		});
	}

	private async call(req: PgBody) {
		const r = await this.send(req);
		if (!r.ok) throw r.error;
		return r.rows ?? [];
	}

	init(data: string) {
		return this.call({ op: "init", data });
	}
	exec(sql: string) {
		return this.call({ op: "exec", sql });
	}
	async query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[] }> {
		return {
			rows: (await this.call(params ? { op: "query", sql, params } : { op: "query", sql })) as T[],
		};
	}
}

function errorInfo(e: unknown): PgErrorInfo {
	if (e && typeof e === "object" && "message" in e) return e as PgErrorInfo;
	return { message: String(e) };
}

export async function startPostgres(): Promise<Pg> {
	const t0 = performance.now();
	const worker = new Worker(new URL("./pglite.worker.ts", import.meta.url), { type: "module" });
	const db = new PgClient(worker);
	await db.init(data.url);
	await db.exec(LEDGER_DDL);
	const v = await db.query<{ v: string }>("SELECT split_part(version(), ' ', 2) AS v");
	const ids = new Map<AccountCode, string>();

	/** One entry in its own transaction. Throws the Postgres error, tagged with where it struck. */
	async function post(e: EntrySpec): Promise<void> {
		await db.exec("BEGIN");
		try {
			const entry = (
				await db.query<{ id: string }>(
					"INSERT INTO journal_entries (kind) VALUES ($1) RETURNING id",
					[e.kind],
				)
			).rows[0]?.id;
			for (const [code, amount] of e.postings) {
				await db.query(
					"INSERT INTO ledger_postings (entry_id, account_id, amount) VALUES ($1, $2, $3)",
					[entry, ids.get(code), amount],
				);
			}
		} catch (err) {
			await db.exec("ROLLBACK");
			throw Object.assign(errorInfo(err), { at: "insert" as const });
		}
		try {
			await db.exec("COMMIT");
		} catch (err) {
			// A failed COMMIT has already rolled the transaction back.
			throw Object.assign(errorInfo(err), { at: "commit" as const });
		}
	}

	async function run(title: string, e: EntrySpec): Promise<TapeEntry> {
		try {
			await post(e);
			return { title, sql: entrySql(e), ok: true, note: "COMMIT" };
		} catch (err) {
			const { at, ...error } = err as PgErrorInfo & { at: "insert" | "commit" };
			return { title, sql: entrySql(e), ok: false, error, at };
		}
	}

	/** A fresh wallet funded with one balanced grant. TRUNCATE skips the row triggers (the
	 * append-only and no-delete rules), as the gateway's own tests do to clean up. */
	async function reset(): Promise<void> {
		await db.exec("TRUNCATE ledger_postings, journal_entries, ledger_accounts");
		await db.exec(WALLET_SEED);
		ids.clear();
		const rows = await db.query<{ code: AccountCode; id: string }>(
			"SELECT code, id FROM ledger_accounts",
		);
		for (const r of rows.rows) ids.set(r.code, r.id);
		await post(GRANT_100);
	}

	await reset();
	const startMs = performance.now() - t0;

	return {
		version: v.rows[0]?.v ?? "",
		startMs,
		async accounts() {
			const r = await db.query<Account>(
				"SELECT code, normal_side, balance::int AS balance, min_balance::int AS min_balance FROM ledger_accounts ORDER BY array_position(ARRAY['customer_available','customer_reserved','revenue_usage','grants'], code)",
			);
			return r.rows;
		},
		reset,
		balancedReserve: () => run("Post a balanced reserve", RESERVE_1),
		unbalancedEntry: () => run("Post an unbalanced entry", UNBALANCED),
		async debit101(onProgress) {
			await reset();
			let committed = 0;
			for (let i = 1; i <= 101; i++) {
				try {
					await post(RESERVE_1);
					committed++;
					if (i % 10 === 0) onProgress?.(committed);
				} catch (err) {
					onProgress?.(committed);
					const { at, ...error } = err as PgErrorInfo & { at: "insert" | "commit" };
					return {
						title: `Debit 1 credit, 101 times: ${committed} committed, then #${i}`,
						sql: [
							`-- ${committed} reserves like this one committed, each in its own transaction:`,
							...entrySql(RESERVE_1),
						],
						ok: false,
						error,
						at,
					};
				}
			}
			return {
				title: "Debit 1 credit, 101 times",
				sql: entrySql(RESERVE_1),
				ok: true,
				note: `${committed} committed`,
			};
		},
	};
}
