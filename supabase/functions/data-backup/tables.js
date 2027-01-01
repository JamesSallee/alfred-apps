// The sums behind data-backup (index.ts), kept apart so node --test can check them. No Supabase calls here.

/** Every table the nightly copy takes, whole (deleted rows too, so a restore doesn't bring back what was taken out).
 *  `order` pages through it in a fixed order; `key` is its primary key; `columns` are name and Postgres type, in order.
 *  `sealed`: copied as it is and never opened by Alfred (Pocket's own table; James agreed to the copy on 1 Jan 2027). */
export const TABLES = [
  { schema: "public", name: "app_data", order: ["user_id", "app", "key"], key: ["user_id", "app", "key"],
    columns: [["user_id", "uuid"], ["app", "text"], ["key", "text"], ["value", "jsonb"], ["deleted", "boolean"], ["updated_at", "timestamptz"]] },
  { schema: "public", name: "here_items", order: ["user_id", "kind", "id"], key: ["user_id", "kind", "id"], sealed: true,
    columns: [["user_id", "uuid"], ["kind", "text"], ["id", "text"], ["value", "jsonb"], ["deleted", "boolean"], ["updated_at", "timestamptz"]] },
  { schema: "public", name: "household_members", order: ["owner_id", "member_id", "app"], key: ["owner_id", "member_id", "app"],
    columns: [["owner_id", "uuid"], ["member_id", "uuid"], ["app", "text"], ["added_at", "timestamptz"]] },
  { schema: "public", name: "allowed_users", order: ["user_id"], key: ["user_id"],
    columns: [["user_id", "uuid"], ["added_at", "timestamptz"]] },
  { schema: "public", name: "signup_passes", order: ["email"], key: ["email"],
    columns: [["email", "text"], ["added_at", "timestamptz"]] },
  { schema: "public", name: "chore_board_people", order: ["user_id"], key: ["user_id"],
    columns: [["user_id", "uuid"], ["who", "text"], ["is_owner", "boolean"]] },
  { schema: "public", name: "chore_board_keys", order: ["id"], key: ["id"],
    columns: [["id", "bigint"], ["label", "text"], ["key_hash", "text"], ["created_at", "timestamptz"]] },
  { schema: "public", name: "ai_usage", order: ["id"], key: ["id"],
    columns: [["id", "bigint"], ["owner_id", "uuid"], ["user_id", "uuid"], ["action", "text"], ["model", "text"],
      ["input_tokens", "integer"], ["output_tokens", "integer"], ["searches", "integer"], ["cost_usd", "numeric"], ["created_at", "timestamptz"]] },
  { schema: "island", name: "world", order: ["id"], key: ["id"],
    columns: [["id", "integer"], ["state", "jsonb"], ["updated_at", "timestamptz"]] },
  { schema: "island", name: "chronicle", order: ["id"], key: ["id"],
    columns: [["id", "bigint"], ["year", "integer"], ["era", "text"], ["real_date", "date"], ["real_weather", "text"], ["title", "text"],
      ["body", "text"], ["dispatch", "text"], ["historian", "text"], ["created_at", "timestamptz"], ["world_state", "jsonb"]] },
  { schema: "island", name: "omens", order: ["id"], key: ["id"],
    columns: [["id", "bigint"], ["kind", "text"], ["payload", "text"], ["created_at", "timestamptz"], ["consumed_year", "integer"]] },
];

/** A table's name as the NAS writes it: "public.app_data". */
export const fullName = (t) => `${t.schema}.${t.name}`;

/** The table the NAS asked for, or an error: only the ones above. */
export function tableOf(name) {
  const t = TABLES.find((x) => fullName(x) === name);
  if (!t) throw new Error(`Not a table this copy takes: ${String(name).slice(0, 60)}`);
  return t;
}

export const PAGE = 1000;
/** Where a page starts: a whole number from 0, in steps of PAGE. */
export function pageFrom(from) {
  const n = Number(from ?? 0);
  if (!Number.isInteger(n) || n < 0 || n % PAGE) throw new Error("from should be 0, 1000, 2000…");
  return n;
}

const count = (n) => (Number.isFinite(+n) && +n >= 0 ? Math.floor(+n) : 0);
/** The NAS's report of a night -> the row kept in alfred data/backup. Numbers only (never a table's contents). */
export function cleanReport(body, at = new Date().toISOString()) {
  return {
    at,
    tables: count(body?.tables), rows: count(body?.rows), bytes: count(body?.bytes),
    kept: count(body?.kept), problems: count(body?.problems),
  };
}
