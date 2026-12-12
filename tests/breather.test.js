// The Breather (docs/superpowers/specs/2026-12-11-breather-design.md): content and the picker.
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { ERRANDS, WONDERS } from "../js/breather-data.js";

const fits = (e, m) => !e.months || e.months.includes(m);

test("there are enough errands and wonders that none repeats in a fortnight", () => {
  for (let m = 1; m <= 12; m++) {
    const all = ERRANDS.filter((e) => fits(e, m));
    assert.ok(all.length >= 40, `month ${m} has only ${all.length} errands`);
    assert.ok(all.filter((e) => e.kind !== "treat").length >= 30, `month ${m}: too few non-treat errands`);
  }
  assert.ok(WONDERS.length >= 60, `only ${WONDERS.length} wonders`);
});

test("ids are unique", () => {
  assert.equal(new Set(ERRANDS.map((e) => e.id)).size, ERRANDS.length);
  assert.equal(new Set(WONDERS.map((w) => w.id)).size, WONDERS.length);
});

test("content stays public-safe and short", () => {
  for (const x of [...ERRANDS, ...WONDERS]) {
    assert.doesNotMatch(x.text, /\b(meeting|work|office|boss|client|colleague)s?\b/i, x.id);
    assert.ok(x.text.length <= 140, `${x.id} is too long`);
  }
  for (const e of ERRANDS) assert.ok(["move", "look", "home", "treat"].includes(e.kind), e.id);
});

// ---------- The picker ----------
import { recentSeen, pickBreather, minutesLine, liftsFrom } from "../js/breather.js";

/** A repeatable stand-in for Math.random. */
const seeded = (s = 7) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const none = { errands: new Set(), wonders: new Set(), kinds: [], lastTreat: null };

test("recentSeen gathers the last 14 days' picks, latest kind first", () => {
  const days = {
    "2026-12-10": { seen: [{ errand: "sky", wonder: "venus", kind: "look", at: "2026-12-10T16:00:00Z" }] },
    "2026-12-11": { seen: [{ errand: "ice-cream", wonder: "otters", kind: "treat", at: "2026-12-11T16:00:00Z" },
                           { errand: "squats", wonder: "mona", kind: "move", at: "2026-12-11T16:05:00Z" }] },
    "2026-11-20": { seen: [{ errand: "red", wonder: "banana", kind: "look", at: "2026-11-20T16:00:00Z" }] },
  };
  const r = recentSeen(days, "2026-12-11");
  assert.deepEqual([...r.errands].sort(), ["ice-cream", "sky", "squats"]);
  assert.ok(!r.wonders.has("banana"));
  assert.equal(r.kinds[0], "move");
  assert.equal(r.lastTreat, "2026-12-11");
});

test("never repeats an errand or wonder seen in the last 14 days", () => {
  const rand = seeded();
  const recent = { errands: new Set(["red", "sky", "stairs", "piano"]), wonders: new Set(["venus", "otters", "mantis"]), kinds: [], lastTreat: null };
  for (let i = 0; i < 50; i++) {
    const p = pickBreather({ today: "2026-12-11", month: 12, recent, rand });
    assert.ok(!recent.errands.has(p.errand.id), p.errand.id);
    assert.ok(!recent.wonders.has(p.wonder.id), p.wonder.id);
  }
});

test("the same kind doesn't come twice running", () => {
  const rand = seeded(3);
  for (let i = 0; i < 100; i++) {
    const p = pickBreather({ today: "2026-12-11", month: 12, recent: { ...none, kinds: ["look"] }, rand });
    assert.notEqual(p.errand.kind, "look");
  }
});

test("the treat comes at most once a week", () => {
  const rand = seeded(11);
  const kinds = (lastTreat) => Array.from({ length: 300 }, () => pickBreather({ today: "2026-12-11", month: 12, recent: { ...none, lastTreat }, rand }).errand.kind);
  assert.ok(!kinds("2026-12-08").includes("treat"));
  assert.ok(kinds("2026-12-03").includes("treat"));
});

test("move errands use his own lifts, plain ones without", () => {
  const rand = seeded(5);
  const moves = [{ name: "Goblet squat", lb: 35 }];
  let lifted = 0;
  for (let i = 0; i < 300; i++) {
    const p = pickBreather({ today: "2026-12-11", month: 12, recent: none, moves, rand });
    assert.doesNotMatch(p.errand.text, /[{}]/);
    if (p.errand.text.includes("Goblet squat")) { lifted++; assert.match(p.errand.text, /35/); }
    const q = pickBreather({ today: "2026-12-11", month: 12, recent: none, moves: [], rand });
    assert.doesNotMatch(q.errand.text, /[{}]/);
  }
  assert.ok(lifted > 0);
});

