// The phone's quiet helpers (MacroDroid on James's Pixel, agreed 2 Dec 2026). Three things only:
//
//   a=bed     The phone went onto the WIRELESS (bedside) charger between 10 pm and 3 am, phone's own clock.
//             Evidence for the Ledger's "Bed by 11"; it never ticks anything. A night with no ping is unknown, not a miss.
//   a=screen  Tonight's screen-on minutes (m=<minutes>), counted on the phone. One number a night, nothing else.
//   a=now     Instagram or YouTube just opened. Answers one plain line naming the ◆ writing or piano block
//             that's running now, or an empty body when there isn't one. Never blocks anything.
//
// Every call carries t=<token> (SHA-256 checked against app "phone", key "token").
// a=bed also takes at=HH:MM (the phone's local time) so travel doesn't muddle the night.
//
// Writes app "ledger", key "signals/<YYYY-MM-DD>": { bed: "22:41", beds: ["22:15","22:41"], screenMin: 312 }.
// The day is "the night of": anything before noon (New York) belongs to the evening before.
// Reads app "alfred", key "calendar/<YYYY-MM-DD>" (the calendar copy alfred-gtasks keeps) for a=now.
// Deploy with verify_jwt off (it checks the token itself): supabase functions deploy phone-log --no-verify-jwt

import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";

const TZ = "America/New_York";

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const text = (body: string) => new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
const env = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new HttpError(500, `Missing ${k}.`);
  return v;
};
async function sha256(s: string) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return Array.from(h, (b) => b.toString(16).padStart(2, "0")).join("");
}

type Ctx = { db: SupabaseClient; owner: string };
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

const nyDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const nyTime = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);

/** The evening a ping belongs to: before noon (New York) counts as the night before. */
export function nightOf(now: Date) {
  return nyDay(new Date(now.getTime() - 12 * 3600 * 1000));
}

/** "9:5", "21:05", "2105" -> "21:05"; anything else -> null. */
export function cleanTime(raw: unknown): string | null {
  const m = /^(\d{1,2}):?(\d{1,2})$/.exec(String(raw ?? "").trim());
  if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`;
}

/** Bedtime window on the phone's own clock: 22:00 to 02:59. */
export function inBedWindow(hhmm: string) {
  const h = Number(hhmm.slice(0, 2));
  return h >= 22 || h < 3;
}

/** Order times across midnight: 22:00 < 23:59 < 00:10 < 02:00. */
const nightRank = (hhmm: string) => (Number(hhmm.slice(0, 2)) + (Number(hhmm.slice(0, 2)) < 12 ? 24 : 0)) * 60 + Number(hhmm.slice(3));

/** Alfred's writing and piano blocks: "◆ Writing · …", "◆ ILKWIM · Fieri Clause: draft", "◆ Piano". */
export function isFocusBlock(title: string) {
  const t = String(title || "").trim();
  if (!t.startsWith("◆")) return false;
  const s = t.replace(/^◆\s*/, "");
  if (/^unplanned\b/i.test(s)) return false;
  return /\b(writ\w*|ilkwim|draft\w*|redraft|edit(ing)?|revis\w*|piano)\b/i.test(s);
}

type Ev = { title?: string; start?: string | null; end?: string | null; allDay?: boolean };
/** The writing/piano block running at `now`, as one line, or "". */
export function nudgeFor(events: Ev[], now: Date): string {
  for (const e of events || []) {
    if (!e?.start || !e?.end || e.allDay || !/T/.test(e.start)) continue;
    const s = new Date(e.start).getTime(), en = new Date(e.end).getTime();
    if (!(s <= now.getTime() && now.getTime() < en)) continue;
    if (!isFocusBlock(e.title || "")) continue;
    const left = Math.max(1, Math.round((en - now.getTime()) / 60000));
    const name = String(e.title).replace(/^◆\s*/, "");
    return `${name}: ${left} min left. It'll keep.`.slice(0, 140);
  }
  return "";
}

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url);
    let p: Record<string, string> = Object.fromEntries(url.searchParams);
    const type = req.headers.get("content-type") || "";
    if (req.method === "POST") {
      if (type.includes("json")) p = { ...p, ...(await req.json().catch(() => ({}))) };
      else if (type.includes("form")) p = { ...p, ...Object.fromEntries(new URLSearchParams(await req.text())) };
    } else if (req.method !== "GET") throw new HttpError(405, "GET or POST only.");

    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
    const { data: cfgText, error: cfgErr } = await db.rpc("alfred_notion_config");
    if (cfgErr || !cfgText) throw new HttpError(500, "The vault has no alfred_notion_config.");
    const c: Ctx = { db, owner: JSON.parse(cfgText).owner };

    const tok = await row(c, "phone", "token");
    if (!p.t || !tok?.hash || (await sha256(String(p.t))) !== tok.hash) throw new HttpError(401, "Wrong token.");

    const now = new Date();
    const a = String(p.a || "").toLowerCase();

    if (a === "now") {
      // Today's and (just after midnight) yesterday's blocks, by New York date: the copy is keyed that way.
      const days = [...new Set([nyDay(now), nyDay(new Date(now.getTime() - 6 * 3600 * 1000))])];
      const events: Ev[] = [];
      for (const d of days) events.push(...((await row(c, "alfred", `calendar/${d}`))?.events || []));
      return text(nudgeFor(events, now));
    }

    if (a !== "bed" && a !== "screen") throw new HttpError(400, "Unknown action.");
    const night = nightOf(now);
    const key = `signals/${night}`;
    const was = (await row(c, "ledger", key)) || {};

    if (a === "bed") {
      const at = cleanTime(p.at) ?? nyTime(now);
      if (!inBedWindow(at)) return json({ ok: true, skipped: "outside 10 pm to 3 am" });
      const beds = [...new Set([...(was.beds || []), at])].sort((x, y) => nightRank(x) - nightRank(y)).slice(-8);
      // The LAST time it went on charge is bed: a 10:15 charge, then scrolling, then 11:40 means 11:40.
      await put(c, "ledger", key, { ...was, beds, bed: beds[beds.length - 1] });
      return json({ ok: true, night, bed: beds[beds.length - 1] });
    }

    const m = Math.round(Number(p.m));
    if (!Number.isFinite(m) || m < 0 || m > 24 * 60) throw new HttpError(400, "m must be minutes, 0 to 1440.");
    // Sent at 23:59 phone time: before noon New York still means "tonight" for a West Coast evening.
    await put(c, "ledger", key, { ...was, screenMin: m });
    return json({ ok: true, night, screenMin: m });
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    const status = e instanceof HttpError ? e.status : 500;
    return json({ error: e instanceof Error ? e.message : String(e) }, status);
  }
});
