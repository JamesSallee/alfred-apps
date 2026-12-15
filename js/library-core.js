// The Library: the books James owns, kept in the Reading Room's store. Rules only; js/library-room.js draws it.
//
// Store "reading":
//   books/<id>  { title, authors: [..], isbn (13 digits, or "" when unknown), year, cover (picture address),
//                 forms: { paper?: { where: "Office", spot? }, kindle?: { asin? }, nas?: { cid } },
//                 lent: { to, at (YYYY-MM-DD), askedAt? } | null, lends: [{ to, at, back }],
//                 note ("What I took from it"), readAt?, addedAt, source: scan | search | hand | photo | kindle | nas }
//   goodreads   { importedAt, books: [{ gid, title, author, isbn, shelf: to-read | currently-reading | read,
//                 rating, dateRead, dateAdded }] }   from Goodreads' library export (My Books › Import and export).
//   nas-books   { syncedAt, base, books: [{ cid, title, authors, isbn, year, series?, seriesIndex?, tags?, added? }] }
//               the ebooks in Calibre-Web on the NAS,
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
    if (hit) {
      hit.forms = { ...hit.forms, nas: { ...(hit.forms?.nas || {}), cid: n.cid } };
      if (!hit.series && n.series) Object.assign(hit, { series: n.series, seriesIndex: n.seriesIndex });
      if (!hit.tags?.length && n.tags?.length) hit.tags = n.tags;
      continue;
    }
    out.push({ id: "nas-" + n.cid, title: n.title, authors: n.authors || [], isbn: n.isbn || "", year: n.year || "", cover: n.isbn ? isbnCover(n.isbn) : "",
      forms: { nas: { cid: n.cid } }, lent: null, lends: [], note: "", source: "nas", virtual: true,
      series: n.series || "", seriesIndex: n.seriesIndex ?? null, tags: n.tags || [], addedAt: n.added || "" });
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

// ---------- Browsing a big case (the NAS holds hundreds) ----------

/** The ways to browse a case in list view. */
export const BROWSE = [
  { id: "all", name: "All" },
  { id: "author", name: "Authors" },
  { id: "series", name: "Series" },
  { id: "genre", name: "Genres" },
  { id: "recent", name: "Recently added" },
  { id: "read", name: "Read" },
];

/**
 * Broad shelves made from Calibre's tags (his library has ~1,800 fine tags, many near-duplicates → a dozen shelves). A book can sit on more
 * than one; a book whose tags match none goes on "Everything else". Order is the order shown.
 */
export const GENRES = [
  { id: "scifi", name: "Science fiction", re: /science fiction|sci-?fi|space opera|cyberpunk|dystopi|time travel|high tech/i },
  { id: "fantasy", name: "Fantasy", re: /fantasy|magic|dragons?|mytholog/i },
  { id: "horror", name: "Horror & the uncanny", re: /horror|ghost|supernatural|vampire|occult/i },
  { id: "crime", name: "Crime & spies", re: /crime|myster|detective|thriller|suspense|noir|espionage|spy|intelligence officers|intrigue/i },
  { id: "classics", name: "Classics", re: /classic/i },
  { id: "young", name: "Children's & YA", re: /juvenile|children|young adult|\bya\b/i },
  { id: "fiction", name: "Other fiction", re: /fiction|novel|literary|short stor|humou?r|satire|romance|adventure|domestic|family life/i },
  { id: "history", name: "History & lives", re: /\bhistory\b|biograph|memoir|autobiograph|military/i },
  { id: "science", name: "Science & nature", re: /(?<!social )\bscience\b(?! fiction)|physics|biology|nature|mathemat|astronom|psychology\b|medic|evolution/i },
  { id: "ideas", name: "Ideas & society", re: /philosoph|politic|social science|sociolog|economic|religio|essays|criticism|journalism|current affairs/i },
  { id: "arts", name: "Arts & music", re: /\bart\b|\barts\b|music|film|design|architect|photograph|poetry|drama|theat/i },
  { id: "practical", name: "How-to & self", re: /self-help|business|cook|food|health|craft|garden|travel|reference|computer|programming/i },
];
export const OTHER_GENRE = { id: "other", name: "Everything else" };

/** The broad shelves a book belongs on, from its tags. "Other fiction" only when no closer fiction shelf fits. */
export function genresOf(b) {
  const tags = (b.tags || []).join(" | ");
  if (!tags) return [OTHER_GENRE.id];
  const hit = GENRES.filter((g) => g.re.test(tags)).map((g) => g.id);
  const fictionish = ["scifi", "fantasy", "horror", "crime", "classics", "young"];
  const out = hit.includes("fiction") && hit.some((g) => fictionish.includes(g)) ? hit.filter((g) => g !== "fiction") : hit;
  return out.length ? out : [OTHER_GENRE.id];
}

const LETTER = (s) => { const c = String(s || "").normalize("NFKD").charAt(0).toUpperCase(); return /[A-Z]/.test(c) ? c : "#"; };
/** "Ursula K. Le Guin" → "Le Guin, Ursula K."-ish key for sorting by surname (keeps particles like Le, de, van). */
export function authorSortKey(name) {
  const parts = String(name || "").trim().split(/\s+/);
  if (parts.length < 2) return (parts[0] || "").toLowerCase();
  let i = parts.length - 1;
  while (i > 1 && /^(le|la|de|du|van|von|der|di|da|del|st\.?)$/i.test(parts[i - 1])) i--;
  return (parts.slice(i).join(" ") + ", " + parts.slice(0, i).join(" ")).toLowerCase();
}
const monthName = (iso) => new Date(String(iso).slice(0, 10) + "T12:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" });

