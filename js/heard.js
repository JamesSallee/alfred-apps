// "Heard from your watch" in the Study (index.html): what James said to Alfred from his wrist, what each part became,
// and Undo. The words arrive through supabase/functions/alfred-heard as `alfred` heard/<id>; Alfred files them and adds
// `reply` and `items`. Pure functions over stores, checked in tests/heard.test.js; the page only draws.
//
// Each item says how to take itself back, in `undo`: a list of small steps, undone last first. A step touches only what
// Alfred added, so anything James changed since in the same row stays as he left it:
//   { do: "row", app, key }                    he made this row: remove it
//   { do: "entry", app, key, list, id }        he added { id } to a list in the row (a food log entry)
//   { do: "value", app, key, list, value }     he added a plain value to a list in the row (a day in a piece's wears)
//   { do: "field", app, key, path: [..], now, was? }  he set a field to `now`; put `was` back (no `was` = there was none)

import { esc, sameData } from "./ui.js";
import { ymd } from "./dates.js";

export const DAY_MS = 864e5;
/** How long before James is offered the Errand Book instead: Alfred usually answers within a minute. */
export const SLOW_MS = 5 * 60e3;
const STUCK_MS = 20 * 60e3; // claimed by Alfred but never finished

/** The rooms an undo may touch. Anything else in a row is ignored, whatever it says. */
export const UNDO_APPS = new Set(["ledger", "training", "larder", "todo", "desk", "wardrobe", "reading", "clubhouse", "garage"]);

/** Sentences, newest first: [{ id, ...row }]. */
export const heardList = (alfred) => alfred.list("heard/").filter((x) => x.value?.text)
  .map(({ key, value }) => ({ id: key.slice(6), ...value })).sort((a, b) => String(b.at).localeCompare(String(a.at)));

/** Whether a sentence has waited long enough to offer the Errand Book instead. */
export function isStuck(h, now = Date.now()) {
  const age = now - new Date(h.at).getTime();
  return h.status === "waiting" ? age > SLOW_MS || (!!h.trouble && age > 0) : h.status === "filing" ? age > STUCK_MS : false;
}

const clone = (v) => JSON.parse(JSON.stringify(v));

/** One step taken back. Returns "done", "gone" (nothing left to take back) or "changed" (James has changed it since). */
function undoStep(s, storeOf) {
  if (!UNDO_APPS.has(s?.app) || !s.key) return "changed";
  const store = storeOf(s.app), row = store.get(s.key);
  if (row == null) return "gone";
  if (s.do === "row") { store.remove(s.key); return "done"; }
  const next = clone(row);
  if (s.do === "entry" || s.do === "value") {
    const list = next[s.list];
    if (!Array.isArray(list)) return "gone";
    const at = s.do === "entry" ? list.findIndex((x) => x?.id != null && x.id === s.id) : list.lastIndexOf(s.value);
    if (at < 0) return "gone";
    list.splice(at, 1);
    // An empty food day is no row at all, as the Training Room leaves it: "not logged", never zero.
    if (!list.length && s.app === "training" && s.key.startsWith("food/")) store.remove(s.key); else store.set(s.key, next);
    return "done";
  }
  if (s.do === "field" && Array.isArray(s.path) && s.path.length && !s.path.some((p) => p === "__proto__" || p === "constructor" || p === "prototype")) {
    let o = next;
    for (const p of s.path.slice(0, -1)) { o = o?.[p]; if (o == null || typeof o !== "object") return "gone"; }
    const last = s.path.at(-1);
    if (!(last in o)) return "gone";
    if (!sameData(o[last], s.now)) return "changed";
    if ("was" in s) o[last] = s.was; else delete o[last];
    store.set(s.key, next);
    return "done";
  }
  return "changed";
}

