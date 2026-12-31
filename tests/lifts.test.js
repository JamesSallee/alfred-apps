// One dumbbell or two (js/lifts-core.js). Made-up moves and weights only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { usualHeld, liftLine, heldFor } from "../js/lifts-core.js";

test("one-dumbbell moves are known by name; everything else is a pair", () => {
  assert.equal(usualHeld("Goblet Squat"), 1);
  assert.equal(usualHeld("Single Arm Row"), 1);
  assert.equal(usualHeld("Dumbbell Swing"), 1);
  assert.equal(usualHeld("Dumbbell Squat"), 2);
  assert.equal(usualHeld("Overhead Press"), 2);
});

test("the unusual way gets its own line; the usual way and unmarked old logs share the move's line", () => {
  assert.equal(liftLine("Dumbbell Squat", 2), "Dumbbell Squat");
  assert.equal(liftLine("Dumbbell Squat", null), "Dumbbell Squat");
  assert.equal(liftLine("Dumbbell Squat", 1), "Dumbbell Squat · one dumbbell");
  assert.equal(liftLine("Goblet Squat", 1), "Goblet Squat");
  assert.equal(liftLine("Goblet Squat", 2), "Goblet Squat · two dumbbells");
});

test("the switch starts on this class's saved count, then the last choice for the move, then the usual", () => {
  const hist = [
    { move: "Dumbbell Squat", held: 1 },
    { move: "Dumbbell Squat", held: null },
    { move: "Overhead Press", held: 2 },
  ];
  assert.equal(heldFor("Dumbbell Squat", { saved: { heavy: { lb: 20, held: 2 } }, hist }), 2);
  assert.equal(heldFor("Dumbbell Squat", { hist }), 1, "an unmarked later log doesn't erase the last choice");
  assert.equal(heldFor("Goblet Squat", { hist }), 1);
  assert.equal(heldFor("Chest Press", {}), 2);
});
