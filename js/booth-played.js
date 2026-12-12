// What the show has already played (James, 12 Dec 2026): the back catalogue, and a gentle flag when a song or artist
// comes round again too soon. Pure sums over the Booth's rows; podcast.html draws them.
//
// "Played" means a song on an episode that is out. Since the WUFR sync (BACKLOG "WUFR"), an episode's songs are the
// synced `songs` [{ title, artist, track? }] when the sync sent any, else the songs in the Booth's running order.
// Out means the sync set `aired` (or stage "out"). An episode still being made counts as
// "planned", so two episodes in progress can't quietly share a song either. Songs repeat after a year; artists after
// three episodes. Nothing here is a rule: the Booth only says so, once, in the running order and the song sheet.

export const SONG_MONTHS = 12;
export const ARTIST_EPISODES = 3;

const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/^the\s+/, "").replace(/[^a-z0-9]+/g, " ").trim();
/** The day an episode went out (its publish date, else the day it was marked out), YYYY-MM-DD, or "". */
export const outDay = (e) => (typeof e.aired === "string" && e.aired) || e.publish || (e.outAt || "").slice(0, 10);
const isOut = (e) => !!e.aired || e.stage === "out";
/** An episode's songs as { track?, title, artist }: the synced list when there is one, else the running order's. */
export function songsOf(e, byId) {
  if (Array.isArray(e.songs) && e.songs.length) return e.songs.map((s) => ({ ...s, ...(s.track && byId.get(s.track) ? { title: byId.get(s.track).title, artist: byId.get(s.track).artist } : {}) }));
  return (e.slots || []).filter((x) => x.kind === "song" && byId.has(x.track)).map((x) => ({ track: x.track, title: byId.get(x.track).title, artist: byId.get(x.track).artist }));
}
const label = (e) => (e.number != null && e.number !== "" ? `Ep ${e.number}` : `"${e.title || "Untitled"}"`);
const monthYear = (d) => new Date(d + "T12:00").toLocaleDateString("en-GB", { month: "short", year: "numeric" });

/** Every out episode, newest first, with its songs: [{ id, number, title, day, url, songs: [{ track, title, artist }] }]. */
export function backCatalogue(episodes, tracks) {
  const byId = new Map(tracks.map((t) => [t.id, t]));
  return episodes.filter(isOut)
    .map((e) => ({ ...e, day: outDay(e), songs: songsOf(e, byId) }))
    .sort((a, b) => (b.day || "").localeCompare(a.day || "") || (Number(b.number) || 0) - (Number(a.number) || 0));
}

/**
 * Has this song (or its artist) been on lately? For one candidate { track?, title, artist } heard in episode `epId`.
 * Returns [{ level: "warn", text }] (empty if all clear). `today` is YYYY-MM-DD.
 */
export function playedBefore(song, epId, episodes, tracks, today) {
  const byId = new Map(tracks.map((t) => [t.id, t]));
  const others = episodes.filter((e) => e.id !== epId);
  const sameSong = (t) => t && ((song.track && t.track === song.track) || (norm(t.title) && norm(t.title) === norm(song.title) && norm(t.artist) === norm(song.artist)));
  const cutoff = (() => { const d = new Date(today + "T12:00"); d.setMonth(d.getMonth() - SONG_MONTHS); return d.toISOString().slice(0, 10); })();
  const songs = (e) => songsOf(e, byId);
  const out = [];

  const songHits = others.filter((e) => songs(e).some(sameSong) && (!isOut(e) || outDay(e) >= cutoff));
  if (songHits.length) {
    const e = songHits.find(isOut) || songHits[0];
    out.push({ level: "warn", text: isOut(e) ? `Played in ${label(e)}${outDay(e) ? ` (${monthYear(outDay(e))})` : ""}. Songs come round again after a year.`
      : `Already planned for ${label(e)}.` });
    return out; // the song itself says it all
  }
  const artist = norm(song.artist);
  if (artist) {
    const recent = backCatalogue(others, tracks).slice(0, ARTIST_EPISODES);
    const planned = others.filter((e) => !isOut(e));
    const hit = [...recent, ...planned].find((e) => songs(e).some((t) => norm(t.artist) === artist));
    if (hit) out.push({ level: "warn", text: `${song.artist} was ${isOut(hit) ? "on" : "already planned for"} ${label(hit)}. Maybe give them a rest.` });
  }
  return out;
}
