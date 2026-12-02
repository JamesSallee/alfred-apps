// Who James has been in touch with: names, route and counts only. Never message text, never phone numbers.
//
// The phone (MacroDroid) calls this when a WhatsApp or Messages notification arrives, or a call ends.
// It sends the notification's TITLE only (the sender's name, or "Group: Sender"); the message itself
// never leaves the phone. Anything that looks like more than a name is refused, not stored.
//
// POST (query string, form or JSON, whichever the phone finds easiest):
//   t   the phone's token (checked against the SHA-256 at app "people", key "token")
//   r   route: whatsapp | sms | instagram | call_in | call_out | call_missed (or the app's name: WhatsApp, Messages, Instagram)
//   n   the notification title or the caller's contact name
//   s   call length in seconds (calls only, optional)
//
// Writes app "people", key "days/<YYYY-MM-DD>" (New York day):
//   { "<Name>": { whatsapp: 3, group: 1, sms: 1, calls: 1, callSecs: 420, missed: 0, last: "19:42" }, ... }
// Names are stored as they arrive; the Address Book (Reading Room, js/people.js) joins aliases up when it reads.
// Dropped before anything is written: short codes and numbers, names that look like companies,
// names in key "settings".exclude (Maggie), and anyone James marked Business or Ignore
// (key "persons/<id>": { name, status, aliases }).
// Deploy with verify_jwt off (it checks the token itself): supabase functions deploy people-log --no-verify-jwt

import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";

const TZ = "America/New_York";
const ROUTES = new Set(["whatsapp", "sms", "instagram", "messenger", "call_in", "call_out", "call_missed"]);

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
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
async function row(c: Ctx, key: string) {
  const { data, error } = await c.db.from("app_data").select("value")
    .eq("user_id", c.owner).eq("app", "people").eq("key", key).eq("deleted", false).maybeSingle();
  if (error) throw error;
  return data?.value ?? null;
}

// What a notification title tells us: one person, and whether it was a group chat.
// Returns null for summaries ("WhatsApp", "5 messages from 3 chats"), numbers and anything not name-shaped.
export function parseTitle(raw: string, route = ""): { name: string; group: boolean } | null {
  let t = String(raw ?? "").replace(/[‎‏‪-‮]/g, "").replace(/\s+/g, " ").trim();
  if (!t || t.length > 120) return null;
  t = t.replace(/\s*\(\d+ (new )?messages?\)$/i, "").trim();
  if (/^(whatsapp|messages|whatsapp web|instagram|messenger|facebook|chats)$/i.test(t)) return null; // app-named titles are summaries or likes/follows
  if (/\d+ (new )?messages?\b/i.test(t) || /\bchats?\b.*\d|\d.*\bchats?\b/i.test(t)) return null;
  let group = false;
  let m = /^(.+?) @ (.+)$/.exec(t);                    // "Sender @ Group"
  if (m) { t = m[1]; group = true; }
  else if ((m = /^(.+?): (.+)$/.exec(t))) { t = m[2]; group = true; } // "Group: Sender"
  t = t.replace(/^~\s*/, "").trim();
  if (!t || t.length > 40 || t.split(" ").length > 5) return null; // a name, not a sentence
  if (!/\p{L}/u.test(t)) return null;           // short codes and bare numbers: dropped, nothing stored
  if (looksLikeBusiness(t, route === "instagram" || route === "messenger")) return null;
  return { name: t, group };
}

// Companies that text: never logged, so they can never become acquaintances.
const BUSINESS = /\b(pharmacy|bank|alerts?|llc|inc|ltd|corp|co\.|no-?reply|noreply|verify|verification|support|service|services|delivery|order|orders|rewards|store|shop|clinic|dental|medical|insurance|credit|card|account|team|notifications?|info|offers|deals|bot)\b/i;
export function looksLikeBusiness(t: string, handle = false) {
  if (BUSINESS.test(t)) return true;
  if (!handle && /\d/.test(t)) return true;                       // "CVS 24", "Code 1234" (Instagram handles often have digits)
  const letters = t.replace(/[^\p{L}]/gu, "");
  return letters.length >= 3 && letters === letters.toUpperCase() && letters !== letters.toLowerCase(); // "CHASE"
}

const nyDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const nyTime = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") throw new HttpError(405, "POST only.");
    const url = new URL(req.url);
    let p: Record<string, string> = Object.fromEntries(url.searchParams);
    const type = req.headers.get("content-type") || "";
    if (type.includes("json")) p = { ...p, ...(await req.json().catch(() => ({}))) };
    else if (type.includes("form")) p = { ...p, ...Object.fromEntries(new URLSearchParams(await req.text())) };

    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
    const { data: cfgText, error: cfgErr } = await db.rpc("alfred_notion_config");
    if (cfgErr || !cfgText) throw new HttpError(500, "The vault has no alfred_notion_config.");
    const c: Ctx = { db, owner: JSON.parse(cfgText).owner };

    const tok = await row(c, "token");
    if (!p.t || !tok?.hash || (await sha256(String(p.t))) !== tok.hash) throw new HttpError(401, "Wrong token.");

    // MacroDroid sends the app's name ([app_name]) for notifications: "WhatsApp" or "Messages".
    let route = String(p.r || "").trim().toLowerCase();
    if (route.includes("whatsapp")) route = "whatsapp";
    else if (route.includes("instagram")) route = "instagram";
    else if (route.includes("messenger") || route.includes("facebook")) route = "messenger";
    else if (/messag|sms|text/.test(route)) route = "sms";
    if (!ROUTES.has(route)) throw new HttpError(400, "Unknown route.");
    const parsed = parseTitle(String(p.n ?? ""), route);
    if (!parsed) return json({ ok: true, skipped: "not a name" });

    // The Address Book's people: a name or any alias maps to the person; "business" and "ignore" are never logged.
    const { data: rows, error: pErr } = await db.from("app_data").select("value")
      .eq("user_id", c.owner).eq("app", "people").like("key", "persons/%").eq("deleted", false);
    if (pErr) throw pErr;
    const settings = (await row(c, "settings")) || {};
    const lc = (s: string) => String(s ?? "").trim().toLowerCase();
    let person: { name: string; status?: string } | null = null;
    for (const r of rows || []) {
      const v = r.value || {};
      if ([v.name, ...(v.aliases || [])].some((n: string) => lc(n) === lc(parsed.name))) { person = v; break; }
    }
    const exclude = (settings.exclude || []).map(lc);
    if (exclude.includes(lc(parsed.name)) || (person && exclude.includes(lc(person.name)))) return json({ ok: true, skipped: "excluded" });
    if (person && (person.status === "business" || person.status === "ignore")) return json({ ok: true, skipped: person.status });
    // Logged under the raw name: the Address Book joins aliases up when it reads, so a later merge needs no rewrite.
    const name = parsed.name;

    const now = new Date();
    const field = route.startsWith("call_")
      ? (route === "call_missed" ? "missed" : "calls")
      : (parsed.group ? "group" : route);
    const secs = route.startsWith("call_") && route !== "call_missed"
      ? Math.max(0, Math.min(6 * 3600, Math.round(Number(p.s) || 0))) : 0;

    const { error } = await db.rpc("people_bump", {
      owner: c.owner, day: nyDay(now), who: name, field, secs, at: nyTime(now),
    });
    if (error) throw error;
    return json({ ok: true });
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    const status = e instanceof HttpError ? e.status : 500;
    return json({ error: e instanceof Error ? e.message : String(e) }, status);
  }
});
