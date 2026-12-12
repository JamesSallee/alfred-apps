// The Writing Desk's "Send to WUFR" (BACKLOG "WUFR", 12 Dec 2026): makes an episode starter Google Doc in the
// Newsroom's Inbox folder, and nothing else. Create-only: it never lists, reads, edits or deletes a Drive file.
// It writes nothing to app_data either; the Desk marks its own ideas "pitched" with the link this returns.
//
// It acts as a Google account James links for WUFR alone (James chose this on 12 Dec 2026: a service account can't
// create files in a normal shared folder, as it has no Drive storage of its own). It is a DIFFERENT account from the one
// alfred-gtasks and google-health use: its token has its own vault slot, Google always shows the account chooser when
// connecting, and the address it connected as is kept (vault, never app_data) so the Desk can say "Sending as …".
// The scope is full Drive because the Inbox is a folder this app didn't make; the code still only ever calls files.create.
//
// POST { a: "start" }   + the owner's sign-in -> { url }: Google's consent page (the Desk sends him there)
// POST { a: "status" }  + the owner's sign-in -> { connected, account, inbox }
// POST { a: "pitch", ideas: [{ id, title, notes, kind }], songs?: [{ title, artist, licence, source }],
//        ep?: { id, number, title } }        + the owner's sign-in -> { doc, id, title }
// GET  ?code=&state=    Google's return trip: keeps the refresh token (alfred_wufr_drive_refresh) and the account's
//                       address (alfred_wufr_drive_account) in the vault
//
// Secrets: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET (the Google Cloud project alfred-gtasks uses, with the Drive API
// enabled, the drive scope added, this function's address as a redirect URI, and, while the project is in Testing, the
// WUFR account added as a test user) and WUFR_INBOX_FOLDER (the Inbox
// folder's id, from its Drive address). Owner and the signing secret come from the vault's alfred_notion_config.
// Deploy with verify_jwt off (Google's return trip has no sign-in; it checks the owner itself).

import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { cleanPitch, starterHtml, starterTitle } from "./starter.js";

