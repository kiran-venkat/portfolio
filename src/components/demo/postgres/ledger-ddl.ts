/**
 * The gateway's ledger schema, trimmed for the in-browser Postgres panel (plan §7). A re-statement
 * of the public llm-gateway repo's migration (prisma/migrations/20261220120000_billing_ledger at
 * 02fd9a7), not anything from an employer.
 *
 * Trimmed: one wallet, so no tenants (tenant_id, its foreign keys and the tenant-match check
 * are gone); four of the eight account codes; credits instead of micro-credits; no idempotency
 * key, request hash or reversal columns. Kept as written: the balance CHECK, the AFTER INSERT
 * posting trigger (row lock, floor test, error format), the balance guard, the DEFERRABLE
 * INITIALLY DEFERRED "entry sums to zero" constraint triggers, and append-only postings.
 */
export const LEDGER_DDL = `-- Accounts: the balance is cached in the account's normal-side orientation.
CREATE TABLE ledger_accounts (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code        text NOT NULL UNIQUE,
  normal_side text NOT NULL,
  balance     bigint NOT NULL DEFAULT 0,
  min_balance bigint,
  version     bigint NOT NULL DEFAULT 0,
  CONSTRAINT ledger_accounts_code_check
    CHECK (code IN ('customer_available', 'customer_reserved', 'revenue_usage', 'grants')),
  CONSTRAINT ledger_accounts_normal_side_check CHECK (normal_side IN ('debit', 'credit')),
  CONSTRAINT ledger_accounts_code_side_check
    CHECK ((code IN ('customer_available', 'customer_reserved', 'revenue_usage'))
           = (normal_side = 'credit')),
  -- Overspend is a constraint violation, not an application promise.
  CONSTRAINT ledger_accounts_min_balance_check
    CHECK (min_balance IS NULL OR balance >= min_balance)
);

CREATE TABLE journal_entries (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind      text NOT NULL CHECK (kind IN ('grant', 'reserve', 'settle', 'release')),
  posted_at timestamptz NOT NULL DEFAULT now()
);

-- Postings are signed: + debit, − credit.
CREATE TABLE ledger_postings (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id   uuid NOT NULL REFERENCES journal_entries (id),
  account_id uuid NOT NULL REFERENCES ledger_accounts (id),
  amount     bigint NOT NULL CONSTRAINT ledger_postings_amount_check CHECK (amount <> 0)
);

-- 1. Posting insert → account balance, under the account's row lock. The floor is tested here,
--    so the error names the account and the amounts; the CHECK above is the backstop.
CREATE FUNCTION ledger_postings_apply() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  acct RECORD;
  delta bigint;
BEGIN
  SELECT a.code, a.normal_side, a.balance, a.min_balance
    INTO acct
    FROM ledger_accounts a
   WHERE a.id = NEW.account_id
   FOR NO KEY UPDATE;

  delta := CASE WHEN acct.normal_side = 'debit' THEN NEW.amount ELSE -NEW.amount END;

  IF acct.min_balance IS NOT NULL AND acct.balance + delta < acct.min_balance THEN
    RAISE EXCEPTION 'insufficient balance: account=% code=% balance=% change=% min_balance=%',
        NEW.account_id, acct.code, acct.balance, delta, acct.min_balance
      USING ERRCODE = 'check_violation',
            CONSTRAINT = 'ledger_accounts_min_balance_check',
            TABLE = 'ledger_accounts';
  END IF;

  UPDATE ledger_accounts
     SET balance = balance + delta,
         version = version + 1
   WHERE id = NEW.account_id;
  RETURN NULL;
END;
$$;

CREATE TRIGGER ledger_postings_apply_balance
  AFTER INSERT ON ledger_postings
  FOR EACH ROW EXECUTE FUNCTION ledger_postings_apply();

-- The balance changes only through the posting trigger above.
CREATE FUNCTION ledger_accounts_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.code IS DISTINCT FROM OLD.code OR NEW.normal_side IS DISTINCT FROM OLD.normal_side THEN
    RAISE EXCEPTION 'ledger account % : code and normal_side are immutable', OLD.id
      USING ERRCODE = 'restrict_violation';
  END IF;
  IF (NEW.balance IS DISTINCT FROM OLD.balance OR NEW.version IS DISTINCT FROM OLD.version)
     AND pg_trigger_depth() < 2 THEN
    RAISE EXCEPTION 'ledger account % : balance changes only through ledger_postings', OLD.id
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER ledger_accounts_guard
  BEFORE UPDATE ON ledger_accounts
  FOR EACH ROW EXECUTE FUNCTION ledger_accounts_guard();

-- 2. Deferred: every entry balances and has at least 2 postings, checked at COMMIT.
CREATE FUNCTION journal_entry_check_balanced(p_entry_id uuid) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  n bigint;
  total numeric;
BEGIN
  SELECT count(*), COALESCE(sum(amount), 0) INTO n, total
    FROM ledger_postings WHERE entry_id = p_entry_id;
  IF n < 2 THEN
    RAISE EXCEPTION 'journal entry % has % posting(s); at least 2 are required', p_entry_id, n
      USING ERRCODE = 'check_violation', CONSTRAINT = 'journal_entries_min_postings';
  END IF;
  IF total <> 0 THEN
    RAISE EXCEPTION 'journal entry % is unbalanced: postings sum to %', p_entry_id, total
      USING ERRCODE = 'check_violation', CONSTRAINT = 'journal_entries_balanced';
  END IF;
END;
$$;

CREATE FUNCTION journal_entries_check_balanced_trg() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM journal_entry_check_balanced(NEW.id);
  RETURN NULL;
END;
$$;

CREATE FUNCTION ledger_postings_check_balanced_trg() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM journal_entry_check_balanced(NEW.entry_id);
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER journal_entries_balanced
  AFTER INSERT ON journal_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION journal_entries_check_balanced_trg();

CREATE CONSTRAINT TRIGGER ledger_postings_balanced
  AFTER INSERT ON ledger_postings
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION ledger_postings_check_balanced_trg();

-- 3. Append-only: a correction is a new entry, never an edit.
CREATE FUNCTION ledger_reject_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only: % is not allowed', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER journal_entries_append_only
  BEFORE UPDATE OR DELETE ON journal_entries
  FOR EACH ROW EXECUTE FUNCTION ledger_reject_mutation();

CREATE TRIGGER ledger_postings_append_only
  BEFORE UPDATE OR DELETE ON ledger_postings
  FOR EACH ROW EXECUTE FUNCTION ledger_reject_mutation();`;

