// The records in the Library: the rules, kept apart from the drawing so they can be tested under Node.
// A record is `reading` records/<id>: { artist, album, year, genres, status, seenLive, note, price?, addedAt, gotAt?, source }.
// status "own" is in the crate; "need" and "someday" are the two drawers of the record cabinet.

export const STATUS = [
  { id: "own", name: "In the crate" },
  { id: "need", name: "Need", sub: "Next time you're in a record shop" },
  { id: "someday", name: "Someday", sub: "Wanted, no hurry" },
];
export const WANTS = STATUS.filter((s) => s.id !== "own");

/** The same record, however it's typed: no "The", no case, no (Deluxe Edition) or [Remastered], & is "and". */
export function nameKey(s) {
  return String(s || "").toLowerCase()
    .replace(/[([][^)\]]*(deluxe|remaster|edition|expanded|anniversary|reissue|mono|stereo|bonus)[^)\]]*[)\]]/g, "")
    .replace(/&/g, " and ").replace(/^\s*the\s+/, "").replace(/[^a-z0-9]+/g, " ").trim();
}
/** An artist matches in either order ("Bowie, David" is "David Bowie"; "Beatles, The" is "The Beatles"). */
export const artistKey = (a) => nameKey(String(a || "").replace(/,\s*(the|thee|a)\s*$/i, "")).split(" ").filter((w) => w && w !== "and").sort().join(" ");
export const recordKey = (r) => artistKey(r.artist) + "|" + nameKey(r.album);

/** Finds a record already in the room (any status), by artist and album. */
export function recordIndex(list) {
  const map = new Map();
  for (const r of list) if (r && r.album) map.set(recordKey(r), r);
  return { find: (r) => map.get(recordKey(r)) || null };
}

/** "Artist: Album (2017), a note" or "Artist – Album" -> { artist, album, year, note }. With no separator it's all album. */
export function parseWant(text) {
  let t = String(text || "").trim(), note = "";
  const split = t.match(/^(.*?\(\d{4}\))\s*,\s*(.+)$/);
  if (split) { t = split[1]; note = split[2].trim(); }
  let year = "";
  const y = t.match(/\s*\((\d{4})\)\s*$/);
  if (y) { year = y[1]; t = t.slice(0, y.index).trim(); }
  const m = t.match(/^(.+?)\s*(?::\s|\s[–—-]\s)\s*(.+)$/);
  return m ? { artist: m[1].trim(), album: m[2].trim(), year, note } : { artist: "", album: t, year, note };
}

/** Sorting artists as a shop does: "The Beatles" under B. */
export const sortName = (artist) => String(artist || "").replace(/^\s*(the|a)\s+/i, "").trim() || "?";
export function letterOf(artist) {
  const c = sortName(artist).charAt(0).toUpperCase();
  return /[A-Z]/.test(c) ? c : "#";
}

export function sortRecords(list) {
  return [...list].sort((a, b) => sortName(a.artist).localeCompare(sortName(b.artist), "en", { sensitivity: "base" })
    || (+a.year || 9999) - (+b.year || 9999) || String(a.album).localeCompare(String(b.album)));
}

/** The crate's dividers: by letter, by genre (a record with two genres sits under both), or seen live. */
export function groupRecords(list, mode) {
  const sorted = sortRecords(list);
  const groups = new Map();
  const put = (key, label, r) => { if (!groups.has(key)) groups.set(key, { key, label, records: [] }); groups.get(key).records.push(r); };
  for (const r of sorted) {
    if (mode === "genre") (r.genres?.length ? r.genres : ["No genre yet"]).forEach((g) => put(g, g, r));
    else if (mode === "live") put(r.seenLive ? "a" : "b", r.seenLive ? "Seen them live" : "Not yet", r);
    else put(letterOf(r.artist), letterOf(r.artist), r);
  }
  const out = [...groups.values()];
  if (mode === "genre") out.sort((a, b) => (a.key === "No genre yet") - (b.key === "No genre yet") || b.records.length - a.records.length || a.key.localeCompare(b.key));
  else out.sort((a, b) => (a.key === "#") - (b.key === "#") || a.key.localeCompare(b.key));
  return out;
}

export function matchesQuery(r, q) {
  const t = String(q || "").trim().toLowerCase();
  if (!t) return true;
  return [r.artist, r.album, r.year, r.note, ...(r.genres || [])].some((v) => String(v || "").toLowerCase().includes(t));
}

