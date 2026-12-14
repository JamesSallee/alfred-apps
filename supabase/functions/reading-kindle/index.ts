// The Reading Room on the Kindle (agreed 14 Dec 2026). KOReader's built-in Wallabag sync talks to this function as
// if it were a Wallabag server, so nothing new runs on the Kindle and KOReader's own menus do the work:
//
//   POST /oauth/v2/token                  the password is the Kindle token; answers with it as the access token.
//   GET  /api/entries.json?archive=0      the unread shelf pieces (same rule as the room's shelf, see kindle.js).
//   GET  /api/entries/<id>/export.epub    a fresh copy of the piece as a small EPUB (text only, no pictures).
//   PATCH /api/entries/<id>.json archive=1   finished on the Kindle: writes readAt (and readVia "kindle") on the piece.
//   POST /api/entries.json {url}          a link added on the Kindle: a new shelf piece (source "kindle").
//   DELETE, tags                          answered politely and ignored: the Kindle never deletes from the room.
//
// Every call is checked against app "reading", key "kindle" { hash } (SHA-256 of the token; never the token itself).
// Reads and writes only app "reading", key "items/<id>", for the owner in the vault's alfred_notion_config.
// Deploy with verify_jwt off (it checks the token itself): supabase functions deploy reading-kindle --no-verify-jwt

import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { cleaned, copyOf, publicUrl } from "../reading-peek/page.js";
import { entriesPage, entryOf, epubFor, newId, shelfPieces, toXhtml } from "./kindle.js";

const MAX_BYTES = 2_000_000;
class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const env = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new HttpError(500, `Missing ${k}.`);
  return v;
};
async function sha256(s: string) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return Array.from(h, (b) => b.toString(16).padStart(2, "0")).join("");
}

type Ctx = { db: SupabaseClient; owner: string };
async function row(c: Ctx, key: string) {
  const { data, error } = await c.db.from("app_data").select("value")
    .eq("user_id", c.owner).eq("app", "reading").eq("key", key).eq("deleted", false).maybeSingle();
  if (error) throw error;
  return data?.value ?? null;
}
async function put(c: Ctx, key: string, value: unknown) {
  const { error } = await c.db.from("app_data")
    .upsert({ user_id: c.owner, app: "reading", key, value, deleted: false }, { onConflict: "user_id,app,key" });
  if (error) throw error;
}
async function items(c: Ctx) {
  const { data, error } = await c.db.from("app_data").select("key,value")
    .eq("user_id", c.owner).eq("app", "reading").like("key", "items/%").eq("deleted", false);
  if (error) throw error;
  return data || [];
}

// The page, following redirects (public addresses only) and stopping at MAX_BYTES.
async function fetchPage(raw: string): Promise<{ html: string; base: string }> {
  let at = publicUrl(raw);
  for (let hop = 0; at && hop < 5; hop++) {
    const res = await fetch(at, {
      redirect: "manual", signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; ReadingRoom/1.0)", "Accept": "text/html,application/xhtml+xml" },
    });
    const loc = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (loc) { await res.body?.cancel(); at = publicUrl(new URL(loc, at).href); continue; }
    if (!res.ok || !/html/i.test(res.headers.get("content-type") || "") || !res.body) { await res.body?.cancel(); break; }
    const reader = res.body.getReader(), dec = new TextDecoder();
    let html = "", got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      got += value.byteLength;
      html += dec.decode(value, { stream: true });
      if (got >= MAX_BYTES) { await reader.cancel().catch(() => {}); break; }
    }
    return { html: html + dec.decode(), base: at.href };
  }
  return { html: "", base: raw };
}

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url);
    const path = url.pathname.replace(/^.*?\/reading-kindle/, "") || "/";
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
    const { data: cfgText, error: cfgErr } = await db.rpc("alfred_notion_config");
    if (cfgErr || !cfgText) throw new HttpError(500, "The vault has no alfred_notion_config.");
    const c: Ctx = { db, owner: JSON.parse(cfgText).owner };
    const cfg = await row(c, "kindle");
    const ok = async (t: unknown) => !!t && !!cfg?.hash && (await sha256(String(t))) === cfg.hash;

    if (path === "/oauth/v2/token" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      if (!(await ok(body.password))) throw new HttpError(401, "Wrong token.");
      return json({ access_token: body.password, expires_in: 31_536_000, token_type: "bearer", scope: null, refresh_token: "" });
    }

    const bearer = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!(await ok(bearer))) throw new HttpError(401, "Wrong token.");

    if (path === "/api/entries.json" && req.method === "GET") {
      const archived = url.searchParams.get("archive") === "1";
      const pieces = archived ? [] : shelfPieces(await items(c));
      return json(entriesPage(pieces, Number(url.searchParams.get("page")) || 1, Number(url.searchParams.get("perPage")) || 30));
    }

    if (path === "/api/entries.json" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const link = publicUrl(String(body.url || ""));
      if (!link) throw new HttpError(400, "That isn't a public web address.");
      const id = newId();
      const site = link.hostname.replace(/^www\./, "");
      const value = { kind: "read", url: link.href, title: site, site, minutes: null, source: "kindle", tags: [], note: "",
        savedAt: new Date().toISOString() };
      await put(c, "items/" + id, value);
      return json(entryOf({ id, ...value }));
    }

    const m = /^\/api\/entries\/([A-Za-z0-9_-]+)(\/export\.epub|\.json|\/tags\.json)$/.exec(path);
    if (!m) throw new HttpError(404, "Not here.");
    const [, id, what] = m;
    const it = await row(c, "items/" + id);
    if (!it) throw new HttpError(404, "No such piece.");

    if (what === "/export.epub" && req.method === "GET") {
      let body = "";
      try {
        const page = await fetchPage(it.url);
        if (page.html) body = toXhtml(copyOf(cleaned(page.html)), page.base);
      } catch { body = ""; }
      const safe = String(it.title || id).replace(/[^\w .-]+/g, "").slice(0, 60) || id;
      return new Response(epubFor({ id, ...it }, body), {
        headers: { "Content-Type": "application/epub+zip", "Content-Disposition": `attachment; filename="${safe}.epub"` },
      });
    }

    if (what === ".json" && req.method === "PATCH") {
      const body = await req.json().catch(() => ({}));
      let value = it;
      if (Number(body.archive) === 1 && !it.readAt) {
        value = { ...it, readAt: new Date().toISOString(), readVia: "kindle" };
        await put(c, "items/" + id, value);
      }
      return json(entryOf({ id, ...value }));
    }

    // Deleting from the Kindle, or tagging, never touches the room.
    if ((what === ".json" && req.method === "DELETE") || what === "/tags.json") return json(entryOf({ id, ...it }));
    throw new HttpError(405, "Not that way.");
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return json({ error: e instanceof Error ? e.message : String(e) }, status);
  }
});
