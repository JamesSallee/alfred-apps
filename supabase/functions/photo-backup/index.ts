// The Study's files, copied once a week to James's NAS (agreed 21 Dec 2026: the NAS, weekly). The weekly Notion backup
// holds every room's data but no files, so the photo buckets had no second copy. A small job on the NAS
// (nas/photo-backup.sh) asks this function what's there and fetches each new or changed file itself:
//
//   POST /photo-backup  Authorization: Bearer <NAS photo token>
//     { action: "list" }                         every file in the owner's folder of journal, wardrobe, booth and
//                                                garage: [{ bucket, path, size, md5, updated }] (path without the owner id)
//     { action: "urls", files: [{ bucket, path }] }  a two-minute signed download link for each (at most 100)
//     { action: "report", files, bytes, copied, kept, problems }  how the run went (numbers only)
//
// Checked against app "alfred", key "photos/token" { hash } (SHA-256 of the token; never the token itself).
// Reads Storage only, and only the owner's own folders (journal photos are ciphertext: they leave sealed).
// Writes only app "alfred", key "photos/backup" (the report), for the owner in the vault's alfred_notion_config.
// It never uploads, replaces or removes a file.
// Deploy with verify_jwt off (it checks the token itself): supabase functions deploy photo-backup --no-verify-jwt

import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { BUCKETS, cleanAsk, cleanReport, fileRow } from "./backup.js";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
async function sha256(s: string) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return Array.from(h, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Every file under <owner>/ in a bucket, folders opened as they come. */
async function listAll(db: SupabaseClient, bucket: string, owner: string) {
  const out: unknown[] = [];
  const dirs = [""];
  while (dirs.length) {
    const dir = dirs.shift()!;
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await db.storage.from(bucket).list(dir ? `${owner}/${dir}` : owner, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } });
      if (error) throw new Error(`${bucket}: ${error.message}`);
      for (const obj of data || []) {
        const row = fileRow(bucket, dir, obj);
        if (row) out.push(row);
        else if (obj && !obj.id && obj.name) dirs.push(dir ? `${dir}/${obj.name}` : obj.name);
      }
      if (!data || data.length < 1000) break;
    }
  }
  return out;
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return json({ error: "POST only." }, 405);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: cfgText, error: cfgErr } = await db.rpc("alfred_notion_config");
    if (cfgErr || !cfgText) return json({ error: "The vault has no alfred_notion_config." }, 500);
    const owner = JSON.parse(cfgText).owner;
    const { data: cfg } = await db.from("app_data").select("value")
      .eq("user_id", owner).eq("app", "alfred").eq("key", "photos/token").eq("deleted", false).maybeSingle();
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token || !cfg?.value?.hash || (await sha256(token)) !== cfg.value.hash) return json({ error: "Wrong token." }, 401);

    const text = await req.text();
    if (text.length > 100_000) return json({ error: "Too big." }, 413);
    const body = JSON.parse(text || "{}");

    if (body.action === "list") {
      const files = [];
      for (const b of BUCKETS) files.push(...await listAll(db, b, owner));
      return json({ files });
    }
    if (body.action === "urls") {
      const ask = cleanAsk(body.files);
      const files = [];
      for (const b of BUCKETS) {
        const mine = ask.filter((f) => f.bucket === b);
        if (!mine.length) continue;
        const { data, error } = await db.storage.from(b).createSignedUrls(mine.map((f) => `${owner}/${f.path}`), 120);
        if (error) throw new Error(`${b}: ${error.message}`);
        for (const d of data || []) {
          const path = String(d.path || "").slice(owner.length + 1);
          if (d.signedUrl && !d.error && mine.some((f) => f.path === path)) files.push({ bucket: b, path, url: d.signedUrl });
        }
      }
      return json({ files });
    }
    if (body.action === "report") {
      const value = cleanReport(body);
      const { error } = await db.from("app_data")
        .upsert({ user_id: owner, app: "alfred", key: "photos/backup", value, deleted: false }, { onConflict: "user_id,app,key" });
      if (error) throw error;
      return json({ ok: true });
    }
    return json({ error: "Unknown action." }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }
});
