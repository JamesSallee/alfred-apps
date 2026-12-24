// "Talk to Alfred" from James's watch (agreed 24 Dec 2026). The watch app (watch/) turns speech into words and posts
// them here; this function saves them FIRST, then wakes Alfred (a scheduled task in his Claude project), who files each
// part in the right room and writes back what he did. If Alfred can't be woken the words wait in the Study.
//
//   POST /alfred-heard  Authorization: Bearer <the watch's own token>
//     { action: "pair" }            while the Study has "Pair a watch" open: leaves the token's SHA-256 for James to confirm
//     { action: "say", id, text }   saves alfred heard/<id> and wakes Alfred: { ok, woke }. The same id twice is one sentence
//     { action: "status", id }      { status, reply } for the watch's screen
//   POST with x-cron-secret (public.alfred_heard_tap, supabase/heard.sql)
//     { action: "tap", key }        once Alfred has filed heard/<id>: one push to each device that takes the kind "heard"
//
// The token is made on the watch and never leaves it except to come here; only its hash is kept (alfred watch/app).
// Writes only app "alfred": heard/<id>, watch/pairing. It never touches a room: Alfred does that, under his own rules.
// Rows older than 30 days are cleared, since they are James's own words.
// Secrets: HEARD_FIRE_URL and HEARD_FIRE_TOKEN (the scheduled task's address and token, made by James on claude.ai).
// Deploy with verify_jwt off (it checks the token itself): supabase functions deploy alfred-heard --no-verify-jwt

import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { sendPush } from "../breather/push.ts";
import { cleanSay, forWatch, goodFireUrl, heardTap, KEEP_DAYS, newRow, pairingOpen } from "./heard.js";

type Ctx = { db: SupabaseClient; owner: string };
class HttpError extends Error { constructor(public status: number, msg: string) { super(msg); } }
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
async function sha256(s: string) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return Array.from(h, (b) => b.toString(16).padStart(2, "0")).join("");
}
async function row(c: Ctx, key: string) {
  const { data, error } = await c.db.from("app_data").select("value")
    .eq("user_id", c.owner).eq("app", "alfred").eq("key", key).eq("deleted", false).maybeSingle();
  if (error) throw error;
  return data?.value ?? null;
}

/** Start Alfred's scheduled task. He reads the waiting rows himself, so nothing James said goes in the request. */
async function wake(): Promise<string | null> {
  const url = Deno.env.get("HEARD_FIRE_URL"), token = Deno.env.get("HEARD_FIRE_TOKEN");
  if (!goodFireUrl(url) || !token) return "not set up";
  try {
    const r = await fetch(url!, {
      method: "POST", signal: AbortSignal.timeout(20_000),
      headers: { Authorization: `Bearer ${token}`, "anthropic-version": "2026-10-21", "Content-Type": "application/json" },
      body: "{}",
    });
    await r.body?.cancel();
    return r.ok ? null : `answered ${r.status}`;
  } catch (e) { return e instanceof Error ? e.name : "no answer"; }
}

async function say(c: Ctx, body: unknown) {
  let s;
  try { s = cleanSay(body); } catch (e) { throw new HttpError(400, (e as Error).message); }
  const key = `heard/${s.id}`, value = newRow(s.text, new Date().toISOString());
  const { data, error } = await c.db.from("app_data")
    .upsert({ user_id: c.owner, app: "alfred", key, value, deleted: false }, { onConflict: "user_id,app,key", ignoreDuplicates: true }).select("key");
  if (error) throw error;
  if (!data?.length) return { ok: true, woke: true, again: true }; // a resend: it's already saved, and Alfred was called then

  const trouble = await wake();
  if (trouble) {
    console.error("couldn't wake Alfred:", trouble);
    // Only while it's still waiting, so this can never undo what Alfred has just written.
    await c.db.from("app_data").update({ value: { ...value, trouble } })
      .eq("user_id", c.owner).eq("app", "alfred").eq("key", key).eq("value->>status", "waiting");
  }
  const old = new Date(Date.now() - KEEP_DAYS * 864e5).toISOString();
  await c.db.from("app_data").update({ deleted: true, value: null })
    .eq("user_id", c.owner).eq("app", "alfred").like("key", "heard/%").eq("deleted", false).lt("value->>at", old);
  return { ok: true, woke: !trouble };
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") throw new HttpError(405, "POST only.");
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: cfgText, error: cfgErr } = await db.rpc("alfred_notion_config");
    if (cfgErr || !cfgText) throw new HttpError(500, "The vault has no alfred_notion_config.");
    const cfg = JSON.parse(cfgText) as { owner: string; cron: string };
    const c: Ctx = { db, owner: cfg.owner };

    const text = await req.text();
    if (text.length > 10_000) throw new HttpError(413, "Too big.");
    let body: Record<string, unknown>;
    try { body = JSON.parse(text || "{}") ?? {}; } catch { throw new HttpError(400, "That isn't JSON."); }

    if (body.action === "tap") {
      if (!cfg.cron || req.headers.get("x-cron-secret") !== cfg.cron) throw new HttpError(401, "Wrong secret.");
      const key = String(body.key || "");
      if (!/^heard\/[a-z0-9-]{8,40}$/.test(key)) throw new HttpError(400, "Which one?");
      const r = await row(c, key);
      if (r?.status !== "filed") throw new HttpError(409, "That isn't filed yet.");
      return json(await sendPush(db, cfg.owner, "heard", heardTap(r, key)));
    }

    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (token.length < 32) throw new HttpError(401, "Wrong token.");
    const hash = await sha256(token);

    if (body.action === "pair") {
      if ((await row(c, "watch/app"))?.hash === hash) return json({ paired: true });
      const p = await row(c, "watch/pairing");
      if (!pairingOpen(p, Date.now())) throw new HttpError(403, "Open \"Pair a watch\" in the Study first.");
      const { error } = await db.from("app_data").update({ value: { until: p.until, hash } })
        .eq("user_id", c.owner).eq("app", "alfred").eq("key", "watch/pairing").eq("deleted", false);
      if (error) throw error;
      return json({ paired: false });
    }

    if ((await row(c, "watch/app"))?.hash !== hash) throw new HttpError(401, "This watch isn't paired.");
    if (body.action === "say") return json(await say(c, body));
    if (body.action === "status") {
      const id = String(body.id || "");
      if (!/^[a-z0-9-]{8,40}$/.test(id)) throw new HttpError(400, "Which one?");
      return json(forWatch(await row(c, `heard/${id}`)));
    }
    throw new HttpError(400, "Unknown action.");
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    return json({ error: e instanceof HttpError ? e.message : "Something went wrong." }, e instanceof HttpError ? e.status : 500);
  }
});
