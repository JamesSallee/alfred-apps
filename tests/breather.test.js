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
