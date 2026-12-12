// Episode covers: the ChatGPT prompt and the title's line breaks. Made-up episodes only.
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { coverPrompt, wrap } from "../js/booth-cover.js";

test("the prompt carries the episode, the season and a fixed style, and asks for no lettering", () => {
  const p = coverPrompt({ title: "Snow Days", summary: "Four songs  for\nstaying in.", publish: "2027-01-15" }, { songs: ["Song A", "Song B"] });
  assert.match(p, /"Snow Days"/);
  assert.match(p, /Four songs for staying in\./, "whitespace tidied");
  assert.match(p, /January/); assert.match(p, /winter/);
  assert.match(p, /screen-print/);
  assert.match(p, /Don't include any words, letters/);
  assert.match(p, /"Song A", "Song B"/);
});

test("no summary, no songs: still a whole prompt; a long summary is cut", () => {
  const p = coverPrompt({ title: "" }, { date: new Date(2026, 6, 4) });
  assert.match(p, /"Untitled"/); assert.match(p, /summer/); assert.doesNotMatch(p, /songs are/);
  assert.ok(coverPrompt({ title: "x", summary: "y".repeat(2000) }).length < 1400);
});

test("titles wrap to the width and stop at two lines with an ellipsis", () => {
  const ctx = { measureText: (t) => ({ width: t.length * 10 }) }; // 10 px a character
  assert.deepEqual(wrap(ctx, "Snow Days", 200), ["Snow Days"]);
  assert.deepEqual(wrap(ctx, "The long way round the houses", 120), ["The long way", "round the…"]);
  assert.deepEqual(wrap(ctx, "Supercalifragilistic", 50), ["Supercalifragilistic"], "one long word stays whole");
});

test("every frame has a drawing and a name", async () => {
  const { FRAMES } = await import("../js/booth-cover.js");
  assert.deepEqual(FRAMES.map(([id]) => id), ["tape", "polaroid", "record", "dial", "stamp"]);
  assert.ok(FRAMES.every(([, nm]) => nm));
});
