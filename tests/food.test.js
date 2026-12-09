import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";

const F = await import("../js/food-core.js");
const { addDays } = await import("../js/dates.js");

// Made-up figures throughout.
const settings = F.setTargets(F.setTargets({}, "2026-11-01", { kcal: 2000, protein: 150, carbs: 200, fat: 70 }),
  "2026-12-01", { kcal: 1800, protein: 160, carbs: 170, fat: 60 });

test("each day keeps the targets in force on it", () => {
  assert.equal(F.targetsOn(settings, "2026-11-20").kcal, 2000);
  assert.equal(F.targetsOn(settings, "2026-12-08").kcal, 1800);
  assert.equal(F.targetsOn(settings, "2026-10-01"), null);
  // Setting again on the same day replaces that day's entry rather than adding a second.
  assert.equal(F.setTargets(settings, "2026-12-01", { kcal: 1850 }).targets.length, 2);
});

test("totals apply each entry's portion and count estimates", () => {
  const t = F.dayTotals([
    { name: "Yogurt", kcal: 150, protein: 15, carbs: 10, fat: 5 },
    { name: "Burrito bowl", kcal: 800, protein: 40, carbs: 90, fat: 30, soft: true, portion: 0.5 },
  ]);
  assert.deepEqual(t, { kcal: 550, protein: 35, carbs: 55, fat: 20, n: 2, soft: 1 });
});

test("what's left reads plainly, over or under", () => {
  const l = F.left({ kcal: 1260, protein: 122, carbs: 0, fat: 0 }, { kcal: 1800, protein: 160, carbs: 170, fat: 60 });
  assert.equal(F.leftWords(l), "540 kcal and 38 g protein left");
  assert.equal(F.leftWords(F.left({ kcal: 1920, protein: 170 }, { kcal: 1800, protein: 160 })), "120 kcal over");
  assert.equal(F.leftWords(F.left({ kcal: 1700, protein: 170 }, { kcal: 1800, protein: 160 })), "100 kcal left, protein done");
});

test("the usual list counts repeats by name and keeps combos whole", () => {
  let usual = {};
  for (const name of ["Greek yogurt", "greek  yogurt (2%)", "Banana"]) {
    const { id, row } = F.bumpUsual(usual, { name, kcal: 100, protein: 10, carbs: 5, fat: 2, source: "manual" }, 1);
    usual = { ...usual, [id]: row };
  }
  assert.equal(usual["greek-yogurt"].uses, 2);
  const c = F.combo("Weekday breakfast", [{ name: "Yogurt", kcal: 150, protein: 15, carbs: 10, fat: 5 }, { name: "Berries", kcal: 50, protein: 1, carbs: 12, fat: 0, soft: true }]);
  assert.equal(c.kcal, 200);
  assert.equal(c.items.length, 2);
  assert.equal(c.soft, true);
  assert.equal(F.usualList([{ name: "a", uses: 1 }, { name: "b", uses: 3 }])[0].name, "b");
});

test("Open Food Facts products become per-100 g figures and a serving", () => {
  const p = F.fromOpenFoodFacts({ product_name: "Oat bar", brands: "Acme, Acme Foods", serving_size: "1 bar (40 g)", serving_quantity: 40,
    nutriments: { "energy-kcal_100g": 400, proteins_100g: 10, carbohydrates_100g: 60, fat_100g: 12 } });
  assert.equal(p.name, "Acme Oat bar");
  assert.deepEqual(F.per100ToPortion(p.per100, p.serving.grams), { kcal: 160, protein: 4, carbs: 24, fat: 5 });
  assert.equal(F.fromOpenFoodFacts({ product_name: "x", nutriments: {} }), null);
});

test("answering the oil question adds its own estimate", () => {
  const items = F.applyAnswer([{ name: "Stir fry", kcal: 500 }], { label: "Yes, a fair bit", add: { name: "Cooking oil", kcal: 120, fat: 14 } });
  assert.equal(items.length, 2);
  assert.equal(items[1].soft, true);
  assert.equal(F.applyAnswer(items, { label: "No" }).length, 2);
});

test("the week strip leaves unlogged days empty, not zero", () => {
  const food = { "2026-12-08": { entries: [{ kcal: 1700, protein: 150 }] } };
  const rows = F.weekRows((d) => food[d], settings, "2026-12-08", addDays);
  assert.equal(rows.length, 7);
  assert.equal(rows[6].kcal, 1700);
  assert.equal(rows[6].target, 1800);
  assert.equal(rows[0].kcal, null);
});

test("recipes that fit: within the calories left, most protein first", () => {
  const m = { a: { kcal: 400, protein: 30 }, b: { kcal: 450, protein: 45 }, c: { kcal: 900, protein: 60 } };
  const fit = F.recipesThatFit([{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }], (id) => m[id], { kcal: 540, protein: 38 });
  assert.deepEqual(fit.map((x) => x.r.id), ["b", "a"]);
  assert.deepEqual(F.recipesThatFit([{ id: "a" }], (id) => m[id], { kcal: -20 }), []);
});

test("units: a food's own cup sets its density; without one, liquids count as water", () => {
  // Made-up portions.
  const milk = F.unitsFor([{ label: "1 cup", grams: 244 }]);
  assert.equal(milk[0].label, "1 cup");
  assert.equal(Math.round(milk.find((u) => u.id === "cup").grams), 244);
  assert.equal(Math.round(milk.find((u) => u.id === "tbsp").grams), 15);
  assert.equal(milk.find((u) => u.id === "cup").guess, false);
  const packet = F.unitsFor([{ label: "1 cup (240ml)", grams: 250 }]);
  assert.equal(Math.round(packet.find((u) => u.id === "cup").grams), 250);
  const half = F.densityOf([{ label: "1/2 cup", grams: 60 }]);
  assert.equal(Math.round(half * 240), 120);
  const none = F.unitsFor([{ label: "1 bar", grams: 40 }]);
  assert.equal(none.find((u) => u.id === "cup").grams, 240);
  assert.equal(none.find((u) => u.id === "cup").guess, true);
  assert.equal(none.at(-1).id, "g");
});
