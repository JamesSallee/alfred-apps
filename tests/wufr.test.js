// WUFR handoff: synced episodes in the Booth, the sync's shape check, and the run sheet's jots. Made-up rows only.
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeEpisodes, prepOf, isOut, matchSong, readLicence, songAsTrack, lastSync, syncLine, pitchedTo, pitchLabel, openForPitch } from "../js/wufr.js";
import { cleanEpisode } from "../supabase/functions/wufr-sync/shape.js";
import { jotsText } from "../js/booth-runsheet.js";
import { backCatalogue, playedBefore } from "../js/booth-played.js";

const tracks = [
  { id: "t1", title: "Paper Boats", artist: "The Linnets", licence: "BY-SA", version: "4.0" },
  { id: "t2", title: "Low Tide", artist: "Mira Kell", licence: "CC0" },
];

test("an episode is the sync's row plus the Booth's own half, and only the Booth's half is saved", () => {
  const eps = mergeEpisodes(
    [{ key: "episodes/W-7", value: { number: 7, title: "Seven", stage: "edit", slots: ["ignored"], by: "wufr" } },
      { key: "episodes/W-8", value: null }],
    [{ key: "prep/W-7", value: { slots: [{ id: "a" }], summary: "Hi", stage: "out" } }, { key: "prep/W-99", value: { notes: "orphan" } }]);
  assert.equal(eps.length, 1);
  assert.equal(eps[0].stage, "edit", "the Booth can't override the stage");
  assert.deepEqual(eps[0].slots, [{ id: "a" }]);
  const saved = prepOf({ ...eps[0], jots: [{ text: "x" }] });
  assert.deepEqual(Object.keys(saved).sort(), ["jots", "slots", "summary"]);
});

test("out means aired (or stage Out), never just a date in the past", () => {
  assert.equal(isOut({ stage: "publish", publish: "2020-01-01" }), false);
  assert.equal(isOut({ stage: "publish", aired: "2026-12-01" }), true);
  assert.equal(isOut({ stage: "out" }), true);
});

test("synced songs match the licence log by track id, else title and artist, and licences are read loosely", () => {
  assert.equal(matchSong({ track: "t2", title: "x" }, tracks).id, "t2");
  assert.equal(matchSong({ title: "paper boats", artist: "Linnets" }, tracks).id, "t1");
  assert.equal(matchSong({ title: "Unknown", artist: "Nobody" }, tracks), null);
  assert.deepEqual(readLicence("CC BY-NC-SA 3.0"), { licence: "BY-NC-SA", version: "3.0" });
  assert.deepEqual(readLicence("cc0"), { licence: "CC0" });
  assert.deepEqual(readLicence("Public domain"), { licence: "PD" });
  assert.deepEqual(readLicence(""), {});
});

test("the Booth re-checks synced songs: missing from the log, or the Sheet disagreeing", () => {
  assert.match(songAsTrack({ title: "Paper Boats", artist: "The Linnets", licence: "CC BY 4.0" }, tracks).notes[0].text, /Sheet says CC BY 4.0, the licence log says BY-SA/);
  assert.deepEqual(songAsTrack({ title: "Low Tide", artist: "Mira Kell", licence: "CC0" }, tracks).notes, []);
  const stray = songAsTrack({ title: "Night Bus", artist: "Okra Room", licence: "CC BY-ND 4.0" }, tracks);
  assert.equal(stray.t.licence, "BY-ND");
  assert.equal(stray.notes[0].level, "warn");
  assert.equal(songAsTrack({ title: "Mystery" }, tracks).notes[0].level, "bad");
});

