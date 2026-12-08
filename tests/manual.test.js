import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeStore } from "./setup.js";
import { terms, prepare, search, correct, snippet, chapterOf, bookmarks, FACTS, SOURCES } from "../js/manual.js";
import { CARS } from "../js/garage.js";

// A made-up manual: a contents page, and a few pages in a carmaker's words.
const pages = [
  { page: 2, text: "Contents Instruments 55 Malfunction indicator lamp 58 Tire pressure 336 Fuses 360 Engine oil 306 Index 401" },
  { page: 58, text: "Malfunction Indicator Lamp. If this indicator comes on while driving, there is a problem with the emissions control system. Have the vehicle checked by a dealer." },
  { page: 306, text: "Engine Oil. Use SAE 5W-20 oil. Check the engine oil level every time you fill the fuel tank." },
  { page: 336, text: "Inflation. Keep the tires properly inflated. Check tire pressure monthly with a gauge, when the tires are cold." },
  { page: 360, text: "Fuses. The interior fuse box is under the dashboard. Replacing a fuse: turn the ignition off." },
  { page: 361, text: "Fuse locations. The under-hood fuse box is next to the battery." },
];
const sections = [{ title: "Instruments and Controls", page: 55 }, { title: "Engine Oil", page: 306 }, { title: "Fuses", page: 360 }];
const idx = prepare(pages, sections);

test("an everyday phrase finds the manual's own words", () => {
  const r = search(idx, "what does the check engine light mean?");
  assert.equal(r.hits[0].page, 58);
  assert.match(r.hits[0].snippet, /Malfunction Indicator/);
});

test("British words and plurals find American pages", () => {
  assert.equal(search(idx, "tyre pressure").hits[0].page, 336);
  assert.equal(search(idx, "fuses").hits[0].page, 360);
});

test("contents pages sink below the page that answers", () => {
  const r = search(idx, "engine oil");
  assert.equal(r.hits[0].page, 306);
  assert.equal(r.hits[0].heading, "Engine Oil");
  assert.ok(r.hits.findIndex((h) => h.page === 2) > 0);
});

test("a misspelling is put right from the manual's own words", () => {
  assert.equal(correct("malfuntion", idx.vocab), "malfunction");
  const r = search(idx, "dashbord fuse");
  assert.equal(r.corrected, "dashboard fuse");
  assert.equal(r.hits[0].page, 360);
});

test("if no page has every word, any will do; nothing at all is empty", () => {
  assert.ok(search(idx, "fuse sunroof").hits.length > 0);
  assert.equal(search(idx, "").hits.length, 0);
  assert.equal(search(prepare([]), "oil").hits.length, 0);
  assert.deepEqual(terms("how do I check the"), []);
});

test("snippets centre on the first match; chapters come from the last section started", () => {
  assert.match(snippet("a ".repeat(200) + "battery here", ["battery"]), /^….*battery here$/);
  assert.equal(chapterOf(sections, 58), "Instruments and Controls");
  assert.equal(chapterOf(sections, 361), "Fuses");
  assert.equal(chapterOf(sections, 10), null);
});

test("bookmarks are per car and in page order", () => {
  const st = fakeStore({ "manual/accord/360": { label: "Fuses" }, "manual/accord/58": { label: "" }, "manual/forester/12": { label: "x" } });
  assert.deepEqual(bookmarks(st, "accord").map((b) => b.page), [58, 360]);
});

test("every car has a source and quick facts, and nothing personal is in them", () => {
  for (const c of CARS) {
    assert.ok(SOURCES[c.id]?.pdf || SOURCES[c.id]?.page, c.id);
    assert.ok(FACTS[c.id]?.length, c.id);
    for (const f of FACTS[c.id]) assert.ok(f.label && f.q);
  }
  assert.doesNotMatch(JSON.stringify({ SOURCES, FACTS }), /\b[A-HJ-NPR-Z0-9]{17}\b/); // no VIN
});
