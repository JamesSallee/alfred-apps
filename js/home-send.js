// "Move to Home Projects" in the Errand Book (28 Dec 2026). The page only marks an errand with `sendHome`; Home
// Projects (salluebs.com, outside the Study) collects marked errands every five minutes through
// supabase/functions/home-projects ({"incoming":true}) and answers with the item it made, or why it refused. Once it
// answers with an item, the function marks the errand deleted with `movedTo` { item, link, at }. Pure functions here;
// the page wires them up. Tests: tests/home-send.test.js.
//
// The button stays hidden until one real test errand has been through (Home Projects asked): settings.homeSend true
// shows it, and so does opening the page with #home-test.

const DONE = /^(done|complete|completed|finished|cancel(l)?ed|dropped)$/i;

/** Whether the menu should offer the move at all. */
export const homeSendOn = (settings, hash = "") => settings?.homeSend === true || /home-test/.test(hash);

/** Whether this errand can go: open, James's (a Maggie chore never), not from Home Projects, not already sent. */
export function canSend(x, owner = null) {
  if (!x || x.status === "done" || x.movedTo || x.sendHome) return false;
  if (x.source === "home-projects") return false;
  return owner !== "maggie";
}

/** The unfinished projects from Home Projects' last house list (alfred/house), by title. Upkeep is never a target. */
export function projectChoices(house) {
  const list = Array.isArray(house?.projects) ? house.projects : [];
  return list.filter((p) => typeof p?.id === "string" && p.id.startsWith("project-") && p.title && !DONE.test(String(p.status || "").trim()))
    .sort((a, b) => a.title.localeCompare(b.title));
}

/** Where a repeating errand goes: upkeep, with its repeat and next date. Null for one that doesn't repeat. */
export function upkeepTo(x) {
  const n = Number(x?.repeats?.n), unit = x?.repeats?.unit;
  if (!Number.isInteger(n) || n < 1 || !["week", "month", "year"].includes(unit)) return null;
  const next = x.due || (/^\d{4}-\d{2}-\d{2}$/.test(x.planFor || "") ? x.planFor : /^\d{4}-\d{2}$/.test(x.planFor || "") ? x.planFor + "-01" : null);
  return { upkeep: { n, unit, next } };
}

/** The errand marked to go. `to` is { project: id } | { newProject: true } | { upkeep: { n, unit, next } }. */
export const markSend = (x, to, at = new Date().toISOString()) => ({ ...x, sendHome: { to, at } });

/** Undo, or "keep it here" after a refusal: the mark comes off and the errand is as it was. */
export function unmark(x) { const { sendHome, ...rest } = x; return rest; }

/** "sending", "collected", "refused" or null. */
export const sendState = (x) => !x?.sendHome ? null : x.sendHome.refused ? "refused" : x.sendHome.collected ? "collected" : "sending";

/** Moved errands the page hasn't announced yet: deleted rows carrying movedTo since `since` (ISO), newest first. */
export function newlyMoved(rows, seen, since = "") {
  return Object.entries(rows || {})
    .filter(([k, r]) => k.startsWith("tasks/") && r?.deleted && r.value?.movedTo?.item && !seen.has(k) && String(r.value.movedTo.at || "") >= since)
    .map(([k, r]) => ({ key: k, title: r.value.title, ...r.value.movedTo }))
    .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
}
