// The duty roster for the Ministry of Public Works game (its own project; James's yes, 1 Jan 2027): this week's
// workouts, planned and done, read-only. Built fresh on each ask from rows the Study already keeps; stores nothing.
//
//   GET /duty-roster            Authorization: Bearer <Ministry token>   -> this week (Monday to Sunday, New York)
//   GET /duty-roster?week=next                                           -> next week (empty until the Sunday plan books it)
//
// Checked against app "alfred", key "ministry/token" { hash } (SHA-256 of the token; never the token itself).
// Reads (owner's rows only): alfred calendar/<date>, training workouts/* and body/<date>, ledger days/<date>.
// Writes nothing. Sends only what roster.js picks: times, types, areas, status, minutes and exercise names.
// Never weights, tiers, heart rate, food, sleep, steps, or any other event or title.
// Switch it off by deleting the token row.
// Deploy with verify_jwt off (it checks the token itself): supabase functions deploy duty-roster --no-verify-jwt

import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { addDays, buildRoster, mondayOf, nyParts, weekDates } from "./roster.js";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
async function sha256(s: string) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return Array.from(h, (b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "GET") return json({ error: "GET only." }, 405);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: cfgText, error: cfgErr } = await db.rpc("alfred_notion_config");
    if (cfgErr || !cfgText) return json({ error: "The vault has no alfred_notion_config." }, 500);
    const owner = JSON.parse(cfgText).owner;
    const { data: cfg } = await db.from("app_data").select("value")
      .eq("user_id", owner).eq("app", "alfred").eq("key", "ministry/token").eq("deleted", false).maybeSingle();
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token || !cfg?.value?.hash || (await sha256(token)) !== cfg.value.hash) return json({ error: "Wrong token." }, 401);

    const now = new Date().toISOString();
    const today = nyParts(now)!.date;
    const thisMonday = mondayOf(today);
    const next = new URL(req.url).searchParams.get("week") === "next";
    const monday = next ? addDays(thisMonday, 7) : thisMonday;
    const dates = weekDates(monday);

    const rows = async (app: string, keys: string[]) => {
      const { data, error } = await db.from("app_data").select("key, value")
        .eq("user_id", owner).eq("app", app).eq("deleted", false).in("key", keys);
      if (error) throw new Error(`${app}: ${error.message}`);
      return Object.fromEntries((data || []).filter((r) => r.value).map((r) => [String(r.key).split("/").pop(), r.value]));
    };
    const cal = await rows("alfred", dates.map((d) => `calendar/${d}`));
    const body = await rows("training", dates.map((d) => `body/${d}`));
    const ledger = await rows("ledger", dates.map((d) => `days/${d}`));
    // Peloton start times are UTC: a day either side covers the New York week.
    const from = new Date(`${dates[0]}T00:00:00Z`); from.setUTCDate(from.getUTCDate() - 1);
    const to = new Date(`${dates[6]}T00:00:00Z`); to.setUTCDate(to.getUTCDate() + 2);
    const { data: wk, error: wkErr } = await db.from("app_data").select("value")
      .eq("user_id", owner).eq("app", "training").eq("deleted", false).like("key", "workouts/%")
      .gte("value->>start", from.toISOString()).lt("value->>start", to.toISOString());
    if (wkErr) throw new Error(`training: ${wkErr.message}`);

    const calendar = Object.fromEntries(Object.entries(cal).map(([d, v]) => [d, (v as { events?: unknown[] }).events || []]));
    return json(buildRoster({ today, monday, now, calendar, workouts: (wk || []).map((r) => r.value), body, ledger }));
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
