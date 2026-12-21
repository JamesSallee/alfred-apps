// Alfred's morning note, posted to the Study. The name is from when it was emailed; since 21 Dec 2026 it sends no
// email: James reads the note in the Study (index.html#morning) and on the Alfred page, and the phone's tap is the
// one alert.
//
// POST { action: "send", key: "outbox/<YYYY-MM-DD>" }  with x-cron-secret
//     Reads that row (app "alfred") and taps each device that asked for it (kind "morning" in study push/<device>)
//     with one quiet notification that opens the note in the Study (./tap.js, ../breather/push.ts).
//     Writes sentAt (posted) and pushedAt (when at least one tap went) back onto the row. Runs once per note.
// POST { action: "tap", f: <followup id>, a: "done"|"drop"|"later", s: <signature> }
//     From followup.html, which the old emails' buttons open, kept so those links still work. Each link is signed
//     with the cron secret, so only links Alfred wrote work. The page asks for a tap before posting.
//
// Who may call it: SQL with the shared secret (public.alfred_mail_send), or a signed tap.
// No secrets of its own (RESEND_API_KEY is no longer read and can be removed).
// The owner and the cron secret come from the vault's "alfred_notion_config" (see supabase/notion.sql).
// Deploy with verify_jwt off: supabase functions deploy alfred-mail --no-verify-jwt
// (the deploy bundles ../breather/push.ts and notice.js with it; the VAPID pair is the Breather's, in the vault).

import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { sendPush } from "../breather/push.ts";
import { morningTap } from "./tap.js";

const TZ = "America/New_York";

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const env = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new HttpError(500, `Add ${k} as a Supabase secret first.`);
  return v;
};
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const plusDays = (iso: string, n: number) => {
  const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
};

async function sign(secret: string, msg: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg)));
  return Array.from(mac.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  try {
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
    const { data: cfgText, error: cfgErr } = await db.rpc("alfred_notion_config");
    if (cfgErr || !cfgText) throw new HttpError(500, "The vault has no alfred_notion_config.");
    const cfg = JSON.parse(cfgText) as { owner: string; cron: string };

    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
    if (req.method !== "POST") return json({ error: "POST only" }, 405);
    const body = await req.json().catch(() => ({}));
    if (body.action === "tap") return json(await tap(db, cfg, body));
    if (req.headers.get("x-cron-secret") !== cfg.cron) throw new HttpError(401, "Wrong secret.");
    if (body.action === "send" && typeof body.key === "string" && body.key.startsWith("outbox/")) {
      return json(await send(db, cfg, body.key));
    }
    throw new HttpError(400, "Unknown action.");
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : String(e) }, e instanceof HttpError ? e.status : 500);
  }
});

// ---------- Posting ----------
// The note lives in the Study (index.html#morning) and on the Alfred page; the phone's tap is the only alert.
// There is no email any more (James, 21 Dec 2026): it arrived on top of the tap and the Study's copy.

type Note = { subject: string; preheader?: string; sentAt?: string; pushedAt?: string };

async function send(db: SupabaseClient, cfg: { owner: string; cron: string }, key: string) {
  const { data: row, error } = await db.from("app_data").select("value")
    .eq("user_id", cfg.owner).eq("app", "alfred").eq("key", key).eq("deleted", false).maybeSingle();
  if (error) throw error;
  if (!row?.value?.subject) throw new HttpError(404, `No note at ${key}.`);
  const note = row.value as Note;
  if (note.sentAt) return { already: note.sentAt };

  // sentAt now means "posted": the note is in the Study. A failed tap is logged but never stops that being written.
  const patch: Record<string, unknown> = { sentAt: new Date().toISOString(), error: null };
  if (!note.pushedAt) {
    try { if ((await sendPush(db, cfg.owner, "morning", morningTap(note, key))).sent) patch.pushedAt = new Date().toISOString(); }
    catch (e) { console.error("morning tap failed", String(e)); }
  }
  await db.from("app_data").update({ value: { ...note, ...patch } })
    .eq("user_id", cfg.owner).eq("app", "alfred").eq("key", key);
  return patch;
}

// ---------- The Done / Drop / In 3 days taps ----------

async function tap(db: SupabaseClient, cfg: { owner: string; cron: string }, b: { f?: string; a?: string; s?: string }) {
  const f = String(b.f || ""), a = String(b.a || ""), s = String(b.s || "");
  if (!/^[\w-]{1,60}$/.test(f) || !["done", "drop", "later"].includes(a) || s !== await sign(cfg.cron, `${f}:${a}`)) {
    throw new HttpError(400, "That link doesn't look like one of mine.");
  }
  const key = `followups/${f}`;
  const { data: row, error } = await db.from("app_data").select("value")
    .eq("user_id", cfg.owner).eq("app", "alfred").eq("key", key).eq("deleted", false).maybeSingle();
  if (error) throw error;
  if (!row?.value) throw new HttpError(404, "I can't find that follow-up any more.");
  const v = row.value;
  const later = plusDays(today(), 3);
  const patch = a === "done" ? { status: "done", settledAt: today(), settledBy: "link" }
    : a === "drop" ? { status: "dropped", settledAt: today(), settledBy: "link" }
    : { status: "open", checkOn: later };
  const { error: upErr } = await db.from("app_data").update({ value: { ...v, ...patch } })
    .eq("user_id", cfg.owner).eq("app", "alfred").eq("key", key);
  if (upErr) throw upErr;
  return { ok: true, what: String(v.what || ""), a, checkOn: a === "later" ? later : undefined };
}
