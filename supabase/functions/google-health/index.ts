// The watch (Pixel Watch / Fitbit) for the Training Room, through the Google Health API. Read-only scopes only.
//
// Writes, to the owner's app "training":
//   body/<YYYY-MM-DD>   { kcalOut, activeKcal, steps, restingHr, hrv, sleep, workouts, at }: one row per New York day.
//                       `sleep` is the night that ENDED that morning: { start, end, asleepMin, awakeMin, inBedMin,
//                       stages: { awake, light, deep, rem } } (minutes). `workouts`: [{ id, kind, name, start, end,
//                       minutes, kcal, peloton?, hrAvg?, hrMax?, hrHist?, distanceM?, paceSPerKm?, fp? }]; `peloton` is
//                       the Peloton workout id when the watch recorded the same class (start within 15 minutes), so
//                       the room never shows it twice. `hrHist` is seconds per 5-bpm band (the room turns it into a
//                       load); `fp` a route fingerprint from the GPS track (shape.js), never the coordinates, or
//                       false when the session had no track. Both are fetched once per session and carried forward.
//                       A field the watch didn't give is left out: unknown, not zero.
//   health-sync/last    { ..., google: { ran_at, days, connectedAt, error, parts, shapes } }: the page's status line.
//                       `parts` says which data types failed; `shapes` keeps the field NAMES (no values) of one
//                       sample per type, so a renamed field is easy to spot.
// The refresh token lives in the vault (alfred_ghealth_refresh), never in app_data.
//
// POST { a: "start" }          + the owner's sign-in -> { url }: Google's consent page (the page sends him there)
// POST { a: "pull", days?, end? } + the owner's sign-in -> pulls the last `days` (default 3, at most 30) now; with
//                              `end` (YYYY-MM-DD, exclusive) the days before it instead: the room's 90-day backfill.
// GET  ?code=&state=                                  Google's return trip: stores the token, pulls 30 days, links back
// POST { a: "pull" }           + x-cron-secret        the scheduled pull (supabase/google-health.sql)
//
// Secrets: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET (the same Google Cloud project as alfred-gtasks, with the Google
// Health API enabled, its four read-only scopes added (location is only for route fingerprints), and this function's address as a redirect URI). Owner and
// cron secret come from the vault's alfred_notion_config.
// Deploy with verify_jwt off (Google's return trip has no sign-in; it checks the owner itself).

import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { addDay, dayOf, hrHistogram, mainSleeps, matchPeloton, numberIn, routeFingerprint, shapeOf, tcxPoints, toWorkout } from "./shape.js";

