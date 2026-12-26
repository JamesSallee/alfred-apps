// "Talk to Alfred" from James's watch (agreed 24 Dec 2026). The watch app (watch/) turns speech into words and posts
// them here; this function saves them FIRST, then wakes Alfred (a scheduled task in his Claude project), who files each
// part in the right room and writes back what he did. If Alfred can't be woken the words wait in the Study.
//
//   POST /alfred-heard  Authorization: Bearer <the watch's own token>
//     { action: "pair" }            while the Study has "Pair a watch" open: leaves the token's SHA-256 for James to confirm
//     { action: "say", id, text }   saves alfred heard/<id> and wakes Alfred: { ok, woke }. The same id twice is one sentence
//     { action: "status", id }      { status, reply, undo, ask? } for the watch's screen
//     { action: "undo", id }        takes back everything that sentence filed that can still be: { ok, said }
//     { action: "answer", id, yes } James's Yes or No to the change in `ask`. Yes wakes Alfred to make it: { ok, woke }
//   POST with James's own Study sign-in (index.html): { action: "answer", id, yes }, the same
//   POST with x-cron-secret (public.alfred_heard_tap and alfred_heard_undo, supabase/heard.sql)
//     { action: "tap", key }        once Alfred has filed heard/<id>: one push to each device that takes the kind "heard"
//     { action: "undo", key, items? }  when James says "undo that": all of it, or the items at those positions
//
// The token is made on the watch and never leaves it except to come here; only its hash is kept (alfred watch/app).
// Writes app "alfred": heard/<id>, watch/pairing. Filing in the rooms is Alfred's, under his own rules; this touches a
// room only to undo, by the steps Alfred wrote down (undo.js), and never the calendar.
// Rows older than 30 days are cleared, since they are James's own words.
// Secrets: HEARD_FIRE_URL and HEARD_FIRE_TOKEN (the scheduled task's address and token, made by James on claude.ai).
// Deploy with verify_jwt off (it checks the token itself): supabase functions deploy alfred-heard --no-verify-jwt

import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { sendPush } from "../breather/push.ts";
import { answered, askOpen, cleanSay, forWatch, goodFireUrl, heardTap, KEEP_DAYS, newRow, pairingOpen } from "./heard.js";
import { mayUndo, takeBack, undoable, undoSaid } from "./undo.js";

type Ctx = { db: SupabaseClient; owner: string };
class HttpError extends Error { constructor(public status: number, msg: string) { super(msg); } }
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const goodId = (id: unknown) => {
  if (!/^[a-z0-9-]{8,40}$/.test(String(id || ""))) throw new HttpError(400, "Which one?");
  return `heard/${id}`;
};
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

/**
 * Change one row by `work(value)`, only if nobody else has written it in between; otherwise look again. `work` returns
 * the new value, null to remove the row, or undefined to leave it.
 */
// deno-lint-ignore no-explicit-any
async function change(c: Ctx, app: string, key: string, work: (value: any) => any) {
  for (let i = 0; i < 4; i++) {
    const { data, error } = await c.db.from("app_data").select("value, updated_at")
      .eq("user_id", c.owner).eq("app", app).eq("key", key).eq("deleted", false).maybeSingle();
    if (error) throw error;
    const next = work(data?.value ?? null);
    if (next === undefined || !data) return;
    const { data: wrote, error: e } = await c.db.from("app_data").update({ value: next, deleted: next === null })
      .eq("user_id", c.owner).eq("app", app).eq("key", key).eq("updated_at", data.updated_at).select("key");
    if (e) throw e;
    if (wrote?.length) return;
  }
  throw new HttpError(503, "That's busy. Try again.");
}

/** Take back what a sentence filed. Trying it twice is safe: a step already taken back is "gone". */
async function undo(c: Ctx, key: string, only?: number[]) {
  const r = await row(c, key), todo = undoable(r, only);
  if (!todo.length) return { ok: true, said: "There's nothing to undo there." };
  const said = new Map<number, string>();
  for (const i of todo) {
    const dids: string[] = [];
    for (const s of r.items[i].undo.slice().reverse()) {
      let did = "changed";
      if (mayUndo(s)) {
        await change(c, s.app, s.key, (value) => {
          const t = takeBack(s, value);
          did = t.did;
          return t.remove ? null : t.next;
        });
      }
      dids.push(did);
    }
    said.set(i, undoSaid(dids));
  }
  const at = new Date().toISOString();
  await change(c, "alfred", key, (v) => v?.items ? { ...v, items: v.items.map((x: unknown, i: number) => said.has(i) ? { ...(x as object), undone: at, said: said.get(i) } : x) } : undefined);
  const all = [...new Set(said.values())];
  return { ok: true, said: all.length === 1 ? all[0] : "Undone, apart from what you've changed since." };
}

/** James's Yes or No. Only an open, unexpired change can be answered, and only once. */
async function answer(c: Ctx, key: string, yes: unknown) {
  if (typeof yes !== "boolean") throw new HttpError(400, "Yes or no?");
  const at = new Date().toISOString();
  // deno-lint-ignore no-explicit-any
  let before: any = null, open = false;
  await change(c, "alfred", key, (v) => {
    open = v?.status === "filed" && askOpen(v, Date.now());
    before = v;
    return open ? answered(v, yes, at) : undefined;
  });
  if (!open) throw new HttpError(409, "That's been answered, or it ran out. Say it again if you still want it.");
  if (!yes) return { ok: true, said: "Left as it was." };
  const trouble = await wake();
  if (!trouble) return { ok: true, woke: true };
  console.error("couldn't wake Alfred:", trouble);
  // Put the question back rather than leave a yes lying about to be acted on hours later.
  await change(c, "alfred", key, (v) => v?.status === "waiting" && v.ask?.answeredAt === at ? before : undefined);
  return { ok: true, woke: false };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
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

    if (body.action === "tap" || req.headers.has("x-cron-secret")) {
      if (!cfg.cron || req.headers.get("x-cron-secret") !== cfg.cron) throw new HttpError(401, "Wrong secret.");
      const key = goodId(String(body.key || "").replace(/^heard\//, ""));
      if (body.action === "undo") return json(await undo(c, key, Array.isArray(body.items) ? body.items.map(Number) : undefined));
      if (body.action !== "tap") throw new HttpError(400, "Unknown action.");
      const r = await row(c, key);
      if (r?.status !== "filed") throw new HttpError(409, "That isn't filed yet.");
      return json(await sendPush(db, cfg.owner, "heard", heardTap(r, key)));
    }

    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (token.length < 32) throw new HttpError(401, "Wrong token.");
    if (body.action === "answer" && token.split(".").length === 3) { // the Study's page, signed in as James
      const { data: { user } } = await db.auth.getUser(token);
      if (user?.id !== cfg.owner) throw new HttpError(401, "Sign in to the Study first.");
      return json(await answer(c, goodId(body.id), body.yes));
    }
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
    if (body.action === "status") return json(forWatch(await row(c, goodId(body.id)), Date.now()));
    if (body.action === "undo") return json(await undo(c, goodId(body.id)));
    if (body.action === "answer") return json(await answer(c, goodId(body.id), body.yes));
    throw new HttpError(400, "Unknown action.");
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    return json({ error: e instanceof HttpError ? e.message : "Something went wrong." }, e instanceof HttpError ? e.status : 500);
  }
});
