// The shared crate (agreed 28 Dec 2026): guests at James's place open crate.html?k=<token> (from a QR code in the
// Library), browse the records he owns and leave a request.
//
//   GET  ?k=<token>                           { records: [{ id, artist, album, year, genres, cover, live }], requested: [id] }
//   POST { k, id, name, note? }               writes one requests/<id> row { record, artist, album, name, note, at }
//
// Every call is checked against app "reading", key "share" { token } (James makes, changes or removes it in the Library;
// removing it switches sharing off). Reads app "reading" records/* and requests/*; writes only requests/<new id>,
// for the owner in the vault's alfred_notion_config. Nothing else is read or written.
// Deploy with verify_jwt off (it checks the token itself): supabase functions deploy records-share --no-verify-jwt

import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { crateFor, requestedIds, requestFrom, sameToken } from "./share.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const env = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new HttpError(500, `Missing ${k}.`);
  return v;
};

type Ctx = { db: SupabaseClient; owner: string };
async function rows(c: Ctx, like: string) {
  const { data, error } = await c.db.from("app_data").select("key,value")
    .eq("user_id", c.owner).eq("app", "reading").like("key", like).eq("deleted", false);
  if (error) throw error;
  return data || [];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const url = new URL(req.url);
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
    const { data: cfgText, error: cfgErr } = await db.rpc("alfred_notion_config");
    if (cfgErr || !cfgText) throw new HttpError(500, "The vault has no alfred_notion_config.");
    const c: Ctx = { db, owner: JSON.parse(cfgText).owner };
    const share = (await rows(c, "share"))[0]?.value as { token?: string } | undefined;
    if (!sameToken(req.method === "POST" ? body.k : url.searchParams.get("k"), share?.token)) {
      throw new HttpError(403, "This link has been switched off. Ask the host for the new one.");
    }

    if (req.method === "GET") {
      const all = [...(await rows(c, "records/%")), ...(await rows(c, "requests/%"))];
      return json({ records: crateFor(all), requested: requestedIds(all) });
    }
    if (req.method === "POST") {
      const all = [...(await rows(c, "records/%")), ...(await rows(c, "requests/%"))];
      let row;
      try { row = requestFrom(body, all, { now: new Date().toISOString(), newId: () => "q" + Date.now().toString(36) + crypto.randomUUID().slice(0, 4) }); }
      catch (e) { throw new HttpError(400, (e as Error).message); }
      if (row) {
        const { error } = await db.from("app_data").insert({ user_id: c.owner, app: "reading", key: row.key, value: row.value, deleted: false });
        if (error) throw error;
      }
      return json({ ok: true });
    }
    throw new HttpError(405, "Not here.");
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    return json({ error: status === 500 ? "Something went wrong. Try again in a moment." : (e as Error).message }, status);
  }
});
