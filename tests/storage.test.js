// The offline-copy line in the sync sheet (storageReport in js/sync.js). Made-up rows only.
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";

const { storageReport } = await import("../js/sync.js");

test("counts each app's offline copy and the changes waiting to send", () => {
  localStorage.setItem("alfred:training:cache", JSON.stringify({ rows: { a: { value: "x".repeat(1000) } } }));
  localStorage.setItem("alfred:training:outbox", JSON.stringify({ "food/2026-01-01": {}, "food/2026-01-02": {} }));
  localStorage.setItem("alfred:ledger:cache", JSON.stringify({ rows: {} }));
  localStorage.setItem("something-else", "y");
  const r = storageReport();
  assert.equal(r.byApp[0].app, "training", "the biggest first");
  assert.ok(r.byApp[0].bytes > 2000, "text counts two bytes a character");
  assert.equal(r.waiting, 2);
  assert.ok(r.bytes > r.byApp.reduce((a, x) => a + x.bytes, 0), "other keys count towards the total too");
  assert.equal(r.trouble, null);
});
