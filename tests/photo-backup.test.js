// The weekly photo copy to the NAS: the function's checks (supabase/functions/photo-backup/backup.js) and the
// Journal's backup check (js/journal-core.js). Every file and photo here is made up.
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { BUCKETS, md5Of, cleanPath, fileRow, cleanAsk, cleanReport } from "../supabase/functions/photo-backup/backup.js";
const J = await import("../js/journal-core.js");

test("the four buckets with no other copy, and only plain MD5 eTags count as checksums", () => {
  assert.deepEqual(BUCKETS, ["journal", "wardrobe", "booth", "garage"]);
  assert.equal(md5Of('"0CC175B9C0F1B6A831C399E269772661"'), "0cc175b9c0f1b6a831c399e269772661");
  assert.equal(md5Of('"0cc175b9c0f1b6a831c399e269772661-3"'), "");
  assert.equal(md5Of(undefined), "");
});

test("a path never climbs out of the owner's folder", () => {
  assert.equal(cleanPath("covers/ep1"), "covers/ep1");
  assert.equal(cleanPath("pabc-f"), "pabc-f");
  for (const bad of ["", "/x", "x/", "../x", "a/../b", "a//b", "a b", "a?b", "x".repeat(301)]) assert.equal(cleanPath(bad), null, bad);
});

test("Storage's list entries become file rows; folders don't", () => {
  const obj = { id: "u1", name: "pabc-f", updated_at: "2026-12-20T10:00:00Z", metadata: { size: 1234, eTag: '"0cc175b9c0f1b6a831c399e269772661"' } };
  assert.deepEqual(fileRow("journal", "", obj), { bucket: "journal", path: "pabc-f", size: 1234, md5: "0cc175b9c0f1b6a831c399e269772661", updated: "2026-12-20T10:00:00Z" });
  assert.equal(fileRow("booth", "covers", obj).path, "covers/pabc-f");
  assert.equal(fileRow("booth", "", { id: null, name: "covers" }), null);
});

test("the NAS may only ask for known buckets, clean paths and 100 files at a time", () => {
  assert.deepEqual(cleanAsk([{ bucket: "wardrobe", path: "a1.jpg", extra: 1 }]), [{ bucket: "wardrobe", path: "a1.jpg" }]);
  assert.throws(() => cleanAsk([{ bucket: "avatars", path: "x" }]), /Unknown bucket/);
  assert.throws(() => cleanAsk([{ bucket: "journal", path: "../other/x" }]), /plain file/);
  assert.throws(() => cleanAsk(Array(101).fill({ bucket: "journal", path: "x" })), /100/);
  assert.throws(() => cleanAsk("x"), /list/);
});

test("a run's report keeps whole, non-negative numbers only", () => {
  assert.deepEqual(cleanReport({ files: "12", bytes: 3e6, copied: 2.7, kept: -1, problems: "x", note: "hi" }, "T"),
    { at: "T", files: 12, bytes: 3000000, copied: 2, kept: 0, problems: 0 });
});

test("a backup file's name gives the photo and which copy; anything else is skipped", () => {
  assert.deepEqual(J.backupPhotoName("journal/pmj1abcXy9x-t"), { id: "pmj1abcXy9x", kind: "t" });
  assert.deepEqual(J.backupPhotoName("pmj1abc-f"), { id: "pmj1abc", kind: "f" });
  for (const bad of ["manifest.tsv", "pmj1abc-x", "pmj1abc.jpg", ".DS_Store", ""]) assert.equal(J.backupPhotoName(bad), null, bad);
});

test("a sealed copy opens with the key and not without it, and the check reads plainly", async () => {
  const { key } = await J.createJournal("kettle walrus gravel lantern plum", { iterations: 1000 });
  const other = (await J.createJournal("cedar canoe chalk cherry camel", { iterations: 1000 })).key;
  const sealed = await J.sealPhoto(key, "pone", "t", new Uint8Array([1, 2, 3]));
  assert.deepEqual([...await J.openPhoto(key, "pone", "t", sealed)], [1, 2, 3]);
  await assert.rejects(J.openPhoto(other, "pone", "t", sealed));
  await assert.rejects(J.openPhoto(key, "ptwo", "t", sealed), "bound to its own id");

  const s = J.backupCheckSummary([
    { id: "pone", kind: "f", ok: true }, { id: "pone", kind: "t", ok: true }, { id: "pold", kind: "f", ok: null },
  ], ["pone", "ptwo"], 1);
  assert.deepEqual(s, { opened: 2, failed: 0, strangers: 1, missing: 1, others: 1 });
  const line = J.backupCheckLine(s);
  assert.match(line, /^All 2 copies opened/);
  assert.match(line, /1 photo in your entries wasn't/);
  assert.match(line, /1 file belongs to photos since taken out/);
  assert.match(line, /Nothing was uploaded, saved or changed\.$/);
  assert.match(J.backupCheckLine({ opened: 3, failed: 1, strangers: 0, missing: 0, others: 0 }), /^3 copies opened; 1 copy wouldn't/);
  assert.match(J.backupCheckLine({ opened: 0, failed: 0, strangers: 0, missing: 2, others: 4 }), /^None of those files/);
});
