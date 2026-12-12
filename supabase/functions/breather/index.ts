// The Breather's taps (docs/superpowers/specs/2026-12-11-breather-design.md). Every 5 minutes on weekday
// afternoons UTC (pg_cron, supabase/breather.sql) it asks the gap rule (./gap.js) whether a meeting has just ended
// with ten free minutes ahead inside a window, and if so taps James's phone and watch once for that window.
//
// Reads:  shutdown plans/<Monday> (meeting times only), alfred calendar/<date> (his own events), focus running,
//         study breather/settings, breather/day/<date> (notToday), breather/taps/<date>, push/<device>.
// Writes: study breather/taps/<date> (and clears ones older than 30 days); removes push/<device> rows that have gone.
//
// GET  ?a=key                         The VAPID public key for pushManager.subscribe (public by design).
// POST { a: "tick" } + x-cron-secret  The 5-minute check.
// POST { a: "test" } + x-cron-secret  Sends one tap now, to check a device (no rule, nothing recorded).
// Secrets: none of its own; the cron secret and owner come from the vault (alfred_notion_config), the VAPID pair
// is made on first use and kept in the vault (./push.ts).
// Deploy with verify_jwt off: supabase functions deploy breather --no-verify-jwt

import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { nyClock, shouldTap } from "./gap.js";
import { publicKey, sendPush } from "./push.ts";
import { tapBody } from "./notice.js";

type Ctx = { db: SupabaseClient; owner: string; cron: string };
class HttpError extends Error { constructor(public status: number, msg: string) { super(msg); } }
const env = (k: string) => { const v = Deno.env.get(k); if (!v) throw new HttpError(500, `Missing ${k}.`); return v; };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } });
const KEEP_DAYS = 30;

async function row(c: Ctx, app: string, key: string) {
  const { data, error } = await c.db.from("app_data").select("value")
    .eq("user_id", c.owner).eq("app", app).eq("key", key).eq("deleted", false).maybeSingle();
  if (error) throw error;
  return data?.value ?? null;
}
async function put(c: Ctx, app: string, key: string, value: unknown) {
  const { error } = await c.db.from("app_data")
    .upsert({ user_id: c.owner, app, key, value, deleted: false }, { onConflict: "user_id,app,key" });
  if (error) throw error;
}
const mondayOf = (day: string) => { const d = new Date(day + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const daysAgo = (day: string, n: number) => { const d = new Date(day + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };

async function tick(c: Ctx, now = new Date()) {
  const { day, weekday, nowMin } = nyClock(now);
  // All-day events are filed under their first day, so a week away is found in the last fortnight's rows.
  const { data: recent } = await c.db.from("app_data").select("value").eq("user_id", c.owner).eq("app", "alfred")
    .like("key", "calendar/%").gte("key", "calendar/" + daysAgo(day, 14)).lte("key", "calendar/" + day).eq("deleted", false);
  const allDay = (recent || []).flatMap((r) => (r.value?.events || []).filter((e: { allDay?: boolean }) => e.allDay));
  const [plan, cal, running, settings, page, taps] = await Promise.all([
    row(c, "shutdown", "plans/" + mondayOf(day)), row(c, "alfred", "calendar/" + day), row(c, "focus", "running"),
    row(c, "study", "breather/settings"), row(c, "study", "breather/day/" + day), row(c, "study", "breather/taps/" + day),
  ]);
  const tap = shouldTap({ nowMin, weekday, day, nowMs: now.getTime(), planBlocks: plan?.blocks || [], events: cal?.events || [],
    allDay, running, settings: settings || {}, taps: taps?.taps || [], notToday: !!page?.notToday });
  if (!tap) return { tapped: false };
  // Record first: if sending fails, the window still won't tap twice.
  await put(c, "study", "breather/taps/" + day, { taps: [...(taps?.taps || []), { window: tap.window, at: now.toISOString(), minutes: tap.minutes }] });
  const out = await sendPush(c.db, c.owner, "breather", { title: "Ten minutes", body: tapBody(tap.minutes), minutes: tap.minutes });
  // Old tap records go after 30 days.
  const { data: old } = await c.db.from("app_data").select("key").eq("user_id", c.owner).eq("app", "study")
    .like("key", "breather/taps/%").lt("key", "breather/taps/" + daysAgo(day, KEEP_DAYS)).eq("deleted", false);
  for (const o of old || []) await c.db.from("app_data").update({ deleted: true, value: null }).eq("user_id", c.owner).eq("app", "study").eq("key", o.key);
  return { tapped: true, ...tap, ...out };
}

Deno.serve(async (req) => {
  try {
    if (req.method === "OPTIONS") return new Response(null, { headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type" } });
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
    const { data: cfgText, error: cfgErr } = await db.rpc("alfred_notion_config");
    if (cfgErr || !cfgText) throw new HttpError(500, "The vault has no alfred_notion_config.");
    const cfg = JSON.parse(cfgText);
    const c: Ctx = { db, owner: cfg.owner, cron: cfg.cron };
    const q = Object.fromEntries(new URL(req.url).searchParams);
    if (req.method === "GET") {
      if (q.a === "key") return json({ key: await publicKey(db) });
      throw new HttpError(400, "Unknown request.");
    }
    if (req.method !== "POST") throw new HttpError(405, "GET or POST only.");
    if (req.headers.get("x-cron-secret") !== c.cron) throw new HttpError(401, "Wrong secret.");
    const body = await req.json().catch(() => ({}));
    if (body.a === "tick") return json(await tick(c));
    if (body.a === "test") return json(await sendPush(db, c.owner, "breather", { title: "Ten minutes", body: "A test tap. Nothing to do.", minutes: 10 }));
    throw new HttpError(400, "Unknown action.");
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : String(e) }, e instanceof HttpError ? e.status : 500);
  }
});
