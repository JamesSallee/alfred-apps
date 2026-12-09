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

/** document.getElementById, for pages that write $("id"). */
export const byId = (id) => document.getElementById(id);

/** document.querySelector, for pages that write $("#id") or $(".class"). */
export const qs = (s) => document.querySelector(s);
