// The touches' data and sums (WHIMSY.md): the day's surprise, game days, and what the tank keeps.
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { SURPRISES, MONTHS, pickSurprise, isGameDay, GAME_DAY } from "../js/whimsy-data.js";
import { keepsakes } from "../js/fx-aquarium.js";
import { TOUCHES } from "../js/whimsy.js";

test("every month has enough surprises that none comes round within a fortnight", () => {
  for (let m = 1; m <= 12; m++) {
    const n = SURPRISES.filter((s) => !s.months || s.months.includes(m)).length;
    assert.ok(n >= 14, `month ${m} has only ${n} surprises`);
    assert.ok(MONTHS[m]?.sprig, `month ${m} needs a sprig`);
  }
});

test("the day's surprise is the same all day, changes the next day, and fits the month", () => {
  const a = pickSurprise(new Date(2026, 11, 4, 8)), b = pickSurprise(new Date(2026, 11, 4, 22)), c = pickSurprise(new Date(2026, 11, 5, 8));
  assert.equal(a, b);
  assert.notEqual(a, c);
  for (let d = 1; d <= 31; d++) { const s = pickSurprise(new Date(2026, 6, d)); assert.ok(!s.months || s.months.includes(7)); }
  // No repeats within any fortnight of December.
  const seen = Array.from({ length: 14 }, (_, i) => pickSurprise(new Date(2026, 11, 10 + i)).text);
  assert.equal(new Set(seen).size, 14);
});

test("a Dolphins game on the calendar makes it game day", () => {
  assert.equal(isGameDay({ events: [{ title: "Dolphins at Jets" }] }), true);
  assert.equal(isGameDay({ events: [{ title: "Walk Mara" }] }), false);
  assert.equal(isGameDay(undefined), false);
  assert.equal(pickSurprise(new Date(2026, 11, 6), { gameDay: true }), GAME_DAY);
});

test("the tank keeps a plant for every seven active days, never more than twelve, and only ever gains", () => {
  const days = {};
  const d = new Date(2026, 9, 1);
  for (let i = 0; i < 64; i++) { const k = `2026-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; days[k] = { done: { piano: true } }; d.setDate(d.getDate() + 1); }
  const k1 = keepsakes(days, "2026-12-03");
  assert.equal(k1.plants, 9);
  assert.equal(k1.rare, true);
  // A quiet fortnight later: the plants stay, only the visitor leaves.
  const k2 = keepsakes(days, "2026-12-31");
  assert.equal(k2.plants, 9);
  assert.equal(k2.rare, false);
  assert.equal(keepsakes({}, "2026-12-03").plants, 0);
  assert.equal(keepsakes({ "2026-12-01": { done: {} } }, "2026-12-03").plants, 0);
});

test("every touch has a name, a place and a default, and Sounds starts off", () => {
  const ids = TOUCHES.map((t) => t[0]);
  assert.equal(new Set(ids).size, ids.length);
  for (const t of TOUCHES) assert.ok(t[1] && t[2] && typeof t[3] === "boolean");
  assert.equal(TOUCHES.find((t) => t[0] === "sound")[3], false);
});

test("no element class collides with a switch class (html.w-<touch>)", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  const root = new URL("../", import.meta.url);
  const files = [...readdirSync(root).filter((f) => f.endsWith(".html")), ...readdirSync(new URL("js/", root)).filter((f) => f.endsWith(".js")).map((f) => "js/" + f), "css/base.css"];
  for (const [id] of TOUCHES) {
    const bad = new RegExp(`(^|[^\\w-])(?<!html)\\.w-${id}(?![\\w-])|className\\s*=\\s*["'\`]w-${id}["'\` ]`);
    for (const f of files) {
      const lines = readFileSync(new URL(f, root), "utf8").split("\n").filter((l) => bad.test(l) && !/html\.w-/.test(l.slice(0, l.search(new RegExp(`\\.w-${id}`)) + 1)));
      assert.deepEqual(lines, [], `${f} uses .w-${id} for an element; that class is the "${id}" switch on <html>`);
    }
  }
});

test("on a dark page the Study scene keeps evening hours by day, and real night stays night", async () => {
  const { sceneHour } = await import("../js/fx-study-scene.js");
  assert.equal(sceneHour(10, false), 10, "a light page keeps the clock");
  assert.ok(sceneHour(10, true) > 17, "mid-morning on a dark page is early evening");
  assert.equal(sceneHour(21, true), 21, "night is night either way");
  assert.equal(sceneHour(3, true), 3);
});

test("every room has a banner drawing and a colour, and the colours are all different", async () => {
  const { ART } = await import("../js/fx-banner.js");
  const { ROOMS } = await import("../js/registry.js");
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../css/base.css", import.meta.url), "utf8");
  const colours = ROOMS.map((r) => {
    assert.ok(ART[r.id], `${r.id} has no drawing in js/fx-banner.js`);
    const m = css.match(new RegExp(`\\[data-room="${r.id}"\\]\\{--room:(#[0-9a-f]{6})\\}`));
    assert.ok(m, `${r.id} has no --room in css/base.css`);
    return m[1];
  });
  assert.equal(new Set(colours).size, colours.length);
});
