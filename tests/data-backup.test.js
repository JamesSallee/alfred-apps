// The nightly data copy to the NAS: the function's checks (supabase/functions/data-backup/tables.js), the SQL that
// pages through the tables (supabase/data-backup.sql) and the NAS scripts' promises. Nothing here reaches a database.
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TABLES, fullName, tableOf, pageFrom, PAGE, cleanReport } from "../supabase/functions/data-backup/tables.js";

const sql = readFileSync(new URL("../supabase/data-backup.sql", import.meta.url), "utf8");
const backup = readFileSync(new URL("../nas/data-backup.sh", import.meta.url), "utf8");
const restore = readFileSync(new URL("../nas/data-restore.sh", import.meta.url), "utf8");

test("the SQL pages through exactly the tables the function names, in the same order", () => {
  const inSql = [...sql.matchAll(/when '([a-z_]+\.[a-z_]+)' then '([^']+)'/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(inSql, TABLES.map((t) => [fullName(t), t.order.join(", ")]));
  assert.match(sql, /revoke all on function public\.data_backup_page\(text, int, int\) from public, anon, authenticated/);
  assert.match(sql, /revoke all on function public\.data_backup_count\(text\) from public, anon, authenticated/);
});

test("every table has a key among its columns, and Pocket's is the only sealed one", () => {
  for (const t of TABLES) {
    const cols = t.columns.map(([c]) => c);
    for (const k of [...t.key, ...t.order]) assert.ok(cols.includes(k), `${fullName(t)} ${k}`);
  }
  assert.deepEqual(TABLES.filter((t) => t.sealed).map(fullName), ["public.here_items"]);
  assert.ok(tableOf("public.app_data"));
  assert.ok(tableOf("island.chronicle"));
});

test("the NAS may only ask for known tables and whole pages", () => {
  for (const bad of ["app_data", "auth.users", "vault.secrets", "public.app_data; drop table x", undefined]) assert.throws(() => tableOf(bad));
  assert.equal(pageFrom(undefined), 0);
  assert.equal(pageFrom(PAGE * 2), PAGE * 2);
  for (const bad of [-PAGE, 5, 1.5, "x"]) assert.throws(() => pageFrom(bad));
});

test("a night's report keeps numbers only", () => {
  const r = cleanReport({ tables: 11, rows: "2542", bytes: 46191.7, kept: 30, problems: -1, note: "a table's contents" }, "2027-01-02T07:30:00Z");
  assert.deepEqual(r, { at: "2027-01-02T07:30:00Z", tables: 11, rows: 2542, bytes: 46191, kept: 30, problems: 0 });
});

test("the NAS job only ever removes its own older nights, and only after a clean night", () => {
  const rms = backup.split("\n").filter((l) => /\brm\b/.test(l) && !l.trim().startsWith("#"));
  assert.deepEqual(rms.map((l) => l.trim()), ["trap 'rm -rf \"$WORK\"' EXIT", "rm -f \"$DEST/$old\""]);
  assert.match(backup, /\[ "\$problems" -eq 0 \] && ls "\$DEST" \| grep -E '\^study-data-\[0-9\]\{4\}/);
  assert.match(backup, /KEEP="\$\{KEEP:-30\}"/);
});

test("a restore refuses a database that already holds the Study, and only adds rows", () => {
  assert.match(restore, /app_data already has rows here/);
  assert.match(restore, /on conflict do nothing/);
  assert.doesNotMatch(restore, /\b(delete from|drop table|truncate public|update public)\b/i);
  assert.doesNotMatch(restore, /echo "\\\\/); // sh's echo eats backslashes: psql commands go through printf
});
