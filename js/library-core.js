// The Library: the books James owns, kept in the Reading Room's store. Rules only; js/library-room.js draws it.
//
// Store "reading":
//   books/<id>  { title, authors: [..], isbn (13 digits, or "" when unknown), year, cover (picture address),
//                 forms: { paper?: { where: "Office", spot? }, kindle?: { asin? }, nas?: { calibreId? } },
//                 lent: { to, at (YYYY-MM-DD), askedAt? } | null, lends: [{ to, at, back }],
//                 note ("What I took from it"), readAt?, addedAt, source: scan | search | hand | photo | kindle | nas }
//   goodreads   { importedAt, books: [{ gid, title, author, isbn, shelf: to-read | currently-reading | read,
//                 rating, dateRead, dateAdded }] }   from Goodreads' library export (My Books › Import and export).
//   nas-books   { syncedAt, base, books: [{ cid, title, authors, isbn, year }] }  the ebooks in Calibre-Web on the NAS,
//               sent each night by nas/library-sync.sh through supabase/functions/library-nas. Read only here.
//   settings.libby  [{ name, key }]  his Libby cards; key is the library's part of a libbyapp.com/search/<key>/ address.
// Nothing here is a to-do and nothing is scored: no counts of books read, no targets.

export const PLACES = ["Office"];
export const GR_SHELVES = [
  { id: "currently-reading", name: "Reading now" },
  { id: "to-read", name: "Want to read" },
  { id: "read", name: "Read" },
];
export const ASK_AFTER_DAYS = 21; // Alfred asks how the borrower is enjoying it, once, three weeks into a loan

const DAY = 864e5;

/** ISBN-10 or -13 (with hyphens, spaces or Goodreads' ="…" wrapping) → 13 digits, or "" if it isn't one. */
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