/** One wallet: the customer's money can't go below zero; the other accounts have no floor. */
export const WALLET_SEED = `INSERT INTO ledger_accounts (code, normal_side, min_balance) VALUES
  ('customer_available', 'credit', 0),
  ('customer_reserved',  'credit', 0),
  ('revenue_usage',      'credit', NULL),
  ('grants',             'debit',  NULL);`;

export type AccountCode = "customer_available" | "customer_reserved" | "revenue_usage" | "grants";

/** A journal entry as the panel posts it: one INSERT per posting, signed (+ debit, − credit). */
export interface EntrySpec {
	kind: "grant" | "reserve";
	postings: readonly [AccountCode, number][];
}

export const GRANT_100: EntrySpec = {
	kind: "grant",
	postings: [
		["grants", 100],
		["customer_available", -100],
	],
};
export const RESERVE_1: EntrySpec = {
	kind: "reserve",
	postings: [
		["customer_available", 1],
		["customer_reserved", -1],
	],
};
/** Debits 1 and credits 2: the postings sum to −1. */
export const UNBALANCED: EntrySpec = {
	kind: "reserve",
	postings: [
		["customer_available", 1],
		["customer_reserved", -2],
	],
};

/** The SQL the panel runs for one entry, as it is shown on the tape (ids are bound parameters). */
export function entrySql(e: EntrySpec): string[] {
	return [
		"BEGIN;",
		`INSERT INTO journal_entries (kind) VALUES ('${e.kind}') RETURNING id;  -- :entry`,
		...e.postings.map(
			([code, amt]) =>
				`INSERT INTO ledger_postings (entry_id, account_id, amount)\n  VALUES (:entry, :${code}, ${amt});`,
		),
		"COMMIT;",
	];
}