test("the sync line says when it last ran, and says so plainly when that's a while ago", () => {
  const eps = [{ syncedAt: "2026-12-10T07:10:00Z" }, { syncedAt: "2026-12-11T07:10:00Z" }, {}];
  assert.equal(lastSync(eps), "2026-12-11T07:10:00Z");
  assert.match(syncLine("2026-12-11T07:10:00Z", new Date("2026-12-11T12:00:00Z")), /^Last synced Fri 11 Dec, 02:10\.$/);
  assert.match(syncLine("2026-12-08T07:10:00Z", new Date("2026-12-11T12:00:00Z")), /may have moved/);
  assert.match(syncLine(""), /hasn't written anything/);
});

test("Desk ideas sent to an episode are joined up by their pitched marks", () => {
  const pieces = [
    { id: "i1", title: "Pigeons", pitched: [{ at: "2026-12-01T10:00:00Z", doc: "d1" }, { at: "2026-12-05T10:00:00Z", doc: "d2", ep: "W-7" }] },
    { id: "i2", title: "Kettles", pitched: [{ at: "2026-12-06T10:00:00Z", doc: "d3", ep: "W-7" }] },
    { id: "i3", title: "Not sent" },
  ];
  assert.deepEqual(pitchedTo(pieces, "W-7").map((x) => x.title), ["Kettles", "Pigeons"]);
  assert.equal(pitchLabel(pieces[1], [{ id: "W-7", number: 7 }]), "Pitched to Ep 7 · 6 Dec");
  assert.equal(pitchLabel({ pitched: [{ at: "2026-12-01T10:00:00Z" }] }), "Pitched · 1 Dec");
  assert.equal(pitchLabel(pieces[2]), "");
  assert.deepEqual(openForPitch([{ id: "a", number: 2, stage: "plan" }, { id: "b", number: 3, aired: "2026-11-01" }, { id: "c", number: 4, stage: "edit" }]).map((e) => e.id), ["c", "a"]);
});

test("the sync's shape check keeps only episode status, stamped by wufr", () => {
  const now = new Date("2026-12-12T07:00:00Z");
  const { id, value } = cleanEpisode({ id: "WUFR-0007", number: "7", title: " Seven ", stage: "Edit", record: "2026-12-14", publish: "2026-12-20",
    publishFirm: true, aired: "soon", songs: [{ title: "Low Tide", artist: "Mira Kell", licence: "CC0", track: "t2", extra: 1 }, { artist: "no title" }],
    doc: "https://docs.google.com/document/d/abc", slots: ["sneaky"], by: "someone else" }, now);
  assert.equal(id, "WUFR-0007");
  assert.deepEqual(value, { number: 7, title: "Seven", stage: "edit", record: "2026-12-14", publish: "2026-12-20", publishFirm: true, aired: null,
    songs: [{ title: "Low Tide", artist: "Mira Kell", licence: "CC0", track: "t2" }], doc: "https://docs.google.com/document/d/abc",
    by: "wufr", syncedAt: "2026-12-12T07:00:00.000Z" });
  assert.equal(cleanEpisode({ id: "x", stage: "plan", doc: "https://evil.example/" }).value.doc, undefined, "only Google links");
  assert.equal(cleanEpisode({ id: "x", stage: "plan", publishFirm: "yes" }).value.publishFirm, false, "committed only when it says true");
  assert.throws(() => cleanEpisode({ id: "../prep/x", stage: "plan" }), /permanent WUFR id/);
  assert.throws(() => cleanEpisode({ id: "x", stage: "recorded" }), /stage must be/);
});

test("played-before runs from the synced songs once an episode has aired", () => {
  const eps = [
    { id: "W-1", number: 1, stage: "publish", aired: "2026-11-20", songs: [{ title: "Night Bus", artist: "Okra Room", licence: "CC BY 4.0" }] },
    { id: "W-2", number: 2, stage: "record", songs: [] },
  ];
  assert.deepEqual(backCatalogue(eps, tracks).map((e) => [e.id, e.day, e.songs[0].title]), [["W-1", "2026-11-20", "Night Bus"]]);
  assert.match(playedBefore({ title: "night bus", artist: "okra room" }, "W-2", eps, tracks, "2026-12-12")[0].text, /Played in Ep 1 \(Nov 2026\)/);
});

test("recording-day jots copy out as one line each, stamped with their cue", () => {
  assert.equal(jotsText([]), "");
  assert.equal(jotsText([{ cue: "Cold open", secs: 95, text: "Retake the first line" }, { cue: "Wrap", text: "Bed too loud" }], "Ep 7: Seven"),
    "Recording notes: Ep 7: Seven\n\n[Cold open · 1:35] Retake the first line\n[Wrap] Bed too loud");
});

test("the Desk still sees which pieces are links in an episode's running order, now kept in prep/", async () => {
  const { onAir } = await import("../js/rooms.js");
  const { fakeStore } = await import("./setup.js");
  const pod = fakeStore({
    "episodes/W-7": { number: 7, title: "Seven", stage: "record" },
    "prep/W-7": { slots: [{ id: "s", kind: "bit", piece: "p1" }] },
    "episodes/W-6": { number: 6, title: "Six", stage: "publish", aired: "2026-11-01" },
    "prep/W-6": { slots: [{ id: "s", kind: "bit", piece: "p2" }] },
  });
  const air = onAir(pod);
  assert.deepEqual(air.p1, [{ ep: "W-7", label: "Ep 7", role: "link" }]);
  assert.equal(air.p2, undefined, "an aired episode is done with its scripts");
});

test("the episode starter: title, episode id for an existing episode, ideas, songs, and nothing unescaped", async () => {
  const { cleanPitch, starterTitle, starterHtml } = await import("../supabase/functions/wufr-pitch/starter.js");
  assert.throws(() => cleanPitch({ ideas: [{ title: "" }] }), /at least one idea/);
  const p = cleanPitch({ ideas: [{ id: "i1", title: "A kettle <b>", notes: "Line one\nline two\n\nPara two", kind: "comedy" }, { id: "i2", title: "Payphone", kind: "fiction" }],
    songs: [{ title: "Low Tide", artist: "Mira Kell", licence: "CC0", source: "https://example.org/b" }, { title: "Found one" }],
    ep: { id: "WUFR-0007", number: 7, title: "Seven" } });
  assert.equal(starterTitle(p), "For Ep 7 · A kettle <b> (+1)");
  assert.equal(starterTitle({ ...p, ep: null, ideas: p.ideas.slice(0, 1) }), "Starter · A kettle <b>");
  const html = starterHtml(p, new Date("2026-12-12T15:00:00Z"));
  assert.match(html, /<b>Episode ID:<\/b> WUFR-0007/);
  assert.match(html, /A kettle &lt;b&gt;/);
  assert.match(html, /Line one<br>line two<\/p>\n<p>Para two/);
  assert.match(html, /"Found one". Licence: not checked yet/);
  assert.match(html, /12 December 2026/);
  assert.equal(cleanPitch({ ideas: [{ title: "x" }], ep: { id: "../bad" } }).ep, null);
});

test("a long quick-capture pitch arrives whole: short doc name, full text in the body", async () => {
  const { cleanPitch, starterTitle, starterHtml, shortTitle } = await import("../supabase/functions/wufr-pitch/starter.js");
  const pitch = "A late-night call-in show where the only caller is a lighthouse keeper who insists the fog has opinions. "
    .repeat(5) + "And the last line lands here.";
  const p = cleanPitch({ ideas: [{ id: "i1", title: pitch, notes: "N".repeat(12000), kind: "comedy" }] });
  assert.equal(p.ideas[0].title, pitch.trim());
  assert.equal(p.ideas[0].notes.length, 12000);
  const name = starterTitle(p);
  assert.ok(name.startsWith("Starter · A late-night call-in show") && name.endsWith("…") && name.length < 110, name);
  const html = starterHtml(p);
  assert.match(html, /And the last line lands here\./);
  assert.match(html, /N{12000}/);
  assert.equal(shortTitle("Payphone"), "Payphone");
  assert.equal(shortTitle("First line\nsecond line"), "First line");
});
