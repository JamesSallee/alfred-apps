// The Withings scale, for the Training Room's weight trend. Reads weigh-ins only (scope user.metrics).
//
// Writes, to the owner's app "training":
//   weight/<YYYY-MM-DD>   { kg, fatPct?, muscleKg?, at, source: "withings" }: the day's FIRST weigh-in (New York time).
//                          A later weigh-in the same day doesn't replace it, so the trend compares like with like.
//   health-sync/last      { ..., withings: { ran_at, added, lastupdate, connectedAt, error } }: the page's status line.
// The refresh token lives in the vault (alfred_withings_refresh), never in app_data. Withings rotates it on every
// refresh, so each new one is saved straight away.
//
// POST { a: "start" }  + the owner's sign-in   -> { url }: Withings' consent page (the page sends him there)
// POST { a: "pull" }   + the owner's sign-in   -> pulls new weigh-ins now
// GET  ?code=&state=                            Withings' return trip: stores the token, subscribes to weigh-in
//                                               notifications, pulls the whole history, then sends him back to the room
// POST (form: userid, startdate, enddate, appli) Withings' "new weigh-in" notification: pulls what's new
// POST { a: "pull" }   + x-cron-secret          the daily backstop (supabase/withings.sql)
// HEAD / plain GET                               200, so Withings can check the callback address
//
// Secrets: WITHINGS_CLIENT_ID, WITHINGS_CLIENT_SECRET (developer.withings.com, "Public API integration", with the
// callback set to this function's address). Owner and cron secret come from the vault's alfred_notion_config.
// Deploy with verify_jwt off (Withings calls it without a sign-in; it checks the owner itself).

import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";

const TZ = "America/New_York";
const SELF = "https://llirhlpsfylhbvogjutj.supabase.co/functions/v1/withings";
const ROOM = "https://jamessallee.github.io/alfred-apps/training.html";
const API = "https://wbsapi.withings.net";
const TYPES = { weight: 1, fatPct: 6, muscleKg: 76 };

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
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Withings</title>
<body style="font:16px system-ui;max-width:32em;margin:3em auto;padding:0 1em;line-height:1.5"><p>${msg}</p>
<p><a href="${ROOM}">Back to the Training Room</a></p></body>`, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
const dayOf = (unix: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(unix * 1000));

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
  await put(c, "health-sync/last", { ...last, withings: { ...(last.withings || {}), ...patch } });
}

/** Is the caller the signed-in owner? (The page calls with supabase.functions.invoke, which sends the sign-in.) */
async function isOwner(c: Ctx, req: Request) {
  const auth = req.headers.get("Authorization") || "";
  if (!auth) return false;
  const u = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await u.auth.getUser();
  return !!user && user.id === c.owner;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method === "HEAD") return new Response(null, { status: 200 });
  try {
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
    const { data: cfgText, error: cfgErr } = await db.rpc("alfred_notion_config");
    if (cfgErr || !cfgText) throw new HttpError(500, "The vault has no alfred_notion_config.");
    const cfg = JSON.parse(cfgText);
    const c: Ctx = { db, owner: cfg.owner, cron: cfg.cron };
    const q = Object.fromEntries(new URL(req.url).searchParams);

    if (req.method === "GET") {
      if (q.code && q.state) return page(await callback(c, q.code, q.state));
      if (q.error) return page(`Withings said: ${q.error}. Nothing was connected.`, 400);
      return new Response("ok");
    }
    if (req.method !== "POST") throw new HttpError(405, "GET or POST only.");

    // Withings' notification is a form post; answer quickly and pull what's new.
    const type = req.headers.get("content-type") || "";
    if (type.includes("application/x-www-form-urlencoded")) {
      const f = new URLSearchParams(await req.text());
      if (f.get("appli")) await pull(c).catch((e) => console.error(e));
      return new Response("ok");
    }

    const body = await req.json().catch(() => ({}));
    const cron = req.headers.get("x-cron-secret") === c.cron;
    if (!cron && !(await isOwner(c, req))) throw new HttpError(401, "Only the owner can do that.");
    if (body.a === "start" && !cron) return json({ url: await startUrl(c) });
    if (body.a === "pull") return json(await pull(c));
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
  const state = `${ts}.${await hmac(c.cron, "withings:" + ts)}`;
  const p = new URLSearchParams({ response_type: "code", client_id: env("WITHINGS_CLIENT_ID"), scope: "user.metrics", redirect_uri: SELF, state });
  return `https://account.withings.com/oauth2_user/authorize2?${p}`;
}

async function token(params: Record<string, string>) {
  const res = await fetch(`${API}/v2/oauth2`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ action: "requesttoken", client_id: env("WITHINGS_CLIENT_ID"), client_secret: env("WITHINGS_CLIENT_SECRET"), ...params }),
  });
  const out = await res.json().catch(() => ({}));
  if (out.status !== 0 || !out.body?.access_token) throw new HttpError(502, `Withings refused the sign-in (status ${out.status ?? res.status}${out.error ? `: ${out.error}` : ""}).`);
  return out.body as { access_token: string; refresh_token: string; userid: string };
}

