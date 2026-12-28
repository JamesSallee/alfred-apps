// Home Projects' one way into the Study (28 Dec 2026). Home Projects (part of salluebs.com, a separate project) has a
// "Find a time" button on James's house tasks; pressing it POSTs here, and the task lands in the Errand Book for Alfred
// to size and slot on Sunday. Reads and writes app "todo", keys "tasks/home-<Home Projects id>" only, and only rows
// that carry source "home-projects" and its own homeTask id. It also takes Home Projects' short copy of the whole house
// list (nightly and on Sunday afternoons) and writes it, whole, to app "alfred", key "house", for Alfred's Sunday plan.
// It can't reach any other errand, room or key: it has no general key, only this function's secret.
//
// POST {
//   add?:   [{ id, title, notes?, link?, size?, priority?, due?, planFor?, for? }],   at most 50
//   close?: [{ id, how: "done" | "remove" }],                                         at most 50
//   read?:  [id]                                                                       at most 200
//   list?:  [{ id, title, status?, due?, target?, safety?, for?, every?: { n, unit } }] at most 1000; the whole list
// }
//   header x-home-key: the secret HOME_PROJECTS_KEY (Supabase -> Edge Functions -> Secrets), shared only with Home Projects.
// Each task is checked by ./shape.js. A task already open in the Errand Book is left exactly as James has it (a second
// press changes nothing); one that is done or removed is added afresh. Closing never touches booked or calEvent, so a
// calendar block already made stays; a task James made repeat is left for him to tick. Rows are never deleted.
// `list` replaces alfred/house entirely; an empty list (or one with nothing usable) is refused, so a bad send can't wipe it.
// Reply: { added: [id], kept: [id], closed: [id], skipped: [{ id, why }], listed?: n, tasks: { <id>: { state, status, booked, doneAt } } }
//   tasks holds every id sent in add, close or read; state is waiting | booked | done | removed | missing.
// Owner comes from the vault (alfred_notion_config), as in wufr-sync.
// Deploy with verify_jwt off (it checks its own secret): supabase functions deploy home-projects --no-verify-jwt

import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { cleanTask, keyFor, ours, isOpen, readBack, closeRow, cleanList, HOUSE_KEY } from "./shape.js";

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
const list = (v: unknown, max: number, what: string) => {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new HttpError(400, `${what} must be a list.`);
  if (v.length > max) throw new HttpError(400, `At most ${max} in ${what}.`);
  return v;
};
const idOf = (v: unknown) => String(v ?? "").trim().slice(0, 64);

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") throw new HttpError(405, "POST only.");
    if (!same(req.headers.get("x-home-key") || "", env("HOME_PROJECTS_KEY"))) throw new HttpError(401, "Wrong key.");
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") throw new HttpError(400, "Send { add?, close?, read?, list? }.");
    const adds = list(body.add, 50, "add"), closes = list(body.close, 50, "close"), reads = list(body.read, 200, "read");
    const house = body.list === undefined ? null : list(body.list, 1000, "list");

    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
    const { data: cfgText, error: cfgErr } = await db.rpc("alfred_notion_config");
    if (cfgErr || !cfgText) throw new HttpError(500, "The vault has no alfred_notion_config.");
    const owner = JSON.parse(cfgText).owner;
    const todo = () => db.from("app_data").select("key,value,deleted,updated_at").eq("user_id", owner).eq("app", "todo");
    const get = async (hid: string) => {
      const { data, error } = await todo().eq("key", keyFor(hid)).maybeSingle();
      if (error) throw error;
      return data;
    };

    const now = new Date();
    const out = { added: [] as string[], kept: [] as string[], closed: [] as string[], skipped: [] as { id: string; why: string }[] };
    const seen = new Set<string>();
    let listed: number | undefined;

    if (house) {
      const { value, skipped } = cleanList(house, now);
      if (!value.projects.length) throw new HttpError(400, "The list came through empty, so the last one is kept.");
      const { error } = await db.from("app_data")
        .upsert({ user_id: owner, app: "alfred", key: HOUSE_KEY, value, deleted: false }, { onConflict: "user_id,app,key" });
      if (error) throw error;
      listed = value.projects.length;
      for (const s of skipped) out.skipped.push({ id: "list:" + s.id, why: s.why });
    }

    for (const x of adds) {
      const hid = idOf(x?.id);
      try {
        const t = cleanTask(x, now);
        seen.add(hid);
        const row = await get(hid);
        if (row && !ours(row.value, hid)) throw new Error("That Errand Book row isn't Home Projects'.");
        if (isOpen(row)) { out.kept.push(hid); continue; }
        const { error } = await db.from("app_data")
          .upsert({ user_id: owner, app: "todo", key: t.key, value: t.value, deleted: false }, { onConflict: "user_id,app,key" });
        if (error) throw error;
        out.added.push(hid);
      } catch (e) { out.skipped.push({ id: hid || "?", why: (e as Error).message }); }
    }

    for (const c of closes) {
      const hid = idOf(c?.id);
      try {
        seen.add(hid);
        const row = await get(hid);
        if (!row || !ours(row.value, hid)) throw new Error("No such Home Projects task in the Errand Book.");
        const r = closeRow(row, c?.how, now);
        if ("skip" in r) { out.skipped.push({ id: hid, why: r.skip as string }); continue; }
        // Only if nobody changed it since we read it (a tick from the phone can be on its way).
        const { data, error } = await db.from("app_data").update({ value: r.value, deleted: r.deleted })
          .eq("user_id", owner).eq("app", "todo").eq("key", keyFor(hid)).eq("updated_at", row.updated_at).select("key");
        if (error) throw error;
        if (!data?.length) throw new Error("It changed just now; read it and try again.");
        out.closed.push(hid);
      } catch (e) { out.skipped.push({ id: hid || "?", why: (e as Error).message }); }
    }

    for (const r of reads) seen.add(idOf(r));
    const tasks: Record<string, unknown> = {};
    for (const hid of seen) {
      if (!hid) continue;
      const row = await get(hid);
      tasks[hid] = readBack(row && ours(row.value, hid) ? row : null);
    }
    return json({ ...out, ...(listed === undefined ? {} : { listed }), tasks });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error("[home-projects]", e);
    return json({ error: (e as Error).message || "Something went wrong." }, status);
  }
});
