// The Reading Room on the Kindle (supabase/functions/reading-kindle/kindle.js). Every piece here is made up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crc32, entriesPage, epubFor, shelfPieces, toXhtml, zip } from "../supabase/functions/reading-kindle/kindle.js";

const NOW = Date.parse("2026-12-14T12:00:00Z");
const ago = (d) => new Date(NOW - d * 864e5).toISOString();
const rows = [
  { key: "items/a", value: { kind: "read", url: "https://example.com/a", title: "A", savedAt: ago(1) } },
  { key: "items/b", value: { kind: "read", url: "https://example.com/b", title: "B", savedAt: ago(3) } },
  { key: "items/read", value: { kind: "read", url: "https://example.com/r", savedAt: ago(1), readAt: ago(0) } },
  { key: "items/old", value: { kind: "read", url: "https://example.com/o", savedAt: ago(90) } },
  { key: "items/curio", value: { kind: "curio", url: "https://example.com/c", drawer: "Words & ideas", savedAt: ago(1) } },
  { key: "items/site", value: { kind: "read", url: "https://example.com/s", looksSite: true, savedAt: ago(1) } },
  { key: "items/wall", value: { kind: "read", url: "https://example.com/w", paywalled: true, savedAt: ago(1) } },
  { key: "items/nolink", value: { kind: "read", url: "", savedAt: ago(1) } },
  { key: "settings", value: {} },
];

test("only unread shelf pieces with an article go to the Kindle, newest first", () => {
  assert.deepEqual(shelfPieces(rows, NOW).map((p) => p.id), ["a", "b"]);
});

test("entries come in Wallabag's shape and pages", () => {
  const many = Array.from({ length: 5 }, (_, i) => ({ id: "p" + i, kind: "read", url: "https://example.com/" + i, savedAt: ago(i) }));
  const p2 = entriesPage(many, 2, 2);
  assert.equal(p2.pages, 3);
  assert.equal(p2.total, 5);
  assert.deepEqual(p2._embedded.items.map((e) => e.id), ["p2", "p3"]);
  assert.equal(p2._embedded.items[0].title, "example.com");
  assert.equal(p2._embedded.items[0].mimetype, "text/html");
});

test("article HTML becomes tidy, closed XHTML", () => {
  const x = toXhtml('<div class="x"><p>One &amp; <b>two<p>Three <a href="/more" onclick="x()">link</a><img src="p.jpg"><br>end &nbsp;<script>', "https://example.com/a");
  assert.equal(x, '<p>One &amp; <b>two</b></p><p>Three <a href="https://example.com/more">link</a><br/>end </p>');
  assert.equal(toXhtml('<p>A <a href="javascript:alert(1)">bad</a> link</p>'), "<p>A bad link</p>");
  assert.doesNotThrow(() => toXhtml("<p>5 < 6 and <em>x</p>"));
});

test("a big page is tidied quickly", () => {
  const big = "<article>" + "<p>word <em>word</em> <a href='/x'>word</a></p><div><span>w</span></div>".repeat(20000) + "</article>";
  // Best of three: the test files run side by side, so one go can be slow only because the machine was busy.
  const took = [1, 2, 3].map(() => { const t0 = performance.now(); toXhtml(big, "https://example.com/"); return performance.now() - t0; });
  assert.ok(Math.min(...took) < 500, `${took.map(Math.round)} ms`);
});

test("crc32 matches the standard check value", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
});

test("the EPUB is a valid zip with the mimetype first and stored", (t) => {
  const bytes = epubFor({ id: "a", title: "A made-up piece", url: "https://example.com/a", minutes: 4 }, "<p>Hello &amp; welcome.</p>");
  assert.equal(new TextDecoder().decode(bytes.slice(30, 38)), "mimetype");
  assert.equal(new TextDecoder().decode(bytes.slice(38, 58)), "application/epub+zip");
  const dir = mkdtempSync(join(tmpdir(), "epub-"));
  const f = join(dir, "a.epub");
  writeFileSync(f, bytes);
  let list;
  try { list = execFileSync("unzip", ["-l", f], { encoding: "utf8" }); } catch { t.skip("no unzip here"); return; }
  for (const name of ["mimetype", "META-INF/container.xml", "OEBPS/content.opf", "OEBPS/text.xhtml"]) assert.match(list, new RegExp(name));
  const text = execFileSync("unzip", ["-p", f, "OEBPS/text.xhtml"], { encoding: "utf8" });
  assert.match(text, /Hello &amp; welcome/);
  assert.match(text, /4 min/);
});

test("a page with no article still makes a book that says so", () => {
  const bytes = epubFor({ id: "w", title: "Paywalled", url: "https://example.com/w" }, "");
  assert.match(new TextDecoder().decode(bytes), /didn't give up a readable copy/);
});

test("zip handles several files", () => {
  const z = zip([{ name: "a.txt", data: "a" }, { name: "b.txt", data: new Uint8Array([1, 2, 3]) }]);
  const v = new DataView(z.buffer);
  assert.equal(v.getUint32(z.length - 22, true), 0x06054b50);
  assert.equal(v.getUint16(z.length - 22 + 10, true), 2);
});