test("Mara's errand names this week's game, and is skipped without one", () => {
  const rand = seeded(9);
  let named = 0;
  for (let i = 0; i < 400; i++) {
    const p = pickBreather({ today: "2026-12-11", month: 12, recent: none, mara: "Find it", rand });
    if (p.errand.id === "mara") { named++; assert.match(p.errand.text, /Find it/); }
    assert.notEqual(pickBreather({ today: "2026-12-11", month: 12, recent: none, mara: null, rand }).errand.id, "mara");
  }
  assert.ok(named > 0);
});

test("a curio is offered about one in four when there are some", () => {
  const rand = seeded(13);
  const curios = Array.from({ length: 30 }, (_, i) => ({ id: "c" + i, title: "Curio " + i }));
  let n = 0;
  for (let i = 0; i < 1000; i++) {
    const w = pickBreather({ today: "2026-12-11", month: 12, recent: none, curios, rand }).wonder;
    if (w.curio) { n++; assert.match(w.text, /^From your cabinet: “Curio \d+”$/); }
  }
  assert.ok(n >= 150 && n <= 350, `${n} curios`);
  for (let i = 0; i < 100; i++) assert.ok(!pickBreather({ today: "2026-12-11", month: 12, recent: none, curios: [], rand }).wonder.curio);
});

test("never comes back empty, even when everything was seen lately", () => {
  const recent = { errands: new Set(ERRANDS.map((e) => e.id)), wonders: new Set(WONDERS.map((w) => w.id)), kinds: ["look"], lastTreat: "2026-12-10" };
  const p = pickBreather({ today: "2026-12-11", month: 12, recent, rand: seeded() });
  assert.ok(p.errand?.text && p.wonder?.text);
  assert.doesNotMatch(p.errand.text, /[{}]/);
});

test("month-limited errands only in their months", () => {
  const rand = seeded(17);
  for (let i = 0; i < 400; i++) {
    const p = pickBreather({ today: "2026-07-11", month: 7, recent: none, rand });
    assert.notEqual(p.errand.id, "snow");
  }
});

test("minutesLine says how long, or ten minutes when it doesn't know", () => {
  assert.equal(minutesLine(14), "14 minutes. The desk will keep.");
  assert.equal(minutesLine(null), "Ten minutes. The desk will keep.");
});

test("liftsFrom takes the latest weight per move, heaviest tier", () => {
  const rows = {
    "log/a": { moves: { "Goblet squat": { 1: { lb: 25 }, 2: { lb: 30 } } }, saved_at: "2026-12-01T10:00:00Z" },
    "log/b": { moves: { "Goblet squat": { 1: { lb: 35 } }, "Row": { 1: { lb: 20 } } }, saved_at: "2026-12-08T10:00:00Z" },
    "log/c": { skipped: true, saved_at: "2026-12-09T10:00:00Z" },
    "workouts/x": { title: "not a log" },
  };
  assert.deepEqual(liftsFrom(rows).sort((a, b) => a.name.localeCompare(b.name)), [{ name: "Goblet squat", lb: 35 }, { name: "Row", lb: 20 }]);
  assert.deepEqual(liftsFrom({}), []);
});

import { curiosFrom, maraGame } from "../js/breather.js";
import { weekOf, game } from "../js/clubhouse.js";

test("curiosFrom keeps the cabinet's curiosities, not wants, sites or the feed", () => {
  const rows = {
    "items/a": { kind: "curio", title: "A map of every lighthouse", drawer: "Maps" },
    "items/b": { kind: "curio", title: "Socks", drawer: "Wants & gifts" },
    "items/c": { kind: "curio", title: "A site", drawer: "Websites" },
    "items/d": { kind: "curio", title: "From the feed", drawer: "From the feed" },
    "items/e": { kind: "read", title: "A long read" },
    "items/f": { kind: "curio", title: "", drawer: "Odd" },
    "settings": { drawers: [] },
  };
  assert.deepEqual(curiosFrom(rows), [{ id: "a", title: "A map of every lighthouse" }]);
});

test("maraGame names one of this week's games from the Clubhouse", () => {
  const wk = weekOf("2026-12-11", {});
  assert.equal(maraGame("2026-12-11", {}, () => 0), game(wk.focus[0]).name);
  assert.ok(wk.focus.map((id) => game(id).name).includes(maraGame("2026-12-11", {}, () => 0.99)));
});

import { BREATHER_ART } from "../js/fx-breather.js";

test("every kind of errand, and a curio, has its drawing", () => {
  for (const kind of new Set([...ERRANDS.map((e) => e.kind), "curio"])) {
    assert.match(BREATHER_ART[kind] || "", /<path|<circle|<rect/, kind);
  }
});

import { curioLink } from "../js/breather.js";

test("a wonder from the cabinet links to that piece in the Reading Room", () => {
  assert.equal(curioLink("curio:abc 1"), "reading.html?curio=abc%201");
  assert.equal(curioLink("venus"), null);
});
