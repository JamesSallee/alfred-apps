// The WUFR sync's one way into the Study (BACKLOG "WUFR", 12 Dec 2026). The WUFR project reads the Newsroom's
// Production Board every night and POSTs each episode's status here; this writes app "podcast", key
// "episodes/<WUFR id>", and nothing else. It can't reach the crate, the pads, the Booth's own prep/*, the Desk or
// any other room: it has no general key, only this function's secret.
//
// POST { episodes: [{ id, number, title, stage, record, publish, publishFirm, aired, songs: [{ title, artist,
//        licence, track? }], doc? }], gone?: [id] }
//   header x-wufr-key: the secret WUFR_SYNC_KEY (Supabase -> Edge Functions -> Secrets), shared only with the WUFR project.
// Each episode is checked by ./shape.js (bad ones are reported, the rest still written) and stamped
// by: "wufr", syncedAt. `gone` soft-deletes episodes the Board no longer has (only rows the sync wrote).
// Reply: { written: n, skipped: [{ id, why }], removed: n }.
// Owner comes from the vault (alfred_notion_config), as in people-log.
// Deploy with verify_jwt off (it checks its own secret): supabase functions deploy wufr-sync --no-verify-jwt

import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { cleanEpisode } from "./shape.js";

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
/** Compare without leaking how much matched. */
function same(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") throw new HttpError(405, "POST only.");
    if (!same(req.headers.get("x-wufr-key") || "", env("WUFR_SYNC_KEY"))) throw new HttpError(401, "Wrong key.");
    const body = await req.json().catch(() => null);
    if (!body || !Array.isArray(body.episodes)) throw new HttpError(400, "Send { episodes: [...] }.");
    if (body.episodes.length > 200) throw new HttpError(400, "At most 200 episodes a sync.");

    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
    const { data: cfgText, error: cfgErr } = await db.rpc("alfred_notion_config");
    if (cfgErr || !cfgText) throw new HttpError(500, "The vault has no alfred_notion_config.");
    const owner = JSON.parse(cfgText).owner;

    const now = new Date();
    const rows = [], skipped = [];
    for (const x of body.episodes) {
      try { const { id, value } = cleanEpisode(x, now); rows.push({ user_id: owner, app: "podcast", key: "episodes/" + id, value, deleted: false }); }
      catch (e) { skipped.push({ id: String(x?.id ?? "?"), why: (e as Error).message }); }
    }
    if (rows.length) {
      const { error } = await db.from("app_data").upsert(rows, { onConflict: "user_id,app,key" });
      if (error) throw error;
    }
    let removed = 0;
    for (const raw of Array.isArray(body.gone) ? body.gone.slice(0, 200) : []) {
      const key = "episodes/" + String(raw);
      const { data } = await db.from("app_data").select("value").eq("user_id", owner).eq("app", "podcast").eq("key", key).eq("deleted", false).maybeSingle();
      if (data?.value?.by !== "wufr") continue; // only what the sync itself wrote
      const { error } = await db.from("app_data").update({ deleted: true }).eq("user_id", owner).eq("app", "podcast").eq("key", key);
      if (!error) removed++;
    }
    return json({ written: rows.length, skipped, removed });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error("[wufr-sync]", e);
    return json({ error: (e as Error).message || "Something went wrong." }, status);
  }
});
