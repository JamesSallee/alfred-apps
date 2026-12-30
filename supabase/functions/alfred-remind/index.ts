// Daily reminders (James, 29 Dec 2026): a quiet tap to meditate (6:30 am) and to journal (10 pm), New York time.
// Every 5 minutes (pg_cron, supabase/remind.sql) it asks ./remind.js which reminder is due and taps each device that
// switched "reminders" on (study push/<device>, the switch is in the morning note sheet). One tap per reminder a day;
// none if the Ledger already shows the habit ticked. Nothing is kept about skips.
//
// Reads:  study reminders/settings (optional times / off), reminders/taps/<date>, push/<device>;
//         ledger days/<date> (done ticks only).
// Writes: study reminders/taps/<date> (and clears ones older than 30 days); removes push/<device> rows that have gone.
//
// POST { a: "tick" } + x-cron-secret            The 5-minute check.
// POST { a: "test", id: "meditate" } + secret    Sends that reminder's tap now (no rule, nothing recorded).
// Secrets: none of its own; the cron secret and owner come from the vault (alfred_notion_config), the VAPID pair
// is the Breather's (../breather/push.ts).
// Deploy with verify_jwt off: supabase functions deploy alfred-remind --no-verify-jwt

import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { nyClock } from "../breather/gap.js";
import { sendPush } from "../breather/push.ts";
import { dueReminders, reminderTap, withSettings } from "./remind.js";

type Ctx = { db: SupabaseClient; owner: string };
class HttpError extends Error { constructor(public status: number, msg: string) { super(msg); } }
const env = (k: string) => { const v = Deno.env.get(k); if (!v) throw new HttpError(500, `Missing ${k}.`); return v; };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
const KEEP_DAYS = 30;
const daysAgo = (day: string, n: number) => { const d = new Date(day + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };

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

async function tick(c: Ctx, now = new Date()) {
  const { day, nowMin } = nyClock(now);
  const [settings, taps, ledger] = await Promise.all([
    row(c, "study", "reminders/settings"), row(c, "study", "reminders/taps/" + day), row(c, "ledger", "days/" + day),
  ]);
  const due = dueReminders({ nowMin, settings: settings || {}, taps: taps?.taps || [], done: ledger?.done || {} });
  if (!due.length) return { tapped: [] };
  // Record first: if sending fails, the reminder still won't tap twice.
  await put(c, "study", "reminders/taps/" + day, { taps: [...(taps?.taps || []), ...due.map((r) => ({ id: r.id, at: now.toISOString() }))] });
  const out = [];
  for (const r of due) out.push({ id: r.id, ...(await sendPush(c.db, c.owner, "reminders", reminderTap(r))) });
  const { data: old } = await c.db.from("app_data").select("key").eq("user_id", c.owner).eq("app", "study")
    .like("key", "reminders/taps/%").lt("key", "reminders/taps/" + daysAgo(day, KEEP_DAYS)).eq("deleted", false);
  for (const o of old || []) await c.db.from("app_data").update({ deleted: true, value: null }).eq("user_id", c.owner).eq("app", "study").eq("key", o.key);
  return { tapped: out };
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") throw new HttpError(405, "POST only.");
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
    const { data: cfgText, error: cfgErr } = await db.rpc("alfred_notion_config");
    if (cfgErr || !cfgText) throw new HttpError(500, "The vault has no alfred_notion_config.");
    const cfg = JSON.parse(cfgText);
    if (req.headers.get("x-cron-secret") !== cfg.cron) throw new HttpError(401, "Wrong secret.");
    const c: Ctx = { db, owner: cfg.owner };
    const body = await req.json().catch(() => ({}));
    if (body.a === "tick") return json(await tick(c));
    if (body.a === "test") {
      const r = withSettings().find((x) => x.id === body.id) || withSettings()[0];
      return json(await sendPush(db, c.owner, "reminders", reminderTap(r)));
    }
    throw new HttpError(400, "Unknown action.");
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : String(e) }, e instanceof HttpError ? e.status : 500);
  }
});