const SLEEVE = ["#7a3b2e", "#2f4f4f", "#4a3f6b", "#8a6a2f", "#2e5a3c", "#6b2f4a", "#3b4f7a", "#5c5348", "#8b4a2b", "#35606b"];
export function sleeveOf(r) {
  let h = 0;
  for (const ch of recordKey(r)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return SLEEVE[h % SLEEVE.length];
}

// ---------- A file of records (his Google Sheet or a Notion export, saved as CSV) ----------
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  const s = String(text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

const yes = (v) => /^(yes|y|true|x|✓|✔|1|__yes__)$/i.test(String(v || "").trim());

/** CSV text -> records ({ artist, album, year, genres, seenLive, note }). Needs an Album (or Title) column and an Artist column. */
export function fromCsv(text) {
  const rows = parseCsv(text);
  if (!rows.length) throw new Error("That file is empty.");
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (...names) => head.findIndex((h) => names.includes(h));
  const ci = { album: col("album", "title", "record", "name"), artist: col("artist", "band", "artist(s)"), year: col("year", "released", "release year"),
    genre: col("genre", "genres", "style"), live: col("seen live", "seen them live", "live"), note: col("notes", "note") };
  if (ci.album < 0 || ci.artist < 0) throw new Error("The file needs an Album column and an Artist column.");
  return rows.slice(1).map((r) => ({
    artist: (r[ci.artist] || "").trim(),
    album: (r[ci.album] || "").trim(),
    year: ci.year >= 0 ? ((r[ci.year] || "").match(/\d{4}/) || [""])[0] : "",
    genres: ci.genre >= 0 ? (r[ci.genre] || "").split(/[,;/]/).map((g) => g.trim()).filter(Boolean) : [],
    seenLive: ci.live >= 0 ? yes(r[ci.live]) : false,
    note: ci.note >= 0 ? (r[ci.note] || "").trim() : "",
  })).filter((r) => r.album);
}

/** Records from a file, merged into the crate: new ones added, ones already there left alone, a wanted one marked got. */
export function mergeFile(existing, incoming, { now, newId }) {
  const idx = recordIndex(existing), seen = new Set();
  const added = [], got = [];
  let same = 0;
  for (const r of incoming) {
    const k = recordKey(r);
    if (seen.has(k)) continue;
    seen.add(k);
    const have = idx.find(r);
    if (!have) added.push({ id: newId(), artist: r.artist, album: r.album, year: r.year || "", genres: r.genres || [], status: "own",
      seenLive: !!r.seenLive, note: r.note || "", addedAt: now, source: "file" });
    else if (have.status !== "own") got.push({ ...have, status: "own", gotAt: now.slice(0, 10) });
    else same++;
  }
  return { added, got, same };
}

// ---------- Sleeve art (Apple's iTunes Search: free, no key, answers browsers directly) ----------
export const itunesUrl = (r) => `https://itunes.apple.com/search?media=music&entity=album&limit=8&term=${encodeURIComponent(
  [String(r.artist || "").replace(/^various artists$/i, ""), r.album].filter(Boolean).join(" ").replace(/\s*[([][^)\]]*[)\]]/g, ""))}`;

/** iTunes results -> [{ cover, artist, album, year }], sleeves at 600px. */
export function fromItunes(json) {
  return (json?.results || []).filter((x) => x.artworkUrl100).map((x) => ({
    cover: x.artworkUrl100.replace(/\/\d+x\d+(bb)?\.(jpg|png)$/, "/600x600bb.jpg"),
    artist: x.artistName || "", album: x.collectionName || "", year: String(x.releaseDate || "").slice(0, 4),
  }));
}

/** The sleeve that is surely this record: same album name and the artist agrees ("Various Artists" agrees with anyone). */
export function pickSleeve(r, found) {
  const album = nameKey(r.album), artist = artistKey(r.artist), various = /^various artists$/i.test(String(r.artist || "").trim());
  const words = (k) => new Set(k.split(" ").filter(Boolean));
  const agrees = (a) => {
    if (various || !artist) return true;
    const want = words(artist), got = words(artistKey(a));
    return [...want].filter((w) => got.has(w)).length >= Math.min(want.size, 2);
  };
  const sameAlbum = (x) => { const k = nameKey(x.album); return k === album || k.startsWith(album + " ") || album.startsWith(k + " "); };
  return found.find((x) => sameAlbum(x) && agrees(x.artist)) || null;
}

// ---------- Links out ----------
export const spotifyUrl = (r) => `https://open.spotify.com/search/${encodeURIComponent([r.artist, r.album].filter(Boolean).join(" "))}`;
export const discogsUrl = (r) => `https://www.discogs.com/search/?type=release&format_exact=Vinyl&q=${encodeURIComponent([r.artist, r.album].filter(Boolean).join(" "))}`;
