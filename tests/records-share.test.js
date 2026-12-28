// The shared crate's rules (supabase/functions/records-share/share.js). Every record here is made up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crateFor, requestedIds, requestFrom, sameToken, MAX_OPEN } from "../supabase/functions/records-share/share.js";

const rows = [
  { key: "records/a", value: { artist: "Some Band", album: "Long Player", year: "2010", genres: ["Rock"], status: "own", seenLive: true, note: "private note", price: "£20", cover: "https://x/a.jpg" } },
  { key: "records/w", value: { artist: "Other Band", album: "Wanted", status: "someday" } },
  { key: "records/b", value: { artist: "Third", album: "Bad Cover", status: "own", cover: "javascript:alert(1)" } },
  { key: "requests/q1", value: { record: "a", name: "Sam", at: "2026-12-28T20:00:00Z" } },
];
const opts = { now: "2026-12-28T21:00:00Z", newId: () => "q2" };

test("guests see owned records only, with no notes, prices or odd links", () => {
  const c = crateFor(rows);
  assert.deepEqual(c.map((r) => r.id), ["a", "b"]);
  assert.deepEqual(c[0], { id: "a", artist: "Some Band", album: "Long Player", year: "2010", genres: ["Rock"], cover: "https://x/a.jpg", live: true });
  assert.equal(c[1].cover, "");
  assert.deepEqual(requestedIds(rows), ["a"]);
});

test("a request needs a name and a record in the crate; asking twice is fine and writes nothing", () => {
  assert.throws(() => requestFrom({ id: "a", name: "  " }, rows, opts), /Put your name/);
  assert.throws(() => requestFrom({ id: "w", name: "Jo" }, rows, opts), /isn't in the crate/);
  assert.equal(requestFrom({ id: "a", name: "sam" }, rows, opts), null);
  const r = requestFrom({ id: "a", name: " Jo\n ", note: "side two" }, rows, opts);
  assert.deepEqual(r, { key: "requests/q2", value: { record: "a", artist: "Some Band", album: "Long Player", name: "Jo", note: "side two", at: opts.now } });
  assert.equal(requestFrom({ id: "a", name: "x".repeat(99) }, rows, opts).value.name.length, 40);
});

test("too many requests waiting asks guests to hold off", () => {
  const busy = [...rows, ...Array.from({ length: MAX_OPEN }, (_, i) => ({ key: "requests/z" + i, value: { record: "b", name: "G" + i } }))];
  assert.throws(() => requestFrom({ id: "a", name: "Jo" }, busy, opts), /plenty of requests/);
});

test("tokens must match exactly", () => {
  assert.equal(sameToken("abc", "abc"), true);
  assert.equal(sameToken("abc", "abd"), false);
  assert.equal(sameToken("", ""), false);
  assert.equal(sameToken(undefined, "abc"), false);
});
