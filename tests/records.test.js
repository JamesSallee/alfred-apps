import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";

const R = await import("../js/records-core.js");

test("the same record matches however it's typed", () => {
  const idx = R.recordIndex([{ id: "a", artist: "The Mountain Goats", album: "Tallahassee", status: "own" },
    { id: "b", artist: "Made-up Band & Friends", album: "First Light (Deluxe Edition)", status: "need" }]);
  assert.equal(idx.find({ artist: "mountain goats", album: "TALLAHASSEE" })?.id, "a");
  assert.equal(idx.find({ artist: "Made-up Band and Friends", album: "First Light" })?.id, "b");
  assert.equal(idx.find({ artist: "Mountain Goats", album: "Sunset Tree" }), null);
  const lib = R.recordIndex([{ id: "c", artist: "Example, Pat", album: "Songs" }, { id: "d", artist: "Zebras, The", album: "Stripes" }]);
  assert.equal(lib.find({ artist: "Pat Example", album: "Songs" })?.id, "c");
  assert.equal(lib.find({ artist: "The Zebras", album: "Stripes" })?.id, "d");
});

test("a wish's title splits into artist, album, year and note", () => {
  assert.deepEqual(R.parseWant("Some Band: Long Player (2017), before the show"), { artist: "Some Band", album: "Long Player", year: "2017", note: "before the show" });
  assert.deepEqual(R.parseWant("Some Band – Long Player"), { artist: "Some Band", album: "Long Player", year: "", note: "" });
  assert.deepEqual(R.parseWant("Records by bands I've seen live"), { artist: "", album: "Records by bands I've seen live", year: "", note: "" });
});

test("the crate sorts as a shop does, The ignored, and divides by letter, genre or seen live", () => {
  const list = [
    { id: "1", artist: "The Zebras", album: "Z", genres: ["Rock"], seenLive: true },
    { id: "2", artist: "Apples", album: "B", year: "2001", genres: ["Rock", "Indie"] },
    { id: "3", artist: "Apples", album: "A", year: "1999", genres: [] },
    { id: "4", artist: "99 Balloons", album: "N", genres: ["Pop"] },
  ];
  assert.deepEqual(R.sortRecords(list).map((r) => r.id), ["4", "3", "2", "1"]);
  assert.deepEqual(R.groupRecords(list, "letter").map((g) => g.key), ["A", "Z", "#"]);
  const genre = R.groupRecords(list, "genre");
  assert.deepEqual(genre.map((g) => g.key), ["Rock", "Indie", "Pop", "No genre yet"]);
  assert.deepEqual(genre[0].records.map((r) => r.id), ["2", "1"]);
  assert.deepEqual(R.groupRecords(list, "live").map((g) => [g.label, g.records.length]), [["Seen them live", 1], ["Not yet", 3]]);
});

test("a CSV of records reads with quoted cells and odd headings", () => {
  const csv = '\uFEFFAlbum,Artist,Genre,Year,Seen live,Notes\r\n"Long Player, Pt. 2",Some Band,"Rock, Indie",2010,Yes,"said ""hi"""\r\nShort One,Other Band,,c. 1975,,\r\n,No Album,,,,\r\n';
  assert.deepEqual(R.fromCsv(csv), [
    { artist: "Some Band", album: "Long Player, Pt. 2", year: "2010", genres: ["Rock", "Indie"], seenLive: true, note: 'said "hi"' },
    { artist: "Other Band", album: "Short One", year: "1975", genres: [], seenLive: false, note: "" },
  ]);
  assert.throws(() => R.fromCsv("Name,Colour\nx,y"), /Album column and an Artist column/);
});

test("loading a file adds new records, files wanted ones as got and leaves owned ones alone", () => {
  let n = 0;
  const existing = [{ id: "o", artist: "Some Band", album: "Long Player", status: "own" }, { id: "w", artist: "Other Band", album: "Short One", status: "need" }];
  const incoming = [{ artist: "Some Band", album: "Long Player" }, { artist: "Other Band", album: "Short One" },
    { artist: "New Band", album: "Debut", genres: ["Pop"] }, { artist: "new band", album: "debut" }];
  const { added, got, same } = R.mergeFile(existing, incoming, { now: "2026-12-28T12:00:00Z", newId: () => "n" + ++n });
  assert.equal(same, 1);
  assert.deepEqual(got.map((r) => [r.id, r.status, r.gotAt]), [["w", "own", "2026-12-28"]]);
  assert.deepEqual(added.map((r) => [r.id, r.artist, r.status, r.source]), [["n1", "New Band", "own", "file"]]);
});

test("sleeve art: iTunes answers come back at 600px, and only a sure match is taken", () => {
  const found = R.fromItunes({ results: [
    { artistName: "Someone Else", collectionName: "Long Player", artworkUrl100: "https://x/a/100x100bb.jpg", releaseDate: "2010-01-01T00:00:00Z" },
    { artistName: "Some Band", collectionName: "Long Player (Deluxe Edition)", artworkUrl100: "https://x/b/100x100bb.jpg", releaseDate: "2010-01-01T00:00:00Z" },
    { artistName: "Some Band", collectionName: "Other" },
  ] });
  assert.equal(found.length, 2);
  assert.equal(found[1].cover, "https://x/b/600x600bb.jpg");
  assert.equal(R.pickSleeve({ artist: "Band, Some", album: "Long Player" }, found)?.cover, "https://x/b/600x600bb.jpg");
  assert.equal(R.pickSleeve({ artist: "Nobody", album: "Long Player" }, found), null);
  assert.equal(R.pickSleeve({ artist: "Various Artists", album: "Long Player" }, found)?.cover, "https://x/a/600x600bb.jpg");
  assert.match(R.itunesUrl({ artist: "Various Artists", album: "Film (Soundtrack)" }), /term=Film$/);
});
