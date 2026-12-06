import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSpoken, isGroceryLine } from "../supabase/functions/alfred-gtasks/groceries.js";

const lists = [{ id: "weekly", name: "Weekly shop" }, { id: "65411347", name: "CVS" }, { id: "f4fc7221", name: "Home Depot", pantry: false }];
const names = (line, o = {}) => parseSpoken(line, { lists, ...o }).map((i) => i.name);

test("one item goes to Weekly shop with a guessed aisle", () => {
  assert.deepEqual(parseSpoken("milk", { lists }), [{ name: "Milk", qty: "", list: "weekly", aisle: "Dairy & eggs" }]);
});

test("splits on and, commas and plus, keeping pairs whole", () => {
  assert.deepEqual(names("milk and eggs"), ["Milk", "Eggs"]);
  assert.deepEqual(names("bananas, bread, plus coffee"), ["Bananas", "Bread", "Coffee"]);
  assert.deepEqual(names("mac and cheese and salt and vinegar crisps"), ["Mac and cheese", "Salt and vinegar crisps"]);
});

test("quantities and filler words", () => {
  const [a, b] = parseSpoken("2 lemons and some oat milk", { lists });
  assert.equal(a.qty, "2"); assert.equal(a.name, "Lemons");
  assert.equal(b.name, "Oat milk"); assert.equal(b.qty, "");
});

test("naming a list sends it there and drops the name", () => {
  assert.deepEqual(parseSpoken("CVS toothpaste", { lists }).map((i) => [i.name, i.list]), [["Toothpaste", "65411347"]]);
  assert.deepEqual(parseSpoken("toothpaste and floss from CVS", { lists }).map((i) => i.list), ["65411347", "65411347"]);
  assert.deepEqual(parseSpoken("screws for home depot", { lists }).map((i) => [i.name, i.list]), [["Screws", "f4fc7221"]]);
});

test("lead-ins and tails are dropped", () => {
  assert.deepEqual(names("Groceries: milk"), ["Milk"]);
  assert.deepEqual(names("shopping list eggs"), ["Eggs"]);
  assert.deepEqual(names("eggs to my shopping list"), ["Eggs"]);
  assert.deepEqual(names("Groceries"), []);
});

test("remembered aisle moves and renamed categories win", () => {
  const categories = [{ name: "Fruit & veg", base: "Produce" }, { name: "Dairy & eggs", base: "Dairy & eggs" }, { name: "Misc", base: "Other" }];
  assert.equal(parseSpoken("apples", { lists, categories })[0].aisle, "Fruit & veg");
  assert.equal(parseSpoken("widgets", { lists, categories })[0].aisle, "Misc");
  assert.equal(parseSpoken("oat milk", { lists, categories, aisles: { "oat milk": "Misc" } })[0].aisle, "Misc");
});

test("duplicates in one line are dropped", () => {
  assert.deepEqual(names("eggs and egg"), ["Eggs"]);
});

test("My Tasks lines are groceries only with a lead-in", () => {
  assert.ok(isGroceryLine("Groceries: milk"));
  assert.ok(isGroceryLine("shopping list eggs"));
  assert.ok(!isGroceryLine("Groceries"));
  assert.ok(!isGroceryLine("Buy stamps"));
  assert.ok(isGroceryLine("Shopping: bread"));
  assert.ok(!isGroceryLine("Shopping for a present"));
});
