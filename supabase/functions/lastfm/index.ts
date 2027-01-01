// Last.fm, for the Study (agreed with James 1 Jan 2027). Reads his scrobbles (what Spotify and his other players report
// to Last.fm) and keeps a copy in app "music" for the owner. Read-only towards Last.fm: it never scrobbles, loves or
// changes anything there.
//
// Writes, to the owner's app "music" (shapes in DATA.md):
//   plays/<YYYY-MM-DD>  { date, plays: [{ at, artist, track, album? }], at }   the last ~400 days, one row per New York day
//   months/<YYYY-MM>    { month, plays, days, artists, albums, tracks, at }     every month since the account began
//   index/artists       { artists: [{ name, first, last, plays }], at }         first and last recorded month per artist
//   sync/last           { ran_at, user, through, added, backfill, error }       status
// Reads music/settings { user } (the Last.fm username, written once by Alfred on James's word; never in this repo).
// Day rows older than ~400 days are soft-deleted (deleted = true) once their month is summarised.
//
// Each call: brings the last two days up to date (at most once every 20 hours), then spends the rest of its time
// filling history one whole month at a time, newest first, back to when the account was registered.
// POST {}  + x-cron-secret (hourly, supabase/lastfm.sql) or the owner's sign-in. POST { a: "recent" } forces step 1.
//
// Secret: LASTFM_API_KEY (a free key from last.fm/api/account/create). Owner and cron secret come from the vault's
// alfred_notion_config. Deploy with verify_jwt off (it checks the caller itself): supabase functions deploy lastfm --no-verify-jwt

import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { parseTracks, pagesOf, byDay, summariseMonth, artistIndex, monthRange, prevMonth, nyDay, nyMidnight,
  staleDays, cleanUser, KEEP_DAYS } from "./lastfm.js";

const API = "https://ws.audioscrobbler.com/2.0/";
const BUDGET_MS = 110_000;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Ctx = { db: SupabaseClient; owner: string; key: string; user: string };

async function lastfm(c: Ctx, params: Record<string, string | number>) {
  const q = new URLSearchParams({ api_key: c.key, user: c.user, format: "json", ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])) });
  for (let attempt = 0; attempt < 3; attempt++) {
    await sleep(250); // Last.fm asks for no more than about five calls a second
    const r = await fetch(`${API}?${q}`, { headers: { "User-Agent": "alfreds-study/1.0" } });
    const body = await r.json().catch(() => ({}));
    if (r.ok && !body.error) return body;
    if (body.error === 29 || r.status >= 500) { await sleep(2000 * (attempt + 1)); continue; } // rate limit or hiccup
    throw new Error(`Last.fm: ${body.message || r.status}`);
  }
  throw new Error("Last.fm kept refusing; trying again next hour.");
}

/** Every play between two unix times (all pages). */
async function playsBetween(c: Ctx, from: number, to: number) {
  const out = [];
  for (let page = 1; ; page++) {
    const body = await lastfm(c, { method: "user.getrecenttracks", limit: 200, page, from, to, extended: 0 });
    out.push(...parseTracks(body));
    if (page >= pagesOf(body)) break;
  }
  return out;
}

async function get(c: Ctx, key: string) {
  const { data, error } = await c.db.from("app_data").select("value")
    .eq("user_id", c.owner).eq("app", "music").eq("key", key).eq("deleted", false).maybeSingle();
  if (error) throw error;
  return data?.value ?? null;
}
async function put(c: Ctx, rows: { key: string; value: unknown }[]) {
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await c.db.from("app_data").upsert(rows.slice(i, i + 200)
      .map((r) => ({ user_id: c.owner, app: "music", key: r.key, value: r.value, deleted: false })), { onConflict: "user_id,app,key" });
    if (error) throw error;
  }
}

