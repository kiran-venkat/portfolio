/**
 * The Postgres worker: PGlite (Postgres compiled to WebAssembly) off the main thread, behind a
 * small message protocol. Not PGliteWorker: its RPC passes only an error's message across the
 * worker boundary, and the panel's point is Postgres's own error, verbatim, with its SQLSTATE
 * and constraint name. One page, one connection, so its multi-tab leader election isn't needed.
 *
 * PGlite fetches its own .wasm files (the CDN compresses those). The filesystem bundle is the
 * exception: the CDN doesn't compress its file type, so the build ships a gzip copy
 * (virtual:pglite-data) whose URL arrives with "init", and it is inflated here.
 */
import { PGlite } from "@electric-sql/pglite";

export type PgRequest =
	| { id: number; op: "init"; data: string }
	| { id: number; op: "exec"; sql: string }
	| { id: number; op: "query"; sql: string; params?: unknown[] };

export interface PgWireError {
	message: string;
	severity?: string;
	code?: string;
	constraint?: string;
	table?: string;
	where?: string;
	detail?: string;
	hint?: string;
}

export type PgResponse =
	| { id: number; ok: true; rows?: Record<string, unknown>[] }
	| { id: number; ok: false; error: PgWireError };

async function bundle(url: string): Promise<Blob> {
	const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
	// gzip magic 1f 8b: inflate. Without it, a server already decoded it for us.
	if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new Blob([bytes]);
	const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
	return new Response(stream).blob();
}

function wireError(e: unknown): PgWireError {
	const o = (e ?? {}) as Record<string, unknown>;
	const out: PgWireError = { message: typeof o.message === "string" ? o.message : String(e) };
	for (const k of ["severity", "code", "constraint", "table", "where", "detail", "hint"] as const) {
		const v = o[k];
		if (typeof v === "string" && v) out[k] = v;
	}
	return out;
}

let db: Promise<PGlite> | null = null;
const scope = self as unknown as {
	postMessage(m: PgResponse): void;
	onmessage: ((ev: MessageEvent<PgRequest>) => void) | null;
};

scope.onmessage = async (ev) => {
	const req = ev.data;
	try {
		if (req.op === "init") {
			db ??= bundle(req.data).then((fsBundle) => PGlite.create({ fsBundle }));
			await db;
			scope.postMessage({ id: req.id, ok: true });
			return;
		}
		if (!db) throw new Error("Postgres is not started");
		const pg = await db;
		if (req.op === "exec") {
			await pg.exec(req.sql);
			scope.postMessage({ id: req.id, ok: true });
		} else {
			const r = await pg.query<Record<string, unknown>>(req.sql, req.params);
			scope.postMessage({ id: req.id, ok: true, rows: r.rows });
		}
	} catch (e) {
		scope.postMessage({ id: req.id, ok: false, error: wireError(e) });
	}
};