/** A title boiled down for matching: no subtitle, no leading article, no punctuation, no case. */
export function titleKey(t) {
  return String(t || "").toLowerCase()
    .replace(/\s*[:(\[].*$/, "")            // "Dune (Dune, #1)" and "Sapiens: A Brief History" → the main title
    .replace(/&/g, "and")
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/^(the|a|an) /, "")
    .replace(/\s+/g, " ").trim();
}
const surname = (a) => String(a || "").trim().split(/\s+/).pop()?.toLowerCase().replace(/[^a-z]/g, "") || "";

/** An index of the books he owns, so anything (a Goodreads want, a gift idea) can ask "do I have this?". */
export function ownedIndex(books) {
  const byIsbn = new Map(), byTitle = new Map();
  for (const b of books) {
    if (b.isbn) byIsbn.set(b.isbn, b);
    const k = titleKey(b.title);
    if (k) (byTitle.get(k) || byTitle.set(k, []).get(k)).push(b);
  }
  return {
    /** The owned book that matches, or null. A title alone matches when it's unambiguous or the author agrees. */
    find({ isbn, title, author } = {}) {
      const i = isbn13(isbn);
      if (i && byIsbn.has(i)) return byIsbn.get(i);
      const same = byTitle.get(titleKey(title)) || [];
      if (!same.length) return null;
      const s = surname(author);
      if (s) return same.find((b) => (b.authors || []).some((a) => surname(a) === s)) || null;
      return same.length === 1 ? same[0] : null;
    },
  };
}

/** A wish or gift idea's title often carries more ("Dune by Frank Herbert, hardback"): pull out the book and author. */
export function guessTitleAuthor(text) {
  const s = String(text || "").replace(/\s*[,–—-]\s*(hardback|hardcover|paperback|signed|first edition).*$/i, "").trim();
  const m = /^(.+?)\s+by\s+(.+)$/i.exec(s);
  return m ? { title: m[1].replace(/^["“']|["”']$/g, ""), author: m[2] } : { title: s, author: "" };
}

// ---------- Goodreads export ----------

/** RFC 4180-ish CSV: quoted fields, doubled quotes, newlines inside quotes. */
export function parseCsv(text) {
  const rows = []; let row = [], f = "", q = false;
  const s = String(text || "").replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(f); rows.push(row); row = []; f = "";
    } else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.filter((r) => r.some((x) => x !== ""));
}

const grDate = (d) => (String(d || "").trim().replace(/\//g, "-").slice(0, 10) || "");

/** Goodreads' "goodreads_library_export.csv" → the three shelves. Custom shelves are kept by their exclusive shelf. */
export function fromGoodreadsCsv(text) {
  const [head, ...rows] = parseCsv(text);
  if (!head) throw new Error("That file is empty.");
  const col = (name) => head.findIndex((h) => h.trim().toLowerCase() === name);
  const c = { gid: col("book id"), title: col("title"), author: col("author"), isbn: col("isbn"), isbn13: col("isbn13"),
    shelf: col("exclusive shelf"), rating: col("my rating"), read: col("date read"), added: col("date added") };
  if (c.title < 0 || c.shelf < 0) throw new Error("That doesn't look like a Goodreads library export.");
  const keep = new Set(GR_SHELVES.map((s) => s.id));
  return rows.map((r) => ({
    gid: (r[c.gid] || "").trim(), title: (r[c.title] || "").trim(), author: (r[c.author] || "").trim(),
    isbn: isbn13(r[c.isbn13]) || isbn13(r[c.isbn]), shelf: (r[c.shelf] || "").trim(),
    rating: Number(r[c.rating]) || 0, dateRead: grDate(r[c.read]), dateAdded: grDate(r[c.added]),
  })).filter((b) => b.title && keep.has(b.shelf));
}

// ---------- Looking books up ----------

export const olCover = (id, size = "M") => (id ? `https://covers.openlibrary.org/b/id/${id}-${size}.jpg` : "");
export const isbnCover = (isbn) => (isbn ? `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false` : "");
const yearOf = (s) => (/(\d{4})/.exec(String(s || "")) || [])[1] || "";

/** Open Library's books API (jscmd=data) for one ISBN → a book, or null. */
export function fromOpenLibraryData(json, isbn) {
  const d = json?.[`ISBN:${isbn}`];
  if (!d?.title) return null;
  return { title: d.subtitle && d.title.length < 4 ? `${d.title}: ${d.subtitle}` : d.title,
    authors: (d.authors || []).map((a) => a.name).filter(Boolean), isbn: isbn13(isbn), year: yearOf(d.publish_date),
    cover: d.cover?.medium || "" };
}

/** Open Library search results → candidates to pick from. */
export function fromOpenLibrarySearch(json) {
  return (json?.docs || []).filter((d) => d.title).map((d) => ({
    title: d.title, authors: d.author_name || [], year: d.first_publish_year ? String(d.first_publish_year) : "",
    isbn: (d.isbn || []).map(isbn13).find(Boolean) || "", cover: olCover(d.cover_i),
  }));
}

/** Google Books volumes → candidates (the fallback when Open Library doesn't know a barcode). */
export function fromGoogleBooks(json) {
  return (json?.items || []).map((v) => v.volumeInfo || {}).filter((v) => v.title).map((v) => ({
    title: v.subtitle && v.title.length < 4 ? `${v.title}: ${v.subtitle}` : v.title, authors: v.authors || [],
    year: yearOf(v.publishedDate),
    isbn: (v.industryIdentifiers || []).map((x) => isbn13(x.identifier)).find(Boolean) || "",
    cover: (v.imageLinks?.thumbnail || "").replace(/^http:/, "https:"),
  }));
}

// ---------- Read-it links ----------

/** The key from a Libby address he pastes (libbyapp.com/search/<key>/… or libbyapp.com/library/<key>). */
export function libbyKey(text) {
  const m = /libbyapp\.com\/(?:search|library)\/([a-z0-9-]+)/i.exec(String(text || ""));
  return m ? m[1].toLowerCase() : /^[a-z0-9-]{2,40}$/i.test(String(text || "").trim()) ? String(text).trim().toLowerCase() : "";
}
export const libbyUrl = (key, b) =>
  `https://libbyapp.com/search/${encodeURIComponent(key)}/search/query-${encodeURIComponent([b.title, (b.authors || [])[0]].filter(Boolean).join(" "))}/page-1`;
export const goodreadsUrl = (b) => (b.gid ? `https://www.goodreads.com/book/show/${encodeURIComponent(b.gid)}`
  : `https://www.goodreads.com/search?q=${encodeURIComponent(b.isbn || [b.title, (b.authors || [])[0]].filter(Boolean).join(" "))}`);
export const kindleUrl = (b) => (b.forms?.kindle?.asin ? `https://read.amazon.com/?asin=${encodeURIComponent(b.forms.kindle.asin)}` : "https://read.amazon.com/kindle-library");

// ---------- Lending ----------

/** Loans three weeks old that Alfred hasn't asked about yet (the morning note's one quiet line). */
export function loansToAskAbout(books, today) {
  const t = Date.parse(today + "T12:00:00");
  return books.filter((b) => b.lent?.to && b.lent.at && !b.lent.askedAt && (t - Date.parse(b.lent.at + "T12:00:00")) / DAY >= ASK_AFTER_DAYS);
}
export const lend = (b, to, at) => ({ ...b, lent: { to: String(to).trim(), at } });
export const giveBack = (b, at) => (b.lent ? { ...b, lent: null, lends: [...(b.lends || []), { to: b.lent.to, at: b.lent.at, back: at }] } : b);

// ---------- The NAS ----------

/**
 * Owned books plus the NAS's ebooks, as one list. A NAS ebook joins the book it matches (its cid saved on the book,
 * else ISBN, else title and author) as a second form; the rest stand as NAS-only books with id "nas-<cid>",
 * `virtual` until James saves something on one (a note), which gives it its own books/ row.
 */
export function withNas(books, nas) {
  const list = (nas?.books || []);
  if (!list.length) return books;
  const out = books.map((b) => ({ ...b }));
  const byCid = new Map(out.filter((b) => b.forms?.nas?.cid).map((b) => [b.forms.nas.cid, b]));
  const idx = ownedIndex(out.filter((b) => !b.forms?.nas));
  for (const n of list) {
    const hit = byCid.get(n.cid) || idx.find({ isbn: n.isbn, title: n.title, author: n.authors?.[0] });
    if (hit) { hit.forms = { ...hit.forms, nas: { ...(hit.forms?.nas || {}), cid: n.cid } }; continue; }
    out.push({ id: "nas-" + n.cid, title: n.title, authors: n.authors || [], isbn: n.isbn || "", year: n.year || "", cover: "",
      forms: { nas: { cid: n.cid } }, lent: null, lends: [], note: "", source: "nas", virtual: true });
  }
  return out;
}
export const nasUrl = (base, b) => (base && b.forms?.nas?.cid ? `${base}/book/${b.forms.nas.cid}` : "");

// ---------- Shelving ----------

/** The bookcases, in order. A book with more than one form shows on each of its cases. */
export const CASES = [
  { id: "paper", name: "Office", sub: "the books on your shelves", has: (b) => !!b.forms?.paper },
  { id: "nas", name: "On the NAS", sub: "ebooks in Calibre", has: (b) => !!b.forms?.nas },
  { id: "kindle", name: "Kindle", sub: "bought from Amazon", has: (b) => !!b.forms?.kindle },
];

export function sortBooks(list, by = "author") {
  const a = (b) => surname((b.authors || [])[0]) + " " + titleKey(b.title);
  const f = { author: (x, y) => a(x).localeCompare(a(y)), title: (x, y) => titleKey(x.title).localeCompare(titleKey(y.title)),
    new: (x, y) => String(y.addedAt || "").localeCompare(String(x.addedAt || "")) }[by] || (() => 0);
  return [...list].sort(f);
}

export function matchesQuery(b, q) {
  const s = String(q || "").trim().toLowerCase();
  if (!s) return true;
  return [b.title, ...(b.authors || []), b.isbn, b.lent?.to].some((x) => String(x || "").toLowerCase().includes(s));
}

/** A steady spine colour for a book, from its title (cloth bindings: oxblood, green, navy, ochre, plum, slate). */
const CLOTH = ["#7a2e2e", "#2f5d46", "#2b3f63", "#a0742a", "#5b3557", "#4a5560", "#6b4224", "#3f5a5a"];
export function clothOf(title) {
  let h = 0;
  for (const ch of String(title || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return CLOTH[h % CLOTH.length];
}
