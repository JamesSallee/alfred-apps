import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";

const { varietyBrief, countedOutfits, turnQueue, waitsForMoment, seasonOf } = await import("../js/wardrobe-variety.js");

// Made-up rail. Today is Tuesday 8 December 2026.
const today = "2026-12-08";
const rail = [
  { id: "shirt", category: "Casual shirt", wears: ["2026-11-25"] },
  { id: "jumper", category: "Knitwear", wears: ["2026-11-20"] },
  { id: "chinos", category: "Chinos", wears: ["2026-11-25"] },
  { id: "jeans", category: "Jeans", wears: ["2026-11-25", "2026-12-07"] },
  { id: "boots", category: "Shoes" },
  { id: "tee", category: "T-shirt", wears: ["2026-10-01"] },
];
const days = {
  // Monday's Dress me: first outfit counts, the second only because he put it on the board.
  "2026-12-07": { outfits: [{ piece_ids: ["shirt", "chinos", "boots"] }, { piece_ids: ["jumper", "jeans"], boarded: true }] },
  // Last Thursday: second outfit neither worn, liked nor boarded, so its jumper doesn't count.
  "2026-12-03": { outfits: [{ piece_ids: ["shirt", "jeans"] }, { piece_ids: ["jumper", "chinos"] }] },
};
const outfitsOn = (d) => days[d];

test("only the first outfit, and ones he wore, liked or boarded, count as seen", () => {
  assert.deepEqual(countedOutfits({ outfits: [{ a: 1 }, { a: 2 }, { a: 3, rated: 1 }] }).map((o) => o.a), [1, 3]);
});

test("a shirt rests 7 days, a jumper 4, trousers 3; shoes may repeat", () => {
  const v = varietyBrief(rail, today, outfitsOn);
  const rest = Object.fromEntries(v.resting.map((r) => [r.id, r.free]));
  assert.equal(rest.shirt, "2026-12-14");   // suggested Monday, free next Monday
  assert.equal(rest.jumper, "2026-12-11");  // boarded Monday
  assert.equal(rest.chinos, "2026-12-10");
  assert.equal(rest.jeans, "2026-12-10");   // worn Monday
  assert.ok(!("boots" in rest));
});

test("the same top with the same trousers waits 14 days", () => {
  const v = varietyBrief(rail, today, outfitsOn);
  assert.deepEqual(v.pairs.sort(), ["jumper+jeans", "shirt+chinos", "shirt+jeans"]);
});

test("the morning note's outfit counts as seen", () => {
  const v = varietyBrief(rail, today, () => null, (d) => (d === "2026-12-08" ? ["tee"] : []));
  assert.ok(v.resting.some((r) => r.id === "tee" && r.free === "2026-12-15"));
});

test("a piece unseen for a month is asked for, about once a week", () => {
  const v = varietyBrief(rail, today, outfitsOn);
  assert.ok(v.unseen.includes("tee"));
  assert.equal(v.wantUnseen, true);
  // The note brought the tee back on Sunday, so no need again this week.
  const w = varietyBrief(rail, today, outfitsOn, (d) => (d === "2026-12-06" ? ["tee"] : []));
  assert.equal(w.wantUnseen, false);
});

test("everything gets a turn: never-seen first, then longest waiting, looking back past a month", () => {
  const ps = [
    { id: "flannel", category: "Casual shirt" },
    { id: "band", category: "T-shirt", seasons: ["Spring", "Summer", "Autumn"] },
    { id: "polo", category: "Polo", wears: ["2026-11-02"] },
    { id: "oxford", category: "Casual shirt" },
  ];
  // The oxford was suggested by Dress me back in October; the band T-shirt has never been seen.
  const old = { "2026-10-01": { outfits: [{ piece_ids: ["oxford"] }] } };
  const q = turnQueue(ps, today, ["2026-10-01"], (d) => old[d]);
  assert.deepEqual(q.map((t) => t.id), ["flannel", "band", "oxford", "polo"]);
  assert.equal(q[2].last, "2026-10-01");
  // The morning note counts too.
  const q2 = turnQueue(ps, today, ["2026-12-01"], () => null, (d) => (d === "2026-12-01" ? ["flannel"] : []));
  assert.equal(q2.at(-1).id, "flannel");
});

test("some things wait for their moment, and T-shirts aren't out of season in winter", () => {
  assert.equal(seasonOf("2026-12-29"), "Winter");
  assert.equal(waitsForMoment({ category: "Suit" }, today), true);
  assert.equal(waitsForMoment({ category: "Tie" }, today), true);
  assert.equal(waitsForMoment({ category: "Casual shirt", formality: "Formal" }, today), true);
  assert.equal(waitsForMoment({ category: "T-shirt", name: "No. 9 Teal football jersey" }, today), true);
  assert.equal(waitsForMoment({ category: "T-shirt", styles: ["gameday"] }, today), true);
  assert.equal(waitsForMoment({ category: "T-shirt", styles: ["gameday", "casual"] }, today), false);
  assert.equal(waitsForMoment({ category: "Shorts", seasons: ["Summer"] }, today), true);
  assert.equal(waitsForMoment({ category: "T-shirt", seasons: ["Summer"] }, today), false);
});

test("shoes, belts and coats seen in the last two days are asked to take turns", () => {
  const v = varietyBrief([...rail, { id: "belt", category: "Belt", wears: ["2026-12-01"] }], today, outfitsOn);
  assert.deepEqual(v.change, ["boots"]);
});
