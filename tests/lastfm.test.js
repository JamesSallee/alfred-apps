// The Last.fm copy's pure helpers (supabase/functions/lastfm/lastfm.js). Made-up bands and plays.
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import * as F from "../supabase/functions/lastfm/lastfm.js";

const page = (tracks, totalPages = 1) => ({ recenttracks: { track: tracks, "@attr": { totalPages: String(totalPages) } } });
const t = (uts, artist, name, album) => ({ artist: { "#text": artist }, name, album: { "#text": album || "" }, date: { uts: String(uts) } });

test("a page of scrobbles becomes plays; now playing and incomplete ones are skipped", () => {
  const body = page([
    { ...t(0, "The Pretend Band", "Live Now"), "@attr": { nowplaying: "true" }, date: undefined },
    t(1767225600, "The Pretend  Band", " Song One ", "First LP"),
    t(1767229200, "", "No Artist"),
    t(1767232800, "Made Up Duo", "Song Two"),
  ], 3);
  assert.deepEqual(F.parseTracks(body), [
    { at: "2026-01-01T00:00:00.000Z", artist: "The Pretend Band", track: "Song One", album: "First LP" },
    { at: "2026-01-01T02:00:00.000Z", artist: "Made Up Duo", track: "Song Two" },
  ]);
  assert.equal(F.pagesOf(body), 3);
  assert.deepEqual(F.parseTracks(page(t(1767225600, "Solo", "Only One"))).length, 1); // a lone track is an object
  assert.deepEqual(F.parseTracks({}), []);
});

test("New York midnights and months, across daylight saving", () => {
  assert.equal(F.nyMidnight("2027-01-15"), Date.UTC(2027, 0, 15, 5) / 1000);
  assert.equal(F.nyMidnight("2027-07-15"), Date.UTC(2027, 6, 15, 4) / 1000);
  assert.equal(F.nyMidnight("2027-03-14"), Date.UTC(2027, 2, 14, 5) / 1000); // the day the clocks go forward
  assert.deepEqual(F.monthRange("2026-12"), [Date.UTC(2026, 11, 1, 5) / 1000, Date.UTC(2027, 0, 1, 5) / 1000]);
  assert.equal(F.prevMonth("2027-01"), "2026-12");
  assert.equal(F.prevMonth("2026-11"), "2026-10");
});

test("plays fall on their New York day, oldest first, with exact duplicates dropped", () => {
  const p = (at, track) => ({ at, artist: "Made Up Duo", track });
  const days = F.byDay([p("2027-01-02T03:00:00.000Z", "Late"), p("2027-01-01T15:00:00.000Z", "Afternoon"),
    p("2027-01-02T03:00:00.000Z", "Late"), p("2027-01-02T14:00:00.000Z", "Next day")]);
  assert.deepEqual(Object.keys(days).sort(), ["2027-01-01", "2027-01-02"]);
  assert.deepEqual(days["2027-01-01"].map((x) => x.track), ["Afternoon", "Late"]); // 10 pm New York is still the 1st
  assert.deepEqual(days["2027-01-02"].map((x) => x.track), ["Next day"]);
});

test("a month in figures counts plays, days, artists (complete) and top albums and tracks; names matched loosely", () => {
  const plays = [
    { at: "2026-12-05T15:00:00.000Z", artist: "The Pretend Band", track: "Song One", album: "First LP" },
    { at: "2026-12-05T16:00:00.000Z", artist: "Pretend Band", track: "song one", album: "First LP" },
    { at: "2026-12-20T16:00:00.000Z", artist: "Made Up Duo", track: "Song Two" },
  ];
  const m = F.summariseMonth("2026-12", plays);
  assert.equal(m.plays, 3);
  assert.equal(m.days, 2);
  assert.deepEqual(m.artists, { "The Pretend Band": 2, "Made Up Duo": 1 });
  assert.deepEqual(m.albums, [{ name: "First LP", artist: "The Pretend Band", plays: 2 }]);
  assert.deepEqual(m.tracks[0], { name: "Song One", artist: "The Pretend Band", plays: 2 });
  assert.deepEqual(F.summariseMonth("2026-11", []), { month: "2026-11", plays: 0, days: 0, artists: {}, albums: [], tracks: [] });
});

test("the artist index keeps first and last month and total plays", () => {
  const idx = F.artistIndex([
    { month: "2026-12", artists: { "Made Up Duo": 4, "The Pretend Band": 1 } },
    { month: "2012-03", artists: { "Pretend Band": 9 } },
  ]);
  assert.deepEqual(idx, [
    { name: "Pretend Band", first: "2012-03", last: "2026-12", plays: 10 },
    { name: "Made Up Duo", first: "2026-12", last: "2026-12", plays: 4 },
  ]);
});

test("day rows past the kept window are folded away; usernames are checked", () => {
  assert.deepEqual(F.staleDays(["2025-11-01", "2025-12-05", "2026-06-01"], "2027-01-01"), ["2025-11-01"]);
  assert.equal(F.cleanUser(" pretend_fan "), "pretend_fan");
  assert.equal(F.cleanUser("1bad"), "");
  assert.equal(F.cleanUser("x"), "");
  assert.equal(F.cleanUser({}), "");
});
