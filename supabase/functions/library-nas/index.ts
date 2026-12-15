// The Library's NAS bookcase (agreed 15 Dec 2026). Each night a small job on James's NAS (nas/library-sync.sh) reads
// the Calibre-Web library's metadata.db and posts the ebook list here:
//
//   POST /library-nas   Authorization: Bearer <NAS token>   { base?: "https://…", books: [{ cid, title, authors, isbn, year }] }
//
// Checked against app "reading", key "nas" { hash } (SHA-256 of the token; never the token itself).
// Writes only app "reading", key "nas-books" { syncedAt, base, books }, for the owner in the vault's
// alfred_notion_config. Titles and authors only: the files never leave the NAS.
// Deploy with verify_jwt off (it checks the token itself): supabase functions deploy library-nas --no-verify-jwt

import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { cleanBase, cleanNasBooks } from "./nas.js";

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
      .eq("user_id", owner).eq("app", "reading").eq("key", "nas").eq("deleted", false).maybeSingle();
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token || !cfg?.value?.hash || (await sha256(token)) !== cfg.value.hash) return json({ error: "Wrong token." }, 401);

    const text = await req.text();
    if (text.length > 3_000_000) return json({ error: "Too big." }, 413);
    const body = JSON.parse(text || "{}");
    const books = cleanNasBooks(body.books);
    const value = { syncedAt: new Date().toISOString(), base: cleanBase(body.base), books };
    const { error } = await db.from("app_data")
      .upsert({ user_id: owner, app: "reading", key: "nas-books", value, deleted: false }, { onConflict: "user_id,app,key" });
    if (error) throw error;
    return json({ ok: true, books: books.length });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }
});