const SELF = "https://llirhlpsfylhbvogjutj.supabase.co/functions/v1/wufr-pitch";
const ROOM = "https://jamessallee.github.io/alfred-apps/desk.html";
// openid + email only to name the account it connected as; drive for the one create call.
const SCOPE = "openid email https://www.googleapis.com/auth/drive";
const VAULT = "alfred_wufr_drive_refresh";
const VAULT_ACCOUNT = "alfred_wufr_drive_account";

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
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const page = (msg: string, status = 200) => new Response(
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WUFR</title>
<body style="font:16px system-ui;max-width:32em;margin:3em auto;padding:0 1em;line-height:1.5"><p>${msg}</p>
<p><a href="${ROOM}">Back to the Writing Desk</a></p></body>`, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });

async function hmac(secret: string, msg: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg)));
  return Array.from(mac.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}
type Ctx = { db: SupabaseClient; owner: string; cron: string };

async function isOwner(c: Ctx, req: Request) {
  const auth = req.headers.get("Authorization") || "";
  if (!auth) return false;
  const u = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await u.auth.getUser();
  return !!user && user.id === c.owner;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
    const { data: cfgText, error: cfgErr } = await db.rpc("alfred_notion_config");
    if (cfgErr || !cfgText) throw new HttpError(500, "The vault has no alfred_notion_config.");
    const cfg = JSON.parse(cfgText);
    const c: Ctx = { db, owner: cfg.owner, cron: cfg.cron };
    const q = Object.fromEntries(new URL(req.url).searchParams);

    if (req.method === "GET") {
      if (q.code && q.state) return page(await callback(c, q.code, q.state));
      if (q.error) return page(`Google said: ${q.error}. Nothing was connected.`, 400);
      return new Response("ok");
    }
    if (req.method !== "POST") throw new HttpError(405, "GET or POST only.");
    if (!(await isOwner(c, req))) throw new HttpError(401, "Only the owner can do that.");
    const body = await req.json().catch(() => ({}));
    if (body.a === "start") return json({ url: await startUrl(c) });
    if (body.a === "status") {
      const { data } = await c.db.rpc("alfred_secret_get", { secret_name: VAULT });
      const { data: account } = await c.db.rpc("alfred_secret_get", { secret_name: VAULT_ACCOUNT });
      return json({ connected: !!data, account: data ? account || null : null, inbox: !!Deno.env.get("WUFR_INBOX_FOLDER") });
    }
    if (body.a === "pitch") {
      let p;
      try { p = cleanPitch(body); } catch (e) { throw new HttpError(400, (e as Error).message); }
      return json(await create(c, p));
    }
    throw new HttpError(400, "Unknown action.");
  } catch (e) {
    console.error("[wufr-pitch]", e);
    const status = e instanceof HttpError ? e.status : 500;
    return json({ error: e instanceof Error ? e.message : String(e) }, status);
  }
});

// ---------- connecting ----------
async function startUrl(c: Ctx) {
  const ts = String(Date.now());
  const state = `${ts}.${await hmac(c.cron, "wufr:" + ts)}`;
  const p = new URLSearchParams({ client_id: env("GOOGLE_CLIENT_ID"), redirect_uri: SELF, response_type: "code",
    // select_account: always ask which Google account, so the usual one is never picked by itself.
    scope: SCOPE, access_type: "offline", prompt: "select_account consent", state });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}
async function token(params: Record<string, string>) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), ...params }),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok || !out.access_token) {
    if (out.error === "invalid_grant") throw new HttpError(409, "The WUFR Google account needs connecting again. Use \"Connect the WUFR Google account\" in the send sheet.");
    throw new HttpError(502, `Google refused the sign-in (${out.error || res.status}).`);
  }
  return out as { access_token: string; refresh_token?: string; refresh_token_expires_in?: number; id_token?: string };
}
async function callback(c: Ctx, code: string, state: string) {
  const [ts, sig] = state.split(".");
  if (!ts || sig !== await hmac(c.cron, "wufr:" + ts) || Date.now() - Number(ts) > 15 * 60_000) {
    throw new HttpError(400, "That sign-in link has expired. Start again from the Writing Desk.");
  }
  const t = await token({ code, redirect_uri: SELF, grant_type: "authorization_code" });
  if (!t.refresh_token) throw new HttpError(502, "Google didn't hand over a lasting token. Try Connect again.");
  const { error } = await c.db.rpc("alfred_secret_set", { secret_name: VAULT, secret_value: t.refresh_token });
  if (error) throw error;
  // The id_token came straight from Google's token endpoint over TLS, so its payload can be read without re-checking.
  const account = emailOf(t.id_token);
  await c.db.rpc("alfred_secret_set", { secret_name: VAULT_ACCOUNT, secret_value: account || "" });
  const weekly = t.refresh_token_expires_in && t.refresh_token_expires_in < 8 * 86400;
  return `Connected${account ? ` as ${escHtml(account)}` : ""}. The Writing Desk sends WUFR starters from this account only; Tasks and the watch keep their own.`
    + (weekly ? " Google will ask you to reconnect in a week, because the Cloud project is still in Testing." : "");
}
function emailOf(idToken?: string) {
  try {
    const part = (idToken || "").split(".")[1] || "";
    const payload = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=")));
    return typeof payload.email === "string" ? payload.email : "";
  } catch { return ""; }
}
const escHtml = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
async function accessToken(c: Ctx) {
  const { data: refresh, error } = await c.db.rpc("alfred_secret_get", { secret_name: VAULT });
  if (error) throw error;
  if (!refresh) throw new HttpError(409, "No WUFR Google account is linked yet. Use \"Connect the WUFR Google account\" in the send sheet.");
  return (await token({ refresh_token: refresh, grant_type: "refresh_token" })).access_token;
}

// ---------- the one Drive call ----------
async function create(c: Ctx, p: ReturnType<typeof cleanPitch>) {
  const at = await accessToken(c);
  const title = starterTitle(p);
  const meta = { name: title, mimeType: "application/vnd.google-apps.document", parents: [env("WUFR_INBOX_FOLDER")] };
  const boundary = "wufr" + crypto.randomUUID();
  const bodyText = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n`
    + `--${boundary}\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n${starterHtml(p)}\r\n--${boundary}--`;
  const res = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink", {
    method: "POST", headers: { Authorization: `Bearer ${at}`, "Content-Type": `multipart/related; boundary=${boundary}` }, body: bodyText,
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) {
    const why = out?.error?.message || res.status;
    if (res.status === 404) throw new HttpError(502, "Drive can't find the Inbox folder. Check WUFR_INBOX_FOLDER, and that this account can add to it.");
    throw new HttpError(502, `Drive didn't take it (${why}).`);
  }
  return { id: out.id, doc: out.webViewLink || `https://docs.google.com/document/d/${out.id}/edit`, title };
}
