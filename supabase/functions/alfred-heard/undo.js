// Taking back what Alfred filed from the watch, one small step at a time. Pure and import-free: the Study's page
// (js/heard.js, over its synced stores) and alfred-heard (over the table) both use it, so Undo means the same on both.
//
// A step touches only what Alfred added, so anything James changed since in the same row stays as he left it:
//   { do: "row", app, key }                    he made this row: remove it
//   { do: "entry", app, key, list, id }        he added { id } to a list in the row (a food log entry)
//   { do: "value", app, key, list, value }     he added a plain value to a list in the row (a day in a piece's wears)
//   { do: "field", app, key, path: [..], now, was? }  he set a field to `now`; put `was` back (no `was` = there was none)

/** The rooms an undo may touch. Anything else is ignored, whatever a row says. */
export const UNDO_APPS = new Set(["ledger", "training", "larder", "todo", "desk", "wardrobe", "reading", "clubhouse", "garage"]);

const clone = (v) => JSON.parse(JSON.stringify(v));
const UNSAFE = new Set(["__proto__", "constructor", "prototype"]);

/** Equal whatever order the keys are in: jsonb re-sorts them. */
function same(a, b) {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]));
}

/** Whether a step names somewhere an undo may go. */
export const mayUndo = (s) => UNDO_APPS.has(s?.app) && typeof s.key === "string" && !!s.key;

/**
 * One step against the row it names (null if the row has gone). `did` is "done", "gone" (nothing left to take back) or
 * "changed" (James has changed it since). When done, either `remove` is true or `next` is the row's new value.
 */
export function takeBack(s, row) {
  if (!mayUndo(s)) return { did: "changed" };
  if (row == null) return { did: "gone" };
  if (s.do === "row") return { did: "done", remove: true };
  const next = clone(row);
  if (s.do === "entry" || s.do === "value") {
    const list = next[s.list];
    if (!Array.isArray(list)) return { did: "gone" };
    const at = s.do === "entry" ? list.findIndex((x) => x?.id != null && x.id === s.id) : list.lastIndexOf(s.value);
    if (at < 0) return { did: "gone" };
    list.splice(at, 1);
    // An empty food day is no row at all, as the Training Room leaves it: "not logged", never zero.
    return !list.length && s.app === "training" && s.key.startsWith("food/") ? { did: "done", remove: true } : { did: "done", next };
  }
  if (s.do === "field" && Array.isArray(s.path) && s.path.length && !s.path.some((p) => UNSAFE.has(p))) {
    let o = next;
    for (const p of s.path.slice(0, -1)) { o = o?.[p]; if (o == null || typeof o !== "object") return { did: "gone" }; }
    const last = s.path.at(-1);
    if (!Object.hasOwn(o, last)) return { did: "gone" };
    if (!same(o[last], s.now)) return { did: "changed" };
    if ("was" in s) o[last] = s.was; else delete o[last];
    return { did: "done", next };
  }
  return { did: "changed" };
}

/** What to say about an item once its steps have been tried. */
export const undoSaid = (dids) => dids.includes("changed") ? "You've changed that since, so I left your version alone."
  : dids.includes("done") ? "Undone." : "That was already gone.";

/** The items of a sentence that can still be taken back, by position. `only` narrows it to some of them. */
export const undoable = (row, only) => (row?.status === "filed" ? row.items || [] : [])
  .map((it, i) => (!it?.undone && it?.undo?.length && (!only || only.includes(i)) ? i : -1)).filter((i) => i >= 0);
