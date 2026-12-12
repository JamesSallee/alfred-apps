// WUFR, the podcast (BACKLOG "WUFR", 12 Dec 2026): the Study's half of the handoff with the Newsroom, the show's
// shared Google Drive. Pure sums; podcast.html and desk.html draw them.
//
// Data moves one way each: ideas go Study -> Drive (the Writing Desk's "Send to WUFR"), and episode status comes
// Drive -> Booth (the WUFR project's nightly sync, through the `wufr-sync` edge function). Nothing travels in a circle.
//
// Store "podcast":
//   episodes/<WUFR id>  written ONLY by the sync: { number, title, stage, record, publish, publishFirm, aired,
//                       songs: [{ title, artist, licence, track? }], doc?, by: "wufr", syncedAt }
//   prep/<WUFR id>      written only by the Booth: what it adds for recording day and the show notes, jots included
//                       (BOOTH_FIELDS below). Kept apart so the sync never overwrites James's running order.
// Store "desk": pieces/<id> gain wufr (true = "could be WUFR") and pitched: [{ at, doc, ep? }].

export const STAGES = [["plan", "Plan"], ["record", "Record"], ["edit", "Edit"], ["publish", "Publish"], ["out", "Out"]];
/** What the Booth keeps on an episode, in prep/<id>. Everything else on an episode belongs to the sync. */
export const BOOTH_FIELDS = ["slots", "uses", "takes", "cover", "checks", "summary", "links", "url", "notes", "guest", "release", "length", "jots"];

/** Synced rows joined with the Booth's own: [{ id, ...synced, ...prep }]. A prep row with no episode is left out. */
export function mergeEpisodes(synced, prep) {
  const mine = new Map(prep.map((x) => [x.key.slice(5), x.value || {}]));
  return synced.filter((x) => x.value).map((x) => {
    const id = x.key.slice(9);
    const p = mine.get(id) || {};
    const own = Object.fromEntries(BOOTH_FIELDS.filter((k) => k in p).map((k) => [k, p[k]]));
    return { id, ...x.value, ...own };
  });
}
/** The Booth's half of an episode, ready for prep/<id>. */
export const prepOf = (e) => Object.fromEntries(BOOTH_FIELDS.filter((k) => e[k] !== undefined).map((k) => [k, e[k]]));

/** Released: only when the sync says it aired (or its stage is Out). */
export const isOut = (e) => !!e.aired || e.stage === "out";

const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/^the\s+/, "").replace(/[^a-z0-9]+/g, " ").trim();
/** The licence log's track for a synced song: by its track id, else by title and artist. */
export function matchSong(song, tracks) {
  if (song.track) { const t = tracks.find((x) => x.id === song.track); if (t) return t; }
  const ti = norm(song.title), ar = norm(song.artist);
  return (ti && tracks.find((t) => norm(t.title) === ti && (!ar || norm(t.artist) === ar))) || null;
}

/** "CC BY-SA 4.0", "BY-SA", "cc0", "Public domain" -> { licence, version } in the Booth's codes, or {} if unreadable. */
export function readLicence(s) {
  const t = String(s || "").trim().toUpperCase().replace(/^CC[\s-]+(?=BY|0)/, "").replace(/^CREATIVE COMMONS\s+/, "");
  if (!t) return {};
  if (/^CC0|^0\b|^ZERO/.test(t) || t === "CC0") return { licence: "CC0" };
  if (/^(PD|PUBLIC DOMAIN)/.test(t)) return { licence: "PD" };
  const m = t.match(/^(BY(?:-(?:NC|SA|ND))*)(?:\s+(\d\.\d))?/);
  if (m) return { licence: m[1], version: m[2] || "" };
  return { licence: "Other" };
}

/**
 * A synced song as a licence-log track, with what to say about it: the log's track when it's there, else one made
 * from the Sheet's licence. notes: [{ level, text }] for a song missing from the log, or a Sheet that disagrees.
 */
export function songAsTrack(song, tracks) {
  const t = matchSong(song, tracks);
  const sheet = readLicence(song.licence);
  const notes = [];
  if (!t) {
    if (!sheet.licence) notes.push({ level: "bad", text: `"${song.title}": no licence in the Sheet and not in the licence log.` });
    else notes.push({ level: "warn", text: `"${song.title}" isn't in the licence log. Log it, with its proof, before release.` });
    return { t: { id: "", title: song.title || "Untitled", artist: song.artist || "", ...sheet, found: false, synced: true }, notes };
  }
  if (sheet.licence && t.licence && sheet.licence !== t.licence) {
    notes.push({ level: "warn", text: `"${t.title}": the Sheet says ${song.licence}, the licence log says ${t.licence}. Check which is right.` });
  }
  return { t, notes };
}

/** The newest syncedAt across episodes (ISO string) or "". */
export const lastSync = (eps) => eps.reduce((a, e) => (e.syncedAt && e.syncedAt > a ? e.syncedAt : a), "");

/** "Last synced Thu 11 Dec, 02:10." plus a plain note when it's more than a day and a half old. */
export function syncLine(at, now = new Date()) {
  if (!at) return "The WUFR sync hasn't written anything yet.";
  const d = new Date(at);
  const when = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "America/New_York" })
    + ", " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/New_York" });
  const hours = (now - d) / 36e5;
  return `Last synced ${when}.` + (hours > 36 ? " Dates may have moved since." : "");
}

/** Desk pieces sent to an episode: [{ id, title, at }] from their pitched marks, newest first. */
export function pitchedTo(pieces, epId) {
  const out = [];
  for (const p of pieces) for (const x of p.pitched || []) if (x.ep && x.ep === epId) out.push({ id: p.id, title: p.title, at: x.at, doc: x.doc });
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

/** "Pitched to Ep 4 · 12 Dec" (or "Pitched · 12 Dec" for a new episode) for an idea's latest send, or "". */
export function pitchLabel(piece, episodes = []) {
  const last = (piece.pitched || []).at(-1);
  if (!last) return "";
  const day = new Date(last.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const ep = last.ep && episodes.find((e) => e.id === last.ep);
  return `Pitched${ep ? ` to Ep ${ep.number ?? "?"}` : last.ep ? " to an episode" : ""} · ${day}`;
}

/** Episodes a new send can join: synced, with an id, not yet out. Newest number first. */
export const openForPitch = (eps) => eps.filter((e) => e.id && !isOut(e))
  .sort((a, b) => (Number(b.number) || 0) - (Number(a.number) || 0));
