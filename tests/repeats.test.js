// Repeats (js/repeats-core.js): routes matched by fingerprint, classes by class id. Made-up figures only.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as P from "../js/repeats-core.js";

const fp = (dirs, cell = "0a1b2c3d", loop = true) => ({ cell, dirs, loop });
const walk = (id, start, distanceM, dirs, extra = {}) => ({ id, start, kind: "walk", minutes: 40, distanceM, fp: fp(dirs), ...extra });

test("the same loop twice is a repeat; a different start cell or a different shape isn't", () => {
  const a = walk("a", "2026-03-01T14:00:00Z", 3200, "aabbccddeeff");
  const b = walk("b", "2026-03-08T14:00:00Z", 3300, "aabbccddeefh"); // two headings off, 3% longer
  const elsewhere = { ...walk("c", "2026-03-09T14:00:00Z", 3200, "aabbccddeeff"), fp: fp("aabbccddeeff", "ffffffff") };
  const other = walk("d", "2026-03-10T14:00:00Z", 3200, "hhggffeeddcc");
  assert.ok(P.sameRoute(a, b));
  assert.ok(!P.sameRoute(a, elsewhere));
  assert.ok(!P.sameRoute(a, other));
  assert.ok(!P.sameRoute(a, { ...b, distanceM: 4200 }), "much longer is another route");
  const routes = P.groupRoutes([b, other, a, elsewhere]);
  assert.equal(routes.length, 1);
  assert.deepEqual(routes[0].sessions.map((s) => s.id), ["a", "b"]);
  assert.equal(routes[0].firstAt, "2026-03-01T14:00:00Z");
  assert.ok(!JSON.stringify(routes[0]).match(/lat|lon/), "nothing that draws a map");
});

test("a named route keeps its id and name", () => {
  const known = [{ id: "r-a", name: "The usual loop", kind: "walk", distanceM: 3200, fingerprint: fp("aabbccddeeff") }];
  const routes = P.groupRoutes([walk("x", "2026-04-01T14:00:00Z", 3150, "aabbccddeeff"), walk("y", "2026-04-02T14:00:00Z", 3250, "aabbccddeeff")], known);
  assert.equal(routes[0].id, "r-a");
  assert.equal(routes[0].name, "The usual loop");
});

test("heart rate is only compared at about the same pace", () => {
  const s = (start, pace, hr) => walk(start, start, 3200, "aabbccddeeff", { paceSPerKm: pace, hrAvg: hr });
  assert.equal(P.hrAtPace([s("2026-03-01", 700, 110), s("2026-03-08", 900, 96)]), null, "a slow, sniffy walk isn't compared");
  const c = P.hrAtPace([s("2026-03-01", 700, 110), s("2026-03-05", 900, 96), s("2026-03-08", 710, 104)]);
  assert.equal(c.then.start, "2026-03-01");
  assert.equal(c.diff, -6);
});

test("Peloton classes taken more than once line up, oldest first", () => {
  const w = (id, class_id, start) => ({ id, class_id, start, title: "45 min Power Zone" });
  const out = P.classRepeats([w("1", "c1", "2026-03-02"), w("2", "c2", "2026-03-03"), w("3", "c1", "2026-03-20"), w("4", null, "2026-03-21")]);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].attempts.map((x) => x.id), ["1", "3"]);
});

test("pace and distance in miles", () => {
  assert.equal(P.paceMi(700), "18:47 /mi");
  assert.equal(P.miles(3219), "2.0 mi");
});
