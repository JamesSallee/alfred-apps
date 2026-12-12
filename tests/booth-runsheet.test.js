// The recording-day run sheet: its clock and how far through a recording is. Made-up cues only.
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { clock, progress } from "../js/booth-runsheet.js";

test("the stopwatch reads m:ss, then h:mm:ss", () => {
  assert.equal(clock(0), "0:00");
  assert.equal(clock(65_400), "1:05");
  assert.equal(clock(3_725_000), "1:02:05");
  assert.equal(clock(-5), "0:00");
});

test("progress counts takes on songs and links only, and finds the next cue without one", () => {
  const cues = [{ id: "ready", kind: "ready" }, { id: "a", kind: "bit" }, { id: "b", kind: "song" }, { id: "c", kind: "bit" }, { id: "end", kind: "end" }];
  assert.deepEqual(progress(cues, {}), { done: 0, total: 3, next: 1 });
  assert.deepEqual(progress(cues, { a: { done: true } }), { done: 1, total: 3, next: 2 });
  const all = { a: { done: true }, b: { done: true }, c: { done: true } };
  assert.deepEqual(progress(cues, all), { done: 3, total: 3, next: -1 }, "all done");
});