const TZ = "America/New_York";
const SELF = "https://llirhlpsfylhbvogjutj.supabase.co/functions/v1/google-health";
const ROOM = "https://jamessallee.github.io/alfred-apps/training.html#sleep";
const API = "https://health.googleapis.com/v4/users/me/dataTypes";
const SCOPE = ["sleep", "activity_and_fitness", "health_metrics_and_measurements", "location"]
  .map((s) => `https://www.googleapis.com/auth/googlehealth.${s}.readonly`).join(" ");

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
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Watch</title>
<body style="font:16px system-ui;max-width:32em;margin:3em auto;padding:0 1em;line-height:1.5"><p>${msg}</p>
<p><a href="${ROOM}">Back to the Training Room</a></p></body>`, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
const todayNY = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());

async function hmac(secret: string, msg: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg)));
  return Array.from(mac.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

type Ctx = { db: SupabaseClient; owner: string; cron: string };

async function row(c: Ctx, key: string) {
  const { data, error } = await c.db.from("app_data").select("value")
    .eq("user_id", c.owner).eq("app", "training").eq("key", key).eq("deleted", false).maybeSingle();
  if (error) throw error;
  return data?.value ?? null;
}
async function put(c: Ctx, key: string, value: unknown) {
  const { error } = await c.db.from("app_data")
    .upsert({ user_id: c.owner, app: "training", key, value, deleted: false }, { onConflict: "user_id,app,key" });
  if (error) throw error;
}
async function setState(c: Ctx, patch: Record<string, unknown>) {
  const last = (await row(c, "health-sync/last")) || {};
  await put(c, "health-sync/last", { ...last, google: { ...(last.google || {}), ...patch } });
}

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
    const body = await req.json().catch(() => ({}));
    const cron = req.headers.get("x-cron-secret") === c.cron;
    if (!cron && !(await isOwner(c, req))) throw new HttpError(401, "Only the owner can do that.");
    if (body.a === "start" && !cron) return json({ url: await startUrl(c) });
    if (body.a === "pull") {
      const end = /^\d{4}-\d{2}-\d{2}$/.test(String(body.end || "")) ? String(body.end) : undefined;
      return json(await pull(c, Math.min(30, Math.max(1, Number(body.days) || 3)), undefined, end));
    }
    throw new HttpError(400, "Unknown action.");
  } catch (e) {
    console.error(e);
    const status = e instanceof HttpError ? e.status : 500;
    return json({ error: e instanceof Error ? e.message : String(e) }, status);
  }
});

// ---------- connecting ----------

async function startUrl(c: Ctx) {
  const ts = String(Date.now());
  const state = `${ts}.${await hmac(c.cron, "ghealth:" + ts)}`;
  // No include_granted_scopes: Google warns that mixing in older fitness scopes can break the token.
  const p = new URLSearchParams({ client_id: env("GOOGLE_CLIENT_ID"), redirect_uri: SELF, response_type: "code",
    scope: SCOPE, access_type: "offline", prompt: "consent", state });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

async function token(params: Record<string, string>) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), ...params }),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok || !out.access_token) {
    const reconnect = out.error === "invalid_grant" ? " Reconnect the watch from the Training Room." : "";
    throw new HttpError(502, `Google refused the sign-in (${out.error || res.status}).${reconnect}`);
  }
  return out as { access_token: string; refresh_token?: string; refresh_token_expires_in?: number };
}

async function callback(c: Ctx, code: string, state: string) {
  const [ts, sig] = state.split(".");
  if (!ts || sig !== await hmac(c.cron, "ghealth:" + ts) || Date.now() - Number(ts) > 15 * 60_000) {
    throw new HttpError(400, "That sign-in link has expired. Start again from the Training Room.");
  }
  const t = await token({ code, redirect_uri: SELF, grant_type: "authorization_code" });
  if (!t.refresh_token) throw new HttpError(502, "Google didn't hand over a lasting token. Try Connect again.");
  const { error } = await c.db.rpc("alfred_secret_set", { secret_name: "alfred_ghealth_refresh", secret_value: t.refresh_token });
  if (error) throw error;
  // A Cloud project still in "Testing" gets tokens that die after 7 days; say so once, plainly.
  const weekly = t.refresh_token_expires_in && t.refresh_token_expires_in < 8 * 86400;
  await setState(c, { connectedAt: new Date().toISOString(), error: null, weekly: !!weekly });
  const first = await pull(c, 30, t.access_token).catch((e) => ({ error: String(e?.message || e) }));
  const n = (first as { days?: number }).days ?? 0;
  return `Connected. ${n ? `Brought in ${n} ${n === 1 ? "day" : "days"} from the watch.` : "Nothing came back yet; last night will arrive with the next pull."}`
    + (weekly ? " Google will ask you to reconnect in a week, because the Cloud project is still in Testing. Publishing it stops that." : "");
}

async function accessToken(c: Ctx) {
  const { data: refresh, error } = await c.db.rpc("alfred_secret_get", { secret_name: "alfred_ghealth_refresh" });
  if (error) throw error;
  if (!refresh) throw new HttpError(409, "The watch isn't connected yet.");
  return (await token({ refresh_token: refresh, grant_type: "refresh_token" })).access_token;
}

// ---------- reading ----------

async function get(access: string, path: string, params: Record<string, string> = {}) {
  const res = await fetch(`${API}/${path}?${new URLSearchParams(params)}`, { headers: { Authorization: `Bearer ${access}` } });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(502, `${path.split("/")[0]}: ${out.error?.message || res.status}`);
  return out;
}
async function post(access: string, path: string, body: unknown) {
  const res = await fetch(`${API}/${path}`, {
    method: "POST", headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(502, `${path.split("/")[0]}: ${out.error?.message || res.status}`);
  return out;
}

/** Every data point of a type whose filter matches, following page tokens (at most 20 pages). */
async function list(access: string, type: string, filter: string) {
  const points: Record<string, unknown>[] = [];
  let pageToken = "";
  for (let i = 0; i < 20; i++) {
    const out = await get(access, `${type}/dataPoints`, { filter, ...(pageToken ? { pageToken } : {}) });
    points.push(...(out.dataPoints || []));
    pageToken = out.nextPageToken || "";
    if (!pageToken) break;
  }
  return points;
}

const civil = (d: string) => { const [year, month, day] = d.split("-").map(Number); return { date: { year, month, day } }; };
const dateOf = (x: { year?: number; month?: number; day?: number } | undefined) =>
  x?.year ? `${x.year}-${String(x.month).padStart(2, "0")}-${String(x.day).padStart(2, "0")}` : null;

/** Daily totals (calories, steps): one number per day. At most 14 days a call for total calories. */
async function daily(access: string, type: string, from: string, to: string) {
  const out: Record<string, number> = {};
  for (let start = from; start < to; start = addDay(start, 14)) {
    const end = addDay(start, 14) < to ? addDay(start, 14) : to;
    const r = await post(access, `${type}/dataPoints:dailyRollUp`, { range: { start: civil(start), end: civil(end) }, windowSizeDays: 1 });
    for (const p of r.rollupDataPoints || []) {
      const day = dateOf(p.civilStartTime?.date);
      const v = numberIn(p, ["civilStartTime", "civilEndTime"]);
      if (day && v != null) out[day] = v;
    }
  }
  return out;
}

async function pull(c: Ctx, days: number, access?: string, end?: string) {
  const ranAt = new Date().toISOString();
  try {
    access = access || await accessToken(c);
    const tomorrow = addDay(todayNY(), 1);
    const to = end && end < tomorrow ? end : tomorrow; // exclusive
    const from = addDay(to, -days);
    // What's already stored, so heart rate and routes are fetched once per session, not on every pull.
    const have: Record<string, Record<string, unknown>> = {};
    {
      const keys: string[] = [];
      for (let d = from; d < to; d = addDay(d, 1)) keys.push(`body/${d}`);
      const { data, error } = await c.db.from("app_data").select("key,value").eq("user_id", c.owner).eq("app", "training")
        .eq("deleted", false).in("key", keys);
      if (error) throw error;
      for (const r of data || []) have[r.key] = r.value || {};
    }
    const before: Record<string, Record<string, unknown>> = {};
    for (const v of Object.values(have)) for (const w of (v.workouts as Record<string, unknown>[] | undefined) || []) before[String(w.id)] = w;
    const parts: Record<string, string> = {};
    const shapes: Record<string, unknown> = {};
    const days_: Record<string, Record<string, unknown>> = {};
    const on = (d: string) => (days_[d] ||= {});
    // Each part is on its own, so one renamed field or a missing scope doesn't lose the rest.
    const part = async (name: string, fn: () => Promise<void>) => {
      try { await fn(); } catch (e) { parts[name] = e instanceof Error ? e.message : String(e); }
    };

    await part("sleep", async () => {
      const pts = await list(access!, "sleep", `sleep.interval.civil_end_time >= "${from}" AND sleep.interval.civil_end_time < "${to}"`);
      if (pts[0]) shapes.sleep = shapeOf(pts[0]);
      for (const [d, s] of Object.entries(mainSleeps(pts, TZ))) on(d).sleep = s;
    });
    await part("exercise", async () => {
      const pts = await list(access!, "exercise", `exercise.interval.civil_start_time >= "${from}T00:00:00"`);
      if (pts[0]) shapes.exercise = shapeOf(pts[0]);
      const { data, error } = await c.db.from("app_data").select("value").eq("user_id", c.owner).eq("app", "training")
        .eq("deleted", false).like("key", "workouts/%").gte("value->>start", `${addDay(from, -1)}T00:00:00Z`);
      if (error) throw error;
      const peloton = (data || []).map((r) => r.value).filter((w) => w?.start);
      for (const p of pts) {
        const w = toWorkout(p);
        if (!w) continue;
        const d = dayOf(w.start, TZ);
        if (d < from || d >= to) continue;
        const match = matchPeloton(w, peloton);
        const old = before[w.id] || {};
        const kept = Object.fromEntries(["hrHist", "hrMax", "fp"].filter((k) => k in old).map((k) => [k, old[k]]));
        const list_ = (on(d).workouts ||= []) as unknown[];
        list_.push({ ...w, ...kept, ...(match ? { peloton: match } : {}) });
      }
    });
    const sessions = () => Object.values(days_).flatMap((v) => (v.workouts as Record<string, unknown>[] | undefined) || []);
    const started = Date.now();
    const inTime = () => Date.now() - started < 90_000; // leave room for the write; the next pull picks up the rest
    await part("heart-rate", async () => {
      for (const w of sessions()) {
        if (w.hrHist || !w.end || !inTime()) continue;
        const pts = await list(access!, "heart-rate",
          `heart_rate.sample_time.physical_time >= "${w.start}" AND heart_rate.sample_time.physical_time < "${w.end}"`);
        if (pts[0] && !shapes.heartRate) shapes.heartRate = shapeOf(pts[0]);
        const h = hrHistogram(pts);
        if (h) { w.hrHist = h.hist; w.hrMax = h.max; }
      }
    });
    await part("routes", async () => {
      for (const w of sessions()) {
        if (w.fp !== undefined || !w.distanceM || !inTime() || !["walk", "cardio"].includes(String(w.kind))) continue;
        const res = await fetch(`${API}/exercise/dataPoints/${encodeURIComponent(String(w.id))}:exportExerciseTcx?alt=media`,
          { headers: { Authorization: `Bearer ${access}` } });
        // Without the location permission every call is refused: say so once, and leave the sessions to try later.
        if (res.status === 401 || res.status === 403) throw new HttpError(502, "routes need the location permission: reconnect the watch");
        if (!res.ok) { w.fp = false; continue; }
        w.fp = routeFingerprint(tcxPoints(await res.text())) || false;
      }
    });
    await part("total-calories", async () => { for (const [d, v] of Object.entries(await daily(access!, "total-calories", from, to))) on(d).kcalOut = Math.round(v); });
    await part("active-energy-burned", async () => { for (const [d, v] of Object.entries(await daily(access!, "active-energy-burned", from, to))) on(d).activeKcal = Math.round(v); });
    await part("steps", async () => { for (const [d, v] of Object.entries(await daily(access!, "steps", from, to))) on(d).steps = Math.round(v); });
    await part("daily-resting-heart-rate", async () => {
      const pts = await list(access!, "daily-resting-heart-rate", `daily_resting_heart_rate.date >= "${from}"`);
      if (pts[0]) shapes.restingHr = shapeOf(pts[0]);
      for (const p of pts) {
        const r = p.dailyRestingHeartRate as { date?: { year: number; month: number; day: number }; beatsPerMinute?: string } | undefined;
        const d = dateOf(r?.date);
        if (d && d >= from && d < to && r?.beatsPerMinute) on(d).restingHr = Number(r.beatsPerMinute);
      }
    });
    await part("daily-heart-rate-variability", async () => {
      const pts = await list(access!, "daily-heart-rate-variability", `daily_heart_rate_variability.date >= "${from}"`);
      if (pts[0]) shapes.hrv = shapeOf(pts[0]);
      for (const p of pts) {
        const r = p.dailyHeartRateVariability as { date?: { year: number; month: number; day: number }; averageHeartRateVariabilityMilliseconds?: number } | undefined;
        const d = dateOf(r?.date);
        if (d && d >= from && d < to && r?.averageHeartRateVariabilityMilliseconds != null) on(d).hrv = Math.round(r.averageHeartRateVariabilityMilliseconds);
      }
    });

    // Merge into each day's row: what came back replaces what was there; what didn't stays.
    const rows = Object.entries(days_).map(([d, v]) => ({ user_id: c.owner, app: "training", key: `body/${d}`,
      value: { ...(have[`body/${d}`] || {}), ...v, at: ranAt }, deleted: false }));
    if (rows.length) {
      const { error } = await c.db.from("app_data").upsert(rows, { onConflict: "user_id,app,key" });
      if (error) throw error;
    }
    const failed = Object.keys(parts);
    await setState(c, { ran_at: ranAt, days: rows.length, parts, shapes,
      error: ["sleep", "exercise", "steps", "total-calories"].every((k) => parts[k]) ? Object.values(parts)[0] : null });
    return { days: rows.length, failed };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await setState(c, { ran_at: ranAt, error: msg }).catch(() => {});
    throw e;
  }
}
