// What the show has already played (James, 12 Dec 2026): the back catalogue, and a gentle flag when a song or artist
// comes round again too soon. Pure sums over the Booth's rows; podcast.html draws them.
//
// "Played" means a song in the running order of an episode that is out; an episode still being made counts as
// "planned", so two episodes in progress can't quietly share a song either. Songs repeat after a year; artists after
// three episodes. Nothing here is a rule: the Booth only says so, once, in the running order and the song sheet.

export const SONG_MONTHS = 12;
export const ARTIST_EPISODES = 3;

const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/^the\s+/, "").replace(/[^a-z0-9]+/g, " ").trim();
/** The day an episode went out (its publish date, else the day it was marked out), YYYY-MM-DD, or "". */
export const outDay = (e) => e.publish || (e.outAt || "").slice(0, 10);
const label = (e) => (e.number != null && e.number !== "" ? `Ep ${e.number}` : `"${e.title || "Untitled"}"`);
const monthYear = (d) => new Date(d + "T12:00").toLocaleDateString("en-GB", { month: "short", year: "numeric" });

/** Every out episode, newest first, with its songs: [{ id, number, title, day, url, songs: [{ track, title, artist }] }]. */
export function backCatalogue(episodes, tracks) {
  const byId = new Map(tracks.map((t) => [t.id, t]));
  return episodes.filter((e) => e.stage === "out")
    .map((e) => ({ ...e, day: outDay(e), songs: (e.slots || []).filter((x) => x.kind === "song" && byId.has(x.track)).map((x) => ({ track: x.track, title: byId.get(x.track).title, artist: byId.get(x.track).artist })) }))
    .sort((a, b) => (b.day || "").localeCompare(a.day || "") || (Number(b.number) || 0) - (Number(a.number) || 0));
}

/**
 * Has this song (or its artist) been on lately? For one candidate { track?, title, artist } heard in episode `epId`.
 * Returns [{ level: "warn", text }] (empty if all clear). `today` is YYYY-MM-DD.
 */
export function playedBefore(song, epId, episodes, tracks, today) {
  const byId = new Map(tracks.map((t) => [t.id, t]));
  const others = episodes.filter((e) => e.id !== epId);
  const sameSong = (t) => t && ((song.track && t.id === song.track) || (norm(t.title) && norm(t.title) === norm(song.title) && norm(t.artist) === norm(song.artist)));
  const cutoff = (() => { const d = new Date(today + "T12:00"); d.setMonth(d.getMonth() - SONG_MONTHS); return d.toISOString().slice(0, 10); })();
  const songsOf = (e) => (e.slots || []).filter((x) => x.kind === "song").map((x) => byId.get(x.track)).filter(Boolean);
  const out = [];

  const songHits = others.filter((e) => songsOf(e).some(sameSong) && (e.stage !== "out" || outDay(e) >= cutoff));
  if (songHits.length) {
    const e = songHits.find((x) => x.stage === "out") || songHits[0];
    out.push({ level: "warn", text: e.stage === "out" ? `Played in ${label(e)}${outDay(e) ? ` (${monthYear(outDay(e))})` : ""}. Songs come round again after a year.`
      : `Already planned for ${label(e)}.` });
    return out; // the song itself says it all
  }
  const artist = norm(song.artist);
  if (artist) {
    const recent = backCatalogue(others, tracks).slice(0, ARTIST_EPISODES);
    const planned = others.filter((e) => e.stage !== "out");
    const hit = [...recent, ...planned].find((e) => songsOf(e).some((t) => norm(t.artist) === artist));
    if (hit) out.push({ level: "warn", text: `${song.artist} was ${hit.stage === "out" ? "on" : "already planned for"} ${label(hit)}. Maybe give them a rest.` });
  }
  return out;
}
