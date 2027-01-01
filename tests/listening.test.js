// The listening copy's pure helpers (supabase/functions/listening/plays.js). Made-up bands and plays.
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import * as F from "../supabase/functions/listening/plays.js";

test("a ListenBrainz page becomes plays; incomplete listens are skipped", () => {
  const l = (ts, artist_name, track_name, release_name) => ({ listened_at: ts, track_metadata: { artist_name, track_name, release_name } });
  const body = { payload: { count: 3, listens: [
    l(1767232800, "Made Up Duo", " Song  Two "), l(1767229200, "", "No Artist"), l(1767225600, "The Pretend Band", "Song One", "First LP"),
  ] } };
  assert.deepEqual(F.parseListens(body), [
    { at: "2026-01-01T02:00:00.000Z", artist: "Made Up Duo", track: "Song Two" },
    { at: "2026-01-01T00:00:00.000Z", artist: "The Pretend Band", track: "Song One", album: "First LP" },
  ]);
  assert.deepEqual(F.parseListens({}), []);
});

test("Spotify's export: songs of 30 seconds or more, dated from when they started, private fields dropped", () => {
  const s = (ts, ms_played, track, extra = {}) => ({ ts, ms_played, master_metadata_track_name: track,
    master_metadata_album_artist_name: "The Pretend Band", master_metadata_album_album_name: "First LP",
    ip_addr: "203.0.113.9", platform: "made-up phone", ...extra });
  const out = F.parseSpotifyExport([
    s("2026-06-01T12:03:00Z", 180000, "Song One"),
    s("2026-06-01T12:04:00Z", 12000, "Skipped Fast"),
    s("2026-06-01T11:00:00Z", 60000, null, { episode_name: "A Pretend Podcast" }),
    s("2026-05-31T23:00:00Z", 30000, "Song Zero"),
  ]);
  assert.deepEqual(out, [
    { at: "2026-05-31T22:59:30.000Z", artist: "The Pretend Band", track: "Song Zero", album: "First LP" },
    { at: "2026-06-01T12:00:00.000Z", artist: "The Pretend Band", track: "Song One", album: "First LP" },
  ]);
  assert.ok(!JSON.stringify(out).includes("203.0.113.9"));
  assert.throws(() => F.parseSpotifyExport({}), /list/);
});

test("New York midnights and months, across daylight saving", () => {
  assert.equal(F.nyMidnight("2027-01-15"), Date.UTC(2027, 0, 15, 5) / 1000);
  assert.equal(F.nyMidnight("2027-07-15"), Date.UTC(2027, 6, 15, 4) / 1000);
  assert.equal(F.nyMidnight("2027-03-14"), Date.UTC(2027, 2, 14, 5) / 1000); // the day the clocks go forward
  assert.deepEqual(F.monthRange("2026-12"), [Date.UTC(2026, 11, 1, 5) / 1000, Date.UTC(2027, 0, 1, 5) / 1000]);
  assert.equal(F.prevMonth("2027-01"), "2026-12");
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
  assert.deepEqual(F.artistIndex([
    { month: "2026-12", artists: { "Made Up Duo": 4, "The Pretend Band": 1 } },
    { month: "2012-03", artists: { "Pretend Band": 9 } },
  ]), [
    { name: "Pretend Band", first: "2012-03", last: "2026-12", plays: 10 },
    { name: "Made Up Duo", first: "2026-12", last: "2026-12", plays: 4 },
  ]);
});

test("old day rows are folded away; the export's cutoff splits plays; usernames are checked", () => {
  assert.deepEqual(F.staleDays(["2025-11-01", "2025-12-05", "2026-06-01"], "2027-01-01"), ["2025-11-01"]);
  const plays = [{ at: "2027-01-01T10:00:00.000Z" }, { at: "2027-01-02T10:00:00.000Z" }];
  assert.deepEqual(F.before(plays, "2027-01-02T00:00:00.000Z"), [plays[0]]);
  assert.deepEqual(F.before(plays, ""), plays);
  assert.equal(F.cleanUser(" pretend_fan "), "pretend_fan");
  assert.equal(F.cleanUser("<script>"), "");
  assert.equal(F.cleanUser({}), "");
});