/**
 * A case's books grouped for list view: [{ key, label, letter?, books }]. `isRead(b)` says whether he's read it
 * (a tick in the room, or the Read shelf of his Goodreads export).
 */
export function groupBooks(list, by, isRead = (b) => !!b.readAt) {
  const groups = new Map();
  const put = (key, label, b, extra = {}) => { (groups.get(key) || groups.set(key, { key, label, books: [], ...extra }).get(key)).books.push(b); };
  const byTitle = (x, y) => titleKey(x.title).localeCompare(titleKey(y.title));
  if (by === "author") {
    for (const b of list) {
      const a = (b.authors || [])[0] || "Unknown author";
      const k = authorSortKey(a);
      put(k, a, b, { letter: LETTER(k) });
    }
    return [...groups.values()].sort((x, y) => x.key.localeCompare(y.key)).map((g) => ({ ...g, books: g.books.sort((x, y) => String(x.year || "").localeCompare(String(y.year || "")) || byTitle(x, y)) }));
  }
  if (by === "series") {
    for (const b of list) if (b.series) put(b.series.toLowerCase(), b.series, b, { letter: LETTER(titleKey(b.series)) });
    return [...groups.values()].sort((x, y) => titleKey(x.label).localeCompare(titleKey(y.label)))
      .map((g) => ({ ...g, books: g.books.sort((x, y) => (Number(x.seriesIndex) || 0) - (Number(y.seriesIndex) || 0)) }));
  }
  if (by === "genre") {
    const order = [...GENRES, OTHER_GENRE];
    for (const b of list) for (const id of genresOf(b)) put(id, order.find((g) => g.id === id).name, b);
    return order.map((g) => groups.get(g.id)).filter(Boolean).map((g) => ({ ...g, books: sortBooks(g.books, "author") }));
  }
  if (by === "recent") {
    const dated = list.filter((b) => b.addedAt).sort((x, y) => String(y.addedAt).localeCompare(String(x.addedAt)));
    for (const b of dated) put(String(b.addedAt).slice(0, 7), monthName(b.addedAt), b);
    return [...groups.values()];
  }
  if (by === "read") {
    for (const b of list) if (isRead(b)) put("read", "Read", b);
    for (const b of list) if (!isRead(b)) put("unread", "Not yet", b);
    return ["read", "unread"].map((k) => groups.get(k)).filter(Boolean).map((g) => ({ ...g, books: sortBooks(g.books, "author") }));
  }
  return [{ key: "all", label: "", books: list }];
}

// ---------- Kindle ----------

/**
 * The Kindle list file (made once from his Amazon Kindle library page; JSON) → [{ asin, title, authors, cover }].
 * Accepts { books: [...] } or a bare list. Samples and free books are left out when the file marks them.
 */
export function fromKindleExport(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error("That isn't a Kindle list file."); }
  const rows = Array.isArray(data) ? data : data?.books;
  if (!Array.isArray(rows)) throw new Error("That isn't a Kindle list file.");
  const seen = new Set();
  return rows.map((r) => ({
    asin: String(r?.asin || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10),
    title: String(r?.title || "").replace(/\s+/g, " ").trim().slice(0, 300),
    authors: (Array.isArray(r?.authors) ? r.authors : String(r?.authors || r?.author || "").split(/\s*[;|]\s*|:$/))
      .map((a) => String(a).replace(/:$/, "").replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim()) // "H. G. (Herbert George) Wells" → "H. G. Wells"
      .filter((a, i, all) => a && all.indexOf(a) === i).slice(0, 6), // Amazon often lists the same author twice
    cover: /^https:\/\//.test(r?.cover || "") ? String(r.cover) : "",
    skip: !!(r?.sample || r?.free),
  })).filter((b) => b.title && !b.skip && !(b.asin && seen.has(b.asin)) && (!b.asin || seen.add(b.asin)))
    .map(({ skip, ...b }) => b);
}

/**
 * What loading a Kindle list does to the owned books: a book he already owns (same ASIN, else title and author) gains
 * a Kindle copy; anything else becomes a new Kindle book. Returns { changed: [book], added: [book] }; nothing is removed.
 */
export function mergeKindle(owned, list, { now, newId }) {
  const byAsin = new Map(owned.filter((b) => b.forms?.kindle?.asin).map((b) => [b.forms.kindle.asin, b]));
  const idx = ownedIndex(owned);
  const changed = [], added = [];
  for (const k of list) {
    const hit = (k.asin && byAsin.get(k.asin)) || idx.find({ title: k.title, author: k.authors[0] });
    if (hit) {
      if (hit.forms?.kindle?.asin === k.asin && k.asin) continue;
      changed.push({ ...hit, cover: hit.cover || k.cover, forms: { ...hit.forms, kindle: { asin: k.asin || hit.forms?.kindle?.asin || "" } } });
      continue;
    }
    added.push({ id: newId(), title: k.title, authors: k.authors, isbn: "", year: "", cover: k.cover,
      forms: { kindle: { asin: k.asin } }, lent: null, lends: [], note: "", addedAt: now, source: "kindle" });
  }
  return { changed, added };
}

/** Which copies a book has, as the add sheet's choice: paper | kindle | both. */
export function formsFor(choice, prev = {}) {
  const f = { ...prev };
  if (choice === "paper" || choice === "both") f.paper = prev.paper || { where: PLACES[0] }; else delete f.paper;
  if (choice === "kindle" || choice === "both") f.kindle = prev.kindle || { asin: "" }; else delete f.kindle;
  return f;
}
