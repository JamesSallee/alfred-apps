// The Address Book (a section of the Reading Room): who James has been in touch with.
// Names, routes and counts only. No message text is ever stored or shown, and no phone numbers.
// Pure functions only, so tests can run them without a browser.
//
// Store "people" (owner only; never shared with the household):
//   days/<YYYY-MM-DD>      live, from the phone via supabase/functions/people-log:
//                          { "<raw name>": { whatsapp, sms, instagram, group, calls, callSecs, missed, last: "HH:MM" } }
//   instagram/<YYYY-MM>    from the Instagram import, replaced whole on every import (so re-importing never double counts):
//                          { "<raw name>": { "<YYYY-MM-DD>": { dm, group } } }
//   import/texts/<YYYY-MM>, import/whatsapp/<chat>
//                          from Import texts (SMS Backup & Restore) and Import WhatsApp chat, replaced whole each time:
//                          { "<raw name>": { "<YYYY-MM-DD>": { sms | whatsapp | group: n } } }
//   mailcal/<YYYY-MM-DD>   from Alfred's weekly Gmail and calendar count, replaced whole: { "<raw name>": { email, calendar } }
//   persons/<id>           { name, status: "person" | "business" | "ignore", aliases: [raw names], notes: [{ id, text, at, done }], added }
//   settings               { exclude: ["Maggie"] }   never logged at all (set by Alfred; the page only reads it)
//   importinfo             { instagramAt, textsAt, whatsappAt, whatsappMe }  when each import last ran
import { addDays, daysBetween } from "./dates.js";

export const ROUTE_LABEL = {
  whatsapp: "WhatsApp", sms: "Text", group: "Group chat", calls: "Call", missed: "Missed call",
  email: "Email", calendar: "Met", instagram: "Instagram", messenger: "Messenger", dm: "Instagram (import)", igroup: "Instagram group",
};
const COUNTED = Object.keys(ROUTE_LABEL);
export const STATUS_LABEL = { person: "Person", business: "Business", ignore: "Ignored" };

const norm = (s) => String(s ?? "").trim().toLowerCase();

/**
 * Every touch in the store, as [{ raw, day, route, n }].
 * Imports (Instagram, texts, WhatsApp chats) fill in the past: a day the phone already logged for that name
 * is left to the phone, so the two never double count.
 */
export function touches(store) {
  const out = [];
  const live = new Set();
  const push = (raw, day, route, n) => { if (n > 0 && COUNTED.includes(route)) out.push({ raw, day, route, n }); };
  for (const { key, value } of store.list("days/")) {
    const day = key.slice(5);
    for (const [raw, r] of Object.entries(value || {})) {
      live.add(norm(raw) + "|" + day);
      for (const route of COUNTED) push(raw, day, route, Number(r?.[route]) || 0);
    }
  }
  for (const { key, value } of store.list("mailcal/")) {
    const day = key.slice(8);
    for (const [raw, r] of Object.entries(value || {})) { push(raw, day, "email", Number(r?.email) || 0); push(raw, day, "calendar", Number(r?.calendar) || 0); }
  }
  const imported = (raw, day) => !live.has(norm(raw) + "|" + day);
  for (const { value } of store.list("instagram/")) {
    for (const [raw, days] of Object.entries(value || {})) for (const [day, r] of Object.entries(days || {})) {
      if (!imported(raw, day)) continue;
      push(raw, day, "dm", Number(r?.dm) || 0); push(raw, day, "igroup", Number(r?.group) || 0);
    }
  }
  for (const { value } of store.list("import/")) {
    for (const [raw, days] of Object.entries(value || {})) for (const [day, r] of Object.entries(days || {})) {
      if (!imported(raw, day)) continue;
      for (const [route, n] of Object.entries(r || {})) push(raw, day, route, Number(n) || 0);
    }
  }
  return out;
}

/** The persons, and a lookup from any raw name (their name or an alias) to the person. */
export function personsOf(store) {
  const list = store.list("persons/").map(({ key, value }) => ({ id: key.slice(8), ...value }));
  const byRaw = new Map();
  for (const p of list) for (const n of [p.name, ...(p.aliases || [])]) if (n) byRaw.set(norm(n), p);
  return { list, byRaw };
}

