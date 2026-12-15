// The Library's NAS bookcase (supabase/functions/library-nas/nas.js and js/library-core.js withNas). Made-up books.
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanNasBooks, cleanBase } from "../supabase/functions/library-nas/nas.js";
const L = await import("../js/library-core.js");

test("the NAS list is cleaned: ids and titles required, Calibre's unknown year and author dropped, sorted", () => {
  const out = cleanNasBooks([
    { cid: 7, title: "  Second   Pretend ", authors: "Dev Writer|Unknown", isbn: "0140283293", year: "2004" },
    { cid: 3, title: "First Pretend", authors: null, isbn: null, year: "0101" },
    { cid: 3, title: "Dupe", authors: "", isbn: "", year: "" },
    { cid: "x", title: "No id" }, { cid: 9, title: "" },
  ]);
  assert.deepEqual(out, [
    { cid: 3, title: "First Pretend", authors: [], isbn: "", year: "" },
    { cid: 7, title: "Second Pretend", authors: ["Dev Writer"], isbn: "9780140283297", year: "2004" },
  ]);
  assert.throws(() => cleanNasBooks({}), /list/);
});

test("only a plain http(s) origin is kept as the library's address", () => {
  assert.equal(cleanBase("https://books.example.test/some/path"), "https://books.example.test");
  assert.equal(cleanBase("javascript:alert(1)"), "");
  assert.equal(cleanBase("https://u:p@books.example.test"), "");
  assert.equal(cleanBase(""), "");
});

test("NAS ebooks join the paper books they match, and the rest stand on their own", () => {
  const books = [
    { id: "p1", title: "Paper Rivers", authors: ["Bob Sample"], isbn: "", forms: { paper: { where: "Office" } } },
    { id: "p2", title: "Moth Light", authors: ["Cara Person"], isbn: "9780140283297", forms: { paper: { where: "Office" } } },
    { id: "nas-12", title: "Kept Note", authors: ["Eve Author"], isbn: "", forms: { nas: { cid: 12 } }, note: "Good." },
  ];
  const nas = { base: "https://books.example.test", books: [
    { cid: 10, title: "Paper Rivers", authors: ["Bob Sample"], isbn: "", year: "" },
    { cid: 11, title: "Something Else Entirely", authors: ["Moth Light"], isbn: "0140283293", year: "" },
    { cid: 12, title: "Kept Note (renamed in Calibre)", authors: ["Eve Author"], isbn: "", year: "" },
    { cid: 13, title: "Only On The NAS", authors: ["Fay Novelist"], isbn: "", year: "1999" },
  ] };
  const all = L.withNas(books, nas);
  assert.equal(all.length, 4);
  assert.equal(all.find((b) => b.id === "p1").forms.nas.cid, 10, "by title and author");
  assert.equal(all.find((b) => b.id === "p2").forms.nas.cid, 11, "by ISBN");
  assert.equal(all.find((b) => b.id === "nas-12").note, "Good.", "a saved NAS book keeps its row, matched by cid");
  const only = all.find((b) => b.id === "nas-13");
  assert.equal(only.virtual, true);
  assert.equal(L.nasUrl(nas.base, only), "https://books.example.test/book/13");
  assert.equal(books[0].forms.nas, undefined, "the stored books aren't changed");
  assert.equal(L.withNas(books, null), books);
});

test("the sync script and compose file carry no addresses or secrets", async () => {
  const { readFileSync } = await import("node:fs");
  for (const f of ["nas/library-sync.sh", "nas/docker-compose.yml"]) {
    const t = readFileSync(f, "utf8");
    assert.doesNotMatch(t, /supabase\.co(?!\/functions)|\d+\.\d+\.\d+\.\d+|salluebs/i, f);
  }
});

test("cleanNasBooks keeps series, tags and date added", () => {
  const [b] = cleanNasBooks([{ cid: 1, title: "T", authors: "A", series: "S", seriesIndex: 2, tags: "Fiction|Fiction|Horror", added: "2026-12-15" }]);
  assert.deepEqual([b.series, b.seriesIndex, b.tags, b.added], ["S", 2, ["Fiction", "Horror"], "2026-12-15"]);
  const [c] = cleanNasBooks([{ cid: 2, title: "U", authors: "", added: "nope" }]);
  assert.equal("series" in c || "tags" in c || "added" in c, false);
});
