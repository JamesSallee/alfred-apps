// Pure helpers for library-nas: cleaning the ebook list Calibre-Web's library sends from the NAS each night.
// Plain JS so `node --test` can check them (tests/library-nas.test.js).

export const MAX_BOOKS = 5000;
const str = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/** ISBN → 13 digits or "" (the same rule as js/library-core.js isbn13). */
export function isbn13(raw) {
  const s = String(raw || "").toUpperCase().replace(/[^0-9X]/g, "");
  if (/^97[89]\d{10}$/.test(s)) return s;
  if (/^\d{9}[\dX]$/.test(s)) {
    const core = "978" + s.slice(0, 9);
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += Number(core[i]) * (i % 2 ? 3 : 1);
    return core + ((10 - (sum % 10)) % 10);
  }
  return "";
}

/**
 * The rows the NAS sends (sqlite's -json output of library-sync.sh's query) → the `nas-books` list.
 * Each row: { cid, title, authors ("A|B"), isbn, year, series, seriesIndex, tags ("A|B"), added (YYYY-MM-DD) }. Calibre's "unknown" year (0101) is dropped; so is anything
 * without an id or a title. Sorted by id so an unchanged library writes an identical row.
 */
export function cleanNasBooks(rows) {
  if (!Array.isArray(rows)) throw new Error("Expected a list of books.");
  if (rows.length > MAX_BOOKS) throw new Error(`Too many books (${rows.length}).`);
  const seen = new Set();
  return rows.map((r) => {
    const cid = Number(r?.cid);
    const year = /^\d{4}$/.test(String(r?.year ?? "")) && Number(r.year) >= 1000 ? String(r.year) : "";
    const authors = String(r?.authors ?? "").split("|").map((a) => str(a, 120)).filter((a) => a && a !== "Unknown");
    const series = str(r?.series, 200);
    const idx = Number(r?.seriesIndex);
    const tags = [...new Set(String(r?.tags ?? "").split("|").map((t) => str(t, 80)).filter(Boolean))].slice(0, 25);
    const added = /^\d{4}-\d{2}-\d{2}$/.test(String(r?.added ?? "")) ? String(r.added) : "";
    return { cid, title: str(r?.title, 300), authors, isbn: isbn13(r?.isbn), year,
      ...(series ? { series, seriesIndex: Number.isFinite(idx) ? idx : null } : {}), ...(tags.length ? { tags } : {}), ...(added ? { added } : {}) };
  }).filter((b) => Number.isInteger(b.cid) && b.cid > 0 && b.title && !seen.has(b.cid) && seen.add(b.cid))
    .sort((a, b) => a.cid - b.cid);
}

/** A web address for the library on the tailnet, if the NAS sends one (http/https only, no credentials). */
export function cleanBase(raw) {
  try {
    const u = new URL(String(raw || ""));
    if (!/^https?:$/.test(u.protocol) || u.username || u.password) return "";
    return u.origin;
  } catch { return ""; }
}