const sumRoutes = (ts) => ts.reduce((a, t) => ({ ...a, [t.route]: (a[t.route] || 0) + t.n }), {});
const lastOf = (ts) => ts.reduce((a, t) => (!a || t.day > a.day ? t : a), null);

/**
 * What the section shows.
 *   fresh   raw names not yet sorted: { raw, first, last, routes, n30 }, most recent first
 *   people  persons marked "person": { id, name, last, lastRoute, ago, n30, routes30, open, notes }, most recent first
 *   aside   businesses and ignored: { id, name, status }
 */
export function bookView(store, today) {
  const { list, byRaw } = personsOf(store);
  const exclude = new Set(((store.get("settings") || {}).exclude || []).map(norm));
  const since = addDays(today, -29);
  const freshMap = new Map(), personTs = new Map();
  for (const t of touches(store)) {
    if (exclude.has(norm(t.raw))) continue;
    const p = byRaw.get(norm(t.raw));
    if (p) { if (!personTs.has(p.id)) personTs.set(p.id, []); personTs.get(p.id).push(t); continue; }
    if (!freshMap.has(t.raw)) freshMap.set(t.raw, []);
    freshMap.get(t.raw).push(t);
  }
  const fresh = [...freshMap].map(([raw, ts]) => ({
    raw,
    first: ts.reduce((a, t) => (t.day < a ? t.day : a), ts[0].day),
    last: lastOf(ts).day,
    routes: sumRoutes(ts),
    n30: ts.filter((t) => t.day >= since).reduce((a, t) => a + t.n, 0),
  })).sort((a, z) => z.last.localeCompare(a.last) || a.raw.localeCompare(z.raw));
  const people = list.filter((p) => (p.status || "person") === "person").map((p) => {
    const ts = personTs.get(p.id) || [];
    const l = lastOf(ts);
    const recent = ts.filter((t) => t.day >= since);
    const notes = p.notes || [];
    return {
      id: p.id, name: p.name, aliases: p.aliases || [], notes,
      open: notes.filter((n) => !n.done).length,
      last: l?.day || null, lastRoute: l?.route || null, ago: l ? daysBetween(l.day, today) : null,
      n30: recent.reduce((a, t) => a + t.n, 0), routes30: sumRoutes(recent),
    };
  }).sort((a, z) => (z.last || "").localeCompare(a.last || "") || a.name.localeCompare(z.name));
  const aside = list.filter((p) => p.status === "business" || p.status === "ignore")
    .map((p) => ({ id: p.id, name: p.name, status: p.status })).sort((a, z) => a.name.localeCompare(z.name));
  return { fresh, people, aside };
}

/** "today", "yesterday", "3 days ago", "5 weeks ago". */
export function agoText(n) {
  if (n == null) return "not yet";
  if (n <= 0) return "today";
  if (n === 1) return "yesterday";
  if (n < 14) return `${n} days ago`;
  if (n < 60) return `${Math.round(n / 7)} weeks ago`;
  return `${Math.round(n / 30)} months ago`;
}

/** "WhatsApp 3 · Text 1", biggest first. */
export const routesText = (routes) => Object.entries(routes || {}).filter(([, n]) => n > 0)
  .sort((a, z) => z[1] - a[1]).map(([r, n]) => `${ROUTE_LABEL[r] || r} ${n}`).join(" · ");

/**
 * Removes a name from every logged record (for "Business": its past entries are wiped).
 * Returns the [key, newValue] pairs to write; a record left empty comes back as null (remove it).
 */
export function wipeName(store, names) {
  const drop = new Set(names.map(norm));
  const out = [];
  for (const prefix of ["days/", "mailcal/", "instagram/", "import/"]) {
    for (const { key, value } of store.list(prefix)) {
      const keep = Object.fromEntries(Object.entries(value || {}).filter(([raw]) => !drop.has(norm(raw))));
      if (Object.keys(keep).length !== Object.keys(value || {}).length) out.push([key, Object.keys(keep).length ? keep : null]);
    }
  }
  return out;
}
