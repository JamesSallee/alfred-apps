// Pure helpers for the Last.fm copy (supabase/functions/lastfm). No network, no database: tested in tests/lastfm.test.js.

export const TZ = "America/New_York";
export const KEEP_DAYS = 400; // day rows older than this are folded into their month only

/** New York date (YYYY-MM-DD) of a Date. */
export const nyDay = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);

/** Minutes New York is behind UTC at a moment (300 in winter, 240 in summer). */
function nyOffsetMin(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric",
    month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return Math.round((ms - asUtc) / 60000);
}

/** Unix seconds of New York midnight at the start of a YYYY-MM-DD. */
export function nyMidnight(day) {
  const [y, m, d] = day.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d);
  let ms = guess + nyOffsetMin(guess) * 60000;
  ms = guess + nyOffsetMin(ms) * 60000; // second pass settles a daylight-saving edge
  return Math.floor(ms / 1000);
}

/** [from, to) in unix seconds for a month "YYYY-MM", New York time. */
export function monthRange(ym) {
  const [y, m] = ym.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return [nyMidnight(`${ym}-01`), nyMidnight(`${next}-01`)];
}

/** The month before "YYYY-MM". */
export const prevMonth = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};

const txt = (v) => (typeof v === "string" ? v : v && typeof v["#text"] === "string" ? v["#text"] : v?.name || "")
  .replace(/\s+/g, " ").trim().slice(0, 200);

/** Plays from one page of user.getRecentTracks. Skips "now playing" (no date yet) and anything without artist or title. */
export function parseTracks(json) {
  const list = json?.recenttracks?.track;
  const arr = Array.isArray(list) ? list : list ? [list] : [];
  const out = [];
  for (const t of arr) {
    if (t?.["@attr"]?.nowplaying) continue;
    const uts = Number(t?.date?.uts);
    const artist = txt(t?.artist), track = txt(t?.name), album = txt(t?.album);
    if (!uts || !artist || !track) continue;
    out.push({ at: new Date(uts * 1000).toISOString(), artist, track, ...(album ? { album } : {}) });
  }
  return out;
}

/** Total pages reported by a getRecentTracks page (0 when unknown). */
export const pagesOf = (json) => Number(json?.recenttracks?.["@attr"]?.totalPages) || 0;

/** Plays grouped by New York day, each day's plays oldest first, duplicates (same second, artist, track) dropped. */
export function byDay(plays) {
  const days = {};
  for (const p of plays) {
    const d = nyDay(new Date(p.at));
    const list = (days[d] ||= []);
    if (!list.some((q) => q.at === p.at && q.artist === p.artist && q.track === p.track)) list.push(p);
  }
  for (const d of Object.keys(days)) days[d].sort((a, b) => a.at.localeCompare(b.at));
  return days;
}

const norm = (s) => s.toLowerCase().replace(/^the\s+/, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const top = (map, n) => Object.values(map).sort((a, b) => b.plays - a.plays || a.name.localeCompare(b.name)).slice(0, n);

/** A month in figures, from every play in it. `artists` is complete (name → plays); albums and tracks keep the top 100. */
export function summariseMonth(ym, plays) {
  const artists = {}, albums = {}, tracks = {}, days = new Set();
  for (const p of plays) {
    days.add(nyDay(new Date(p.at)));
    const ak = norm(p.artist);
    (artists[ak] ||= { name: p.artist, plays: 0 }).plays++;
    if (p.album) {
      const k = ak + "|" + norm(p.album);
      (albums[k] ||= { name: p.album, artist: p.artist, plays: 0 }).plays++;
    }
    const tk = ak + "|" + norm(p.track);
    (tracks[tk] ||= { name: p.track, artist: p.artist, plays: 0 }).plays++;
  }
  return {
    month: ym, plays: plays.length, days: days.size,
    artists: Object.fromEntries(top(artists, Infinity).map((a) => [a.name, a.plays])),
    albums: top(albums, 100), tracks: top(tracks, 100),
  };
}

/** Every artist's first and last recorded month and total plays, from month summaries. Names matched loosely. */
export function artistIndex(months) {
  const idx = {};
  for (const m of [...months].sort((a, b) => a.month.localeCompare(b.month))) {
    for (const [name, n] of Object.entries(m.artists || {})) {
      const k = norm(name);
      const e = (idx[k] ||= { name, first: m.month, last: m.month, plays: 0 });
      e.last = m.month; e.plays += n;
    }
  }
  return Object.values(idx).sort((a, b) => b.plays - a.plays || a.name.localeCompare(b.name));
}

/** Day keys (YYYY-MM-DD) older than KEEP_DAYS before `today`. */
export function staleDays(keys, today) {
  const cut = new Date(Date.parse(today + "T12:00:00Z") - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
  return keys.filter((d) => d < cut);
}

/** A Last.fm username as Last.fm allows them (2–15 letters, digits, _ or -, starting with a letter), else "". */
export const cleanUser = (u) => (typeof u === "string" && /^[A-Za-z][A-Za-z0-9_-]{1,14}$/.test(u.trim()) ? u.trim() : "");
