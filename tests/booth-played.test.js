// What the show has played: the back catalogue and the "played before" flags. Made-up songs only.
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { backCatalogue, playedBefore } from "../js/booth-played.js";

const tracks = [
  { id: "a", title: "Paper Boats", artist: "The Linnets" },
  { id: "b", title: "Low Tide", artist: "Mira Kell" },
  { id: "c", title: "Hollow Hill", artist: "Linnets" },
  { id: "d", title: "Night Bus", artist: "Okra Room" },
];
const song = (track) => ({ id: "s" + track, kind: "song", track });
const eps = [
  { id: "e1", number: 1, title: "One", stage: "out", publish: "2025-10-01", slots: [song("a")] },
  { id: "e2", number: 2, title: "Two", stage: "out", publish: "2026-11-01", slots: [song("b"), { id: "x", kind: "bit" }] },
  { id: "e3", number: 3, title: "Three", stage: "plan", slots: [song("d")] },
  { id: "e4", number: 4, title: "Four", stage: "plan", slots: [] },
];
const today = "2026-12-12";

test("the back catalogue lists out episodes, newest first, with their songs", () => {
  const cat = backCatalogue(eps, tracks);
  assert.deepEqual(cat.map((e) => e.id), ["e2", "e1"]);
  assert.deepEqual(cat[0].songs.map((s) => s.title), ["Low Tide"]);
  assert.equal(cat[0].day, "2026-11-01");
});

test("a song from the last year is flagged; an older one isn't (but its artist may be)", () => {
  const [n] = playedBefore({ track: "b", title: "Low Tide", artist: "Mira Kell" }, "e4", eps, tracks, today);
  assert.match(n.text, /Played in Ep 2 \(Nov 2026\)/);
  const old = playedBefore({ track: "a", title: "Paper Boats", artist: "The Linnets" }, "e4", eps, tracks, today);
  assert.ok(!old.some((x) => /Played in/.test(x.text)), "over a year ago: the song is free again");
  assert.match(old[0].text, /The Linnets was on Ep 1/, "but Ep 1 is still among the last three");
});

test("the same song planned in another episode is flagged, by id or by title and artist", () => {
  assert.match(playedBefore({ track: "d" }, "e4", eps, tracks, today)[0].text, /Already planned for Ep 3/);
  assert.match(playedBefore({ title: "night bus", artist: "okra room" }, null, eps, tracks, today)[0].text, /planned for Ep 3/, "a crate find matches by name");
});

test("artists match loosely ('The' and case don't count) and nothing is said about a fresh one", () => {
  assert.match(playedBefore({ track: "c", title: "Hollow Hill", artist: "Linnets" }, "e4", eps, tracks, today)[0].text, /Linnets was on Ep 1/);
  assert.deepEqual(playedBefore({ title: "New One", artist: "Nobody Yet" }, "e4", eps, tracks, today), []);
  assert.deepEqual(playedBefore({ track: "d" }, "e3", eps, tracks, today), [], "an episode doesn't clash with itself");
});