/** Day rows for one month's plays (only days inside the kept window), plus the month's summary. */
function monthRows(ym: string, plays: ReturnType<typeof parseTracks>, today: string) {
  const at = new Date().toISOString();
  const keepFrom = new Date(Date.parse(today + "T12:00:00Z") - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
  const rows = Object.entries(byDay(plays)).filter(([d]) => d >= keepFrom)
    .map(([d, list]) => ({ key: `plays/${d}`, value: { date: d, plays: list, at } }));
  rows.push({ key: `months/${ym}`, value: { ...summariseMonth(ym, plays), at } });
  return rows;
}

async function run(c: Ctx, forceRecent: boolean) {
  const started = Date.now();
  const today = nyDay(new Date());
  const thisMonth = today.slice(0, 7);
  const state = (await get(c, "sync/last")) || {};
  let added = 0, changedMonths = false;

  // 1. Recent: yesterday and today, rebuilt whole, then this month's (and last month's) summary from the day rows.
  if (forceRecent || !state.recentAt || Date.now() - Date.parse(state.recentAt) > 20 * 3600_000) {
    const yesterday = nyDay(new Date(Date.now() - 86400_000));
    const plays = await playsBetween(c, nyMidnight(yesterday), Math.floor(Date.now() / 1000));
    const at = new Date().toISOString();
    const days = byDay(plays);
    for (const d of [yesterday, today]) days[d] ||= [];
    await put(c, Object.entries(days).map(([d, list]) => ({ key: `plays/${d}`, value: { date: d, plays: list, at } })));
    added = plays.length;
    for (const ym of new Set([yesterday.slice(0, 7), thisMonth])) {
      const { data, error } = await c.db.from("app_data").select("value").eq("user_id", c.owner).eq("app", "music")
        .eq("deleted", false).like("key", `plays/${ym}-%`);
      if (error) throw error;
      const all = (data || []).flatMap((r) => r.value?.plays || []);
      await put(c, [{ key: `months/${ym}`, value: { ...summariseMonth(ym, all), at } }]);
      changedMonths = true;
    }
    state.recentAt = at;
    const newest = plays.map((p) => p.at).sort().pop();
    if (newest && (!state.through || newest > state.through)) state.through = newest;
  }

  // 2. History: whole months, newest first, while time allows. The current month is left to step 1.
  const bf = state.backfill || {};
  if (!bf.registered) {
    const info = await lastfm(c, { method: "user.getinfo" });
    const reg = Number(info?.user?.registered?.unixtime || info?.user?.registered?.["#text"]);
    bf.registered = reg ? nyDay(new Date(reg * 1000)).slice(0, 7) : "2002-01";
  }
  bf.next ||= prevMonth(thisMonth);
  while (!bf.done && Date.now() - started < BUDGET_MS) {
    if (bf.next < bf.registered) { bf.done = true; break; }
    const [from, to] = monthRange(bf.next);
    const plays = await playsBetween(c, from, to - 1);
    await put(c, monthRows(bf.next, plays, today));
    changedMonths = true;
    bf.next = prevMonth(bf.next);
  }
  state.backfill = bf;

  // 3. The artist index, from every month summary.
  if (changedMonths) {
    const months = [];
    for (let from = 0; ; from += 500) {
      const { data, error } = await c.db.from("app_data").select("value").eq("user_id", c.owner).eq("app", "music")
        .eq("deleted", false).like("key", "months/%").range(from, from + 499);
      if (error) throw error;
      months.push(...(data || []).map((r) => r.value));
      if (!data || data.length < 500) break;
    }
    await put(c, [{ key: "index/artists", value: { artists: artistIndex(months), at: new Date().toISOString() } }]);
  }

  // 4. Fold away day rows older than the kept window (their months are already summarised).
  const { data: dayKeys } = await c.db.from("app_data").select("key").eq("user_id", c.owner).eq("app", "music")
    .eq("deleted", false).like("key", "plays/%");
  const stale = staleDays((dayKeys || []).map((r) => r.key.slice(6)), today);
  if (stale.length) {
    const { error } = await c.db.from("app_data").update({ deleted: true }).eq("user_id", c.owner).eq("app", "music")
      .in("key", stale.map((d) => `plays/${d}`));
    if (error) throw error;
  }
  return { added, backfill: bf, folded: stale.length, through: state.through, recentAt: state.recentAt };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only." }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  let c: Ctx | null = null;
  try {
    const { data: cfgText, error: cfgErr } = await db.rpc("alfred_notion_config");
    if (cfgErr || !cfgText) return json({ error: "The vault has no alfred_notion_config." }, 500);
    const cfg = JSON.parse(cfgText);
    const cron = req.headers.get("x-cron-secret") === cfg.cron;
    if (!cron) {
      const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      const { data } = token ? await db.auth.getUser(token) : { data: null };
      if (data?.user?.id !== cfg.owner) return json({ error: "Only the owner can do that." }, 401);
    }
    const body = await req.json().catch(() => ({}));
    c = { db, owner: cfg.owner, key: Deno.env.get("LASTFM_API_KEY") || "", user: "" };
    const { data: s } = await db.from("app_data").select("value").eq("user_id", cfg.owner).eq("app", "music")
      .eq("key", "settings").eq("deleted", false).maybeSingle();
    c.user = cleanUser(s?.value?.user);
    if (!c.key) throw new Error("Add LASTFM_API_KEY as a Supabase secret first.");
    if (!c.user) throw new Error("No Last.fm username yet (music/settings).");
    const out = await run(c, body?.a === "recent");
    const prev = (await get(c, "sync/last")) || {};
    await put(c, [{ key: "sync/last", value: { ...prev, ran_at: new Date().toISOString(), user: c.user, through: out.through,
      recentAt: out.recentAt, added: out.added, backfill: out.backfill, error: null } }]);
    return json({ ok: true, ...out });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (c) {
      const prev = await get(c, "sync/last").catch(() => null) || {};
      await put(c, [{ key: "sync/last", value: { ...prev, ran_at: new Date().toISOString(), error: msg } }]).catch(() => {});
    }
    return json({ error: msg }, 400);
  }
});
