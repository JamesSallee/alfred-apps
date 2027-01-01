// The Study's data, copied every night to James's NAS (agreed 1 Jan 2027: nightly, the last 30 kept, the Sunday Notion
// copy carrying on beside it). Supabase's free plan keeps no backups we can restore from, and the Notion copy is weekly
// and holds only app_data. A small job on the NAS (nas/data-backup.sh) asks this function for every table, page by page:
//
//   POST /data-backup  Authorization: Bearer <NAS data token>
//     { action: "tables" }                  the tables it takes (TABLES in tables.js): row counts, keys and columns
//     { action: "rows", table, from }       up to 1000 rows of one table, whole and in a fixed order, from row `from`
//     { action: "users" }                   sign-in ids and addresses ({ id, email, created_at }), so a restore into a
//                                           new project can match old ids to new ones. Nothing else from auth.
//     { action: "report", tables, rows, bytes, kept, problems }   how the night went (numbers only)
//
// Checked against app "alfred", key "data/token" { hash } (SHA-256 of the token; never the token itself).
// Reads the tables in tables.js whole, through supabase/data-backup.sql's service-only functions, for everyone (the Study's tables, Pocket's here_items sealed, the Isle of Wend),
// never the vault, cron or Storage (photo-backup copies the files). Writes only app "alfred", key "data/backup"
// (the report), for the owner in the vault's alfred_notion_config. It never changes or removes a row.
// Deploy with verify_jwt off (it checks the token itself): supabase functions deploy data-backup --no-verify-jwt

import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { PAGE, TABLES, cleanReport, fullName, pageFrom, tableOf } from "./tables.js";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
async function sha256(s: string) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return Array.from(h, (b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return json({ error: "POST only." }, 405);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: cfgText, error: cfgErr } = await db.rpc("alfred_notion_config");
    if (cfgErr || !cfgText) return json({ error: "The vault has no alfred_notion_config." }, 500);
    const owner = JSON.parse(cfgText).owner;
    const { data: cfg } = await db.from("app_data").select("value")
      .eq("user_id", owner).eq("app", "alfred").eq("key", "data/token").eq("deleted", false).maybeSingle();
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token || !cfg?.value?.hash || (await sha256(token)) !== cfg.value.hash) return json({ error: "Wrong token." }, 401);

    const text = await req.text();
    if (text.length > 10_000) return json({ error: "Too big." }, 413);
    const body = JSON.parse(text || "{}");
    if (body.action === "tables") {
      const tables = [];
      for (const t of TABLES) {
        const { data, error } = await db.rpc("data_backup_count", { t: fullName(t) });
        if (error) throw new Error(`${fullName(t)}: ${error.message}`);
        tables.push({ table: fullName(t), rows: Number(data) || 0, key: t.key, columns: t.columns, sealed: !!t.sealed });
      }
      return json({ tables, page: PAGE });
    }
    if (body.action === "rows") {
      const t = tableOf(body.table);
      const start = pageFrom(body.from);
      const { data, error } = await db.rpc("data_backup_page", { t: fullName(t), start, size: PAGE });
      if (error) throw new Error(`${fullName(t)}: ${error.message}`);
      return json({ table: fullName(t), from: start, rows: data || [] });
    }
    if (body.action === "users") {
      const users = [];
      for (let page = 1; ; page++) {
        const { data, error } = await db.auth.admin.listUsers({ page, perPage: 100 });
        if (error) throw error;
        for (const u of data.users) users.push({ id: u.id, email: u.email ?? null, created_at: u.created_at });
        if (data.users.length < 100) break;
      }
      return json({ users });
    }
    if (body.action === "report") {
      const value = cleanReport(body);
      const { error } = await db.from("app_data")
        .upsert({ user_id: owner, app: "alfred", key: "data/backup", value, deleted: false }, { onConflict: "user_id,app,key" });
      if (error) throw error;
      return json({ ok: true });
    }
    return json({ error: "Unknown action." }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }
});
