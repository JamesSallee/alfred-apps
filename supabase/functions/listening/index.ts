// Listening history, for the Study (agreed with James 1 Jan 2027). Reads his public listens on ListenBrainz (which
// records his Spotify plays once Spotify is connected there) and keeps a copy in app "music" for the owner.
// Read-only towards ListenBrainz: it never submits, loves or changes anything there. No key needed: listens are public.
// Older years come once from Spotify's own export, through scripts/import-spotify-history.js, not from here.
//
// Writes, to the owner's app "music" (shapes in DATA.md):
//   plays/<YYYY-MM-DD>  { date, plays: [{ at, artist, track, album? }], source, at }   the last ~400 days, one row per day
//   months/<YYYY-MM>    { month, plays, days, artists, albums, tracks, at }             rebuilt from day rows in the window
//   index/artists       { artists: [{ name, first, last, plays }], at }                 first and last month per artist
//   sync/last           { ran_at, user, through, added, error }                         status
// Reads music/settings { listenbrainz, spotifyUntil? }: the ListenBrainz username (written once by Alfred on James's
// word; never in this repo) and the time the Spotify export stops (plays before it come from the export only).
// Day rows older than ~400 days are soft-deleted (deleted = true); their months stay.
//
// POST {}                + x-cron-secret (nightly, supabase/listening.sql) or the owner's sign-in: yesterday and today
// POST { a: "rebuild" }  + either: every month that has day rows, and the index (after an import)
// Owner and cron secret come from the vault's alfred_notion_config. Deploy with verify_jwt off (it checks the caller
// itself): supabase functions deploy listening --no-verify-jwt

import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { parseListens, byDay, summariseMonth, artistIndex, nyDay, nyMidnight, staleDays, cleanUser } from "./plays.js";

const API = "https://api.listenbrainz.org/1/user/";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Ctx = { db: SupabaseClient; owner: string; user: string; spotifyUntil: string };
type Play = { at: string; artist: string; track: string; album?: string };

/** Listens since a unix time, newest first, paged backwards with max_ts (the API takes min_ts or max_ts, not both). */
async function listensSince(c: Ctx, since: number) {
  const out: Play[] = [];
  let maxTs = Math.floor(Date.now() / 1000) + 60;
  for (let guard = 0; guard < 20; guard++) {
    const r = await fetch(`${API}${encodeURIComponent(c.user)}/listens?count=1000&max_ts=${maxTs}`,
      { headers: { "User-Agent": "alfreds-study/1.0" } });
    if (r.status === 429) { await sleep(Number(r.headers.get("X-RateLimit-Reset-In") || 5) * 1000); continue; }
    if (!r.ok) throw new Error(`ListenBrainz: ${r.status}${r.status === 404 ? " (is the username right?)" : ""}`);
    const page = parseListens(await r.json());
    out.push(...page.filter((p) => Date.parse(p.at) / 1000 >= since));
    const oldest = page.length ? Math.floor(Date.parse(page[page.length - 1].at) / 1000) : 0;
    if (page.length < 1000 || oldest < since) break;
    maxTs = oldest;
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
async function keys(c: Ctx, prefix: string) {
  const out: string[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await c.db.from("app_data").select("key").eq("user_id", c.owner).eq("app", "music")
      .eq("deleted", false).like("key", `${prefix}%`).range(from, from + 999);
    if (error) throw error;
    out.push(...(data || []).map((r) => r.key));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** A month's summary rebuilt from its day rows. */
async function rebuildMonth(c: Ctx, ym: string) {
  const { data, error } = await c.db.from("app_data").select("value").eq("user_id", c.owner).eq("app", "music")
    .eq("deleted", false).like("key", `plays/${ym}-%`);
  if (error) throw error;
  const all = (data || []).flatMap((r) => r.value?.plays || []);
  await put(c, [{ key: `months/${ym}`, value: { ...summariseMonth(ym, all), at: new Date().toISOString() } }]);
}

async function rebuildIndex(c: Ctx) {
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

async function recent(c: Ctx) {
  const today = nyDay(new Date());
  const yesterday = nyDay(new Date(Date.now() - 86400_000));
  const at = new Date().toISOString();
  // Days the Spotify export already covers keep its plays; ListenBrainz adds only what came after it.
  const plays = (await listensSince(c, nyMidnight(yesterday))).filter((p) => !c.spotifyUntil || p.at >= c.spotifyUntil);
  const days = byDay(plays);
  const rows = [];
  for (const d of [yesterday, today]) {
    let list = days[d] || [];
    if (c.spotifyUntil && c.spotifyUntil.slice(0, 10) >= d) {
      const old = ((await get(c, `plays/${d}`))?.plays || []).filter((p: Play) => p.at < c.spotifyUntil);
      list = byDay([...old, ...list])[d] || [];
    }
    rows.push({ key: `plays/${d}`, value: { date: d, plays: list, source: "listenbrainz", at } });
  }
  await put(c, rows);
  for (const ym of new Set([yesterday.slice(0, 7), today.slice(0, 7)])) await rebuildMonth(c, ym);
  await rebuildIndex(c);
  const stale = staleDays((await keys(c, "plays/")).map((k) => k.slice(6)), today);
  if (stale.length) {
    const { error } = await c.db.from("app_data").update({ deleted: true }).eq("user_id", c.owner).eq("app", "music")
      .in("key", stale.map((d) => `plays/${d}`));
    if (error) throw error;
  }
  return { added: plays.length, through: plays[plays.length - 1]?.at || null, folded: stale.length };
}

async function rebuildAll(c: Ctx) {
  const months = [...new Set((await keys(c, "plays/")).map((k) => k.slice(6, 13)))];
  for (const ym of months) await rebuildMonth(c, ym);
  await rebuildIndex(c);
  return { months: months.length };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only." }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  let c: Ctx | null = null;
  try {
    const { data: cfgText, error: cfgErr } = await db.rpc("alfred_notion_config");
    if (cfgErr || !cfgText) return json({ error: "The vault has no alfred_notion_config." }, 500);
    const cfg = JSON.parse(cfgText);
    if (req.headers.get("x-cron-secret") !== cfg.cron) {
      const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      const { data } = token ? await db.auth.getUser(token) : { data: null };
      if (data?.user?.id !== cfg.owner) return json({ error: "Only the owner can do that." }, 401);
    }
    const body = await req.json().catch(() => ({}));
    c = { db, owner: cfg.owner, user: "", spotifyUntil: "" };
    const s = await get(c, "settings");
    c.user = cleanUser(s?.listenbrainz);
    c.spotifyUntil = typeof s?.spotifyUntil === "string" ? s.spotifyUntil : "";
    if (body?.a === "rebuild") return json({ ok: true, ...(await rebuildAll(c)) });
    if (!c.user) throw new Error("No ListenBrainz username yet (music/settings).");
    const out = await recent(c);
    const prev = (await get(c, "sync/last")) || {};
    await put(c, [{ key: "sync/last", value: { ran_at: new Date().toISOString(), user: c.user,
      through: out.through || prev.through || null, added: out.added, error: null } }]);
    return json({ ok: true, ...out });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (c) {
      const prev = (await get(c, "sync/last").catch(() => null)) || {};
      await put(c, [{ key: "sync/last", value: { ...prev, ran_at: new Date().toISOString(), error: msg } }]).catch(() => {});
    }
    return json({ error: msg }, 400);
  }
});