/** Take back one item of a sentence and mark it. Returns what to say. `storeOf(app)` opens a synced store. */
export function undoItem(alfred, storeOf, id, i, now = new Date()) {
  const row = alfred.get("heard/" + id), item = row?.items?.[i];
  if (!item || item.undone || !item.undo?.length) return "There's nothing to undo there.";
  const got = item.undo.slice().reverse().map((s) => undoStep(s, storeOf));
  const said = got.includes("changed") ? "You've changed that since, so I left your version alone."
    : got.includes("done") ? "Undone." : "That was already gone.";
  alfred.set("heard/" + id, { ...row, items: row.items.map((x, n) => (n === i ? { ...x, undone: now.toISOString(), said } : x)) });
  return said;
}

/** With no Alfred to ask: put the sentence in the Errand Book word for word, as a voice errand always was. */
export function toErrandBook(alfred, todo, id, { now = new Date(), newId = () => crypto.randomUUID() } = {}) {
  const row = alfred.get("heard/" + id);
  if (!row || !isStuck(row, now.getTime())) return false;
  const tid = newId(), title = row.text.charAt(0).toUpperCase() + row.text.slice(1);
  todo.set("tasks/" + tid, { id: tid, title, area: "", priority: "Normal", status: "todo", triage: true, wantsSlot: true, source: "watch", created: now.toISOString() });
  const { trouble, ...rest } = row;
  alfred.set("heard/" + id, { ...rest, status: "filed", filedAt: now.toISOString(), reply: "It's in the Errand Book, word for word.",
    items: [{ room: "Errand Book", what: title, undo: [{ do: "row", app: "todo", key: "tasks/" + tid }] }] });
  return true;
}

// ---------- pairing ----------
// The watch makes its own token and keeps it. James opens "Pair a watch" here, the watch leaves the token's hash, and
// he says yes if both show the same six characters.

export const PAIR_MS = 10 * 60e3;
export const pairCode = (hash) => /^[0-9a-f]{64}$/.test(hash || "") ? `${hash.slice(0, 3)} ${hash.slice(3, 6)}`.toUpperCase() : "";
export const openPairing = (alfred, now = Date.now()) => alfred.set("watch/pairing", { until: new Date(now + PAIR_MS).toISOString() });
export const closePairing = (alfred) => alfred.remove("watch/pairing");
/** Say yes to the watch showing `code`. False if another watch's hash has arrived since the code was drawn. */
export function confirmPairing(alfred, code, now = new Date()) {
  const p = alfred.get("watch/pairing");
  if (!p?.hash || !(new Date(p.until) > now) || pairCode(p.hash) !== code) return false;
  alfred.set("watch/app", { hash: p.hash, created: ymd(now) });
  alfred.remove("watch/pairing");
  return true;
}

// ---------- drawing ----------

const time = (iso) => { const d = new Date(iso); return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${d.getHours() < 12 ? "am" : "pm"}`; };
const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });

/** One sentence: his words, what each part became, and Undo. */
export function heardHtml(h, now = new Date()) {
  const when = ymd(new Date(h.at)) === ymd(now) ? time(h.at) : `${DAY.format(new Date(h.at))}, ${time(h.at)}`;
  let body = "";
  if (h.status === "filed") {
    const items = (h.items || []).map((it, i) => `<li${it.undone ? ' class="off"' : ""}><span><b>${esc(it.room)}</b> ${esc(it.what)}${it.undone ? `<small>${esc(it.said || "Undone.")}</small>` : ""}</span>${
      !it.undone && it.undo?.length ? `<button type="button" class="h-btn" data-undo="${i}" aria-label="Undo: ${esc(it.what)}">Undo</button>` : ""}</li>`).join("");
    body = items ? `<ul>${items}</ul>` : "";
    if (h.reply && (!items || h.say)) body = `<p class="h-say voice">${esc(h.reply)}</p>` + body;
  } else if (isStuck(h, now.getTime())) {
    body = `<p class="h-say voice">I haven't got to this one. It's safe here.</p><button type="button" class="h-btn" data-errand>Put it in the Errand Book</button>`;
  } else body = `<p class="h-say voice">Filing it now.</p>`;
  return `<article class="heard-one" data-id="${esc(h.id)}"><p class="h-words"><q>${esc(h.text)}</q><small>${esc(when)}</small></p>${body}</article>`;
}