async function callback(c: Ctx, code: string, state: string) {
  const [ts, sig] = state.split(".");
  if (!ts || sig !== await hmac(c.cron, "withings:" + ts) || Date.now() - Number(ts) > 15 * 60_000) {
    throw new HttpError(400, "That sign-in link has expired. Start again from the Training Room.");
  }
  const t = await token({ grant_type: "authorization_code", code, redirect_uri: SELF });
  await saveRefresh(c, t.refresh_token);
  await setState(c, { connectedAt: new Date().toISOString(), error: null, lastupdate: null });
  // Ask Withings to tell us about each new weigh-in. A failure here only means waiting for the daily pull.
  const sub = await call(t.access_token, "/notify", { action: "subscribe", callbackurl: SELF, appli: "1" }).catch((e) => ({ error: String(e?.message || e) }));
  const first = await pull(c, t.access_token).catch((e) => ({ error: String(e?.message || e) }));
  const n = (first as { added?: number }).added ?? 0;
  return `Connected. ${n ? `Brought in ${n} ${n === 1 ? "day" : "days"} of weigh-ins.` : "No weigh-ins came back yet; they'll arrive after the next one."}`
    + ((sub as { error?: string }).error ? " (Withings didn't accept the instant notifications, so new weigh-ins arrive with the daily pull instead.)" : "");
}

async function saveRefresh(c: Ctx, refresh: string) {
  const { error } = await c.db.rpc("alfred_secret_set", { secret_name: "alfred_withings_refresh", secret_value: refresh });
  if (error) throw error;
}

async function accessToken(c: Ctx) {
  const { data: refresh, error } = await c.db.rpc("alfred_secret_get", { secret_name: "alfred_withings_refresh" });
  if (error) throw error;
  if (!refresh) throw new HttpError(409, "The scale isn't connected yet.");
  const t = await token({ grant_type: "refresh_token", refresh_token: refresh });
  await saveRefresh(c, t.refresh_token); // Withings rotates it; the old one stops working hours later
  return t.access_token;
}

async function call(access: string, path: string, params: Record<string, string>) {
  const res = await fetch(API + path, {
    method: "POST",
    headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
  });
  const out = await res.json().catch(() => ({}));
  if (out.status !== 0) throw new HttpError(502, `Withings ${params.action} failed (status ${out.status ?? res.status}).`);
  return out.body;
}

// ---------- pulling ----------

type Measure = { value: number; unit: number; type: number };
type Group = { grpid: number; date: number; category: number; measures: Measure[] };

/** Withings groups -> one row per day: the earliest weigh-in, with fat and muscle from the same group when present. */
export function byDay(groups: Group[]) {
  const out: Record<string, { kg: number; fatPct?: number; muscleKg?: number; at: string; source: "withings" }> = {};
  const val = (g: Group, t: number) => { const m = g.measures.find((x) => x.type === t); return m ? m.value * 10 ** m.unit : null; };
  for (const g of groups.filter((g) => g.category === 1).sort((a, b) => a.date - b.date)) {
    const kg = val(g, TYPES.weight);
    if (kg == null || kg <= 0) continue;
    const day = dayOf(g.date);
    if (out[day]) continue;
    const fat = val(g, TYPES.fatPct), muscle = val(g, TYPES.muscleKg);
    out[day] = { kg: Math.round(kg * 100) / 100, ...(fat != null ? { fatPct: Math.round(fat * 10) / 10 } : {}),
      ...(muscle != null ? { muscleKg: Math.round(muscle * 100) / 100 } : {}), at: new Date(g.date * 1000).toISOString(), source: "withings" };
  }
  return out;
}

async function pull(c: Ctx, access?: string) {
  const ranAt = new Date().toISOString();
  try {
    access = access || await accessToken(c);
    const st = ((await row(c, "health-sync/last")) || {}).withings || {};
    const since = Number(st.lastupdate) || 0; // 0 on the first pull: everything the scale has ever recorded
    const groups: Group[] = [];
    let offset: number | undefined;
    let updatetime = since;
    for (let page = 0; page < 100; page++) {
      const body = await call(access, "/measure", { action: "getmeas", meastypes: Object.values(TYPES).join(","), category: "1",
        lastupdate: String(since), ...(offset ? { offset: String(offset) } : {}) });
      groups.push(...(body.measuregrps || []));
      updatetime = Math.max(updatetime, Number(body.updatetime) || 0);
      if (!body.more) break;
      offset = body.offset;
    }
    const days = byDay(groups);
    // One read of the days we already have, one write of the new ones (years of history on the first pull).
    const keys = Object.keys(days).map((d) => `weight/${d}`);
    const have: Record<string, string> = {};
    for (let i = 0; i < keys.length; i += 500) {
      const { data, error } = await c.db.from("app_data").select("key,value").eq("user_id", c.owner).eq("app", "training")
        .eq("deleted", false).in("key", keys.slice(i, i + 500));
      if (error) throw error;
      for (const r of data || []) have[r.key] = r.value?.at;
    }
    const rows = Object.entries(days).filter(([d, v]) => !(have[`weight/${d}`] && have[`weight/${d}`] <= v.at)) // keep the day's first weigh-in
      .map(([d, v]) => ({ user_id: c.owner, app: "training", key: `weight/${d}`, value: v, deleted: false }));
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await c.db.from("app_data").upsert(rows.slice(i, i + 500), { onConflict: "user_id,app,key" });
      if (error) throw error;
    }
    const added = rows.length;
    await setState(c, { ran_at: ranAt, added, lastupdate: updatetime, error: null });
    return { added };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await setState(c, { ran_at: ranAt, error: msg }).catch(() => {});
    throw e;
  }
}
