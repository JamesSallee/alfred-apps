import { test } from "node:test";
import assert from "node:assert/strict";
import { shelfLife, moreDays } from "../js/shelf.js";

const s = (n) => shelfLife(n);

test("frozen things go in the freezer with no date", () => {
  for (const n of ["Trader Joe’s BBQ pork fried rice", "Chicken nuggets", "Frozen brussels sprouts", "Oreo mint ice cream", "Frozen pizza dough"]) {
    assert.deepEqual([s(n).where, s(n).days], ["freezer", null], n);
  }
});

test("tins, snacks and condiments get no date, whatever food word is in them", () => {
  for (const n of ["Albacore tuna", "Tuna in water", "White cheddar popcorn", "Bread and butter pickles", "Peanut butter", "Chicken ramen broth", "Egg noodles", "Coconut milk", "Garlic powder", "Butter beans"]) {
    assert.equal(s(n).days, null, n);
  }
  assert.equal(s("White cheddar popcorn").where, "cupboard");
  assert.equal(s("Albacore tuna").where, "cupboard");
});

test("fresh food gets a date that fits it", () => {
  const days = (n) => s(n).days;
  assert.equal(days("Butter"), 60);
  assert.equal(days("Eggs"), 28);
  assert.equal(days("Parmesan wedge (2 oz)"), 45);
  assert.equal(days("Shredded cheese"), 21);
  assert.equal(days("Low moisture mozzarella"), 21);
  assert.equal(days("Greek yogurt"), 14);
  assert.equal(days("Ground turkey"), 2);
  assert.equal(days("Strawberries"), 4);
  assert.equal(days("Lemon"), 21);
  assert.equal(days("Green beans"), 5);
  assert.equal(days("Eggnog!"), 7);
  assert.equal(days("lenders bagels (egg flavor)"), 5);
  assert.deepEqual([s("Farm potatoes").where, days("Farm potatoes")], ["cupboard", 21]);
  assert.deepEqual([s("Onions").where, days("Onions")], ["cupboard", 30]);
});

test("unknown things fall back to the aisle guess", () => {
  assert.equal(s("Mucinex DM"), null);
});

test("still good gives a couple of days to quick things and a week to the rest", () => {
  assert.equal(moreDays("Strawberries"), 2);
  assert.equal(moreDays("Butter"), 7);
  assert.equal(moreDays("Mystery jar"), 7);
});
