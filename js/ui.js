// Small helpers every page used to write out for itself.

/** Escape text for use inside HTML. null and undefined become "". */
export const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** The same data, whatever order the keys are in. The database (jsonb) hands objects back with their keys
 *  re-sorted, so comparing JSON.stringify output would see every saved row as changed and save it again, forever. */
export function sameData(a, b) {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => sameData(x, b[i]));
  const ka = Object.keys(a).filter((k) => a[k] !== undefined), kb = Object.keys(b).filter((k) => b[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && sameData(a[k], b[k]));
}

const kept = new WeakMap(); // store -> Map(key -> { want, t }): the derived rows this page last wrote

/**
 * Keep a row that a page works out from other data (freshness, goal progress, a month's summary, a route) in step,
 * without ever ping-ponging. It is written only when this page's own answer changed: if another device or an older
 * open copy of the page wrote something else, this page doesn't fight it, and no key is written more than once a
 * minute from here. `strip` drops fields that change every time (such as `at`) before comparing.
 * Returns true when it wrote.
 */
export function keepRow(store, key, row, strip = (v) => v, now = Date.now()) {
  let mine = kept.get(store);
  if (!mine) kept.set(store, (mine = new Map()));
  const want = strip(row), last = mine.get(key);
  if (sameData(strip(store.get(key) || {}), want)) { mine.set(key, { want, t: last?.t ?? 0 }); return false; }
  if (last && (sameData(last.want, want) || now - last.t < 60000)) return false;
  mine.set(key, { want, t: now });
  store.set(key, row);
  return true;
}

/** document.getElementById, for pages that write $("id"). */
export const byId = (id) => document.getElementById(id);

/** document.querySelector, for pages that write $("#id") or $(".class"). */
export const qs = (s) => document.querySelector(s);
