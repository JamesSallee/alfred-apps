import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";

const L = await import("../js/library-core.js");

test("ISBNs come out as 13 digits, whatever shape they arrive in", () => {
  assert.equal(L.isbn13("0-14-028329-X"), "9780140283297");
  assert.equal(L.isbn13('="9780441172719"'), "9780441172719");
  assert.equal(L.isbn13("978 0 441 17271 9"), "9780441172719");
  assert.equal(L.isbn13('=""'), "");
  assert.equal(L.isbn13("12345"), "");
});

test("titles match without subtitles, series marks, articles or case", () => {
  assert.equal(L.titleKey("Dune (Dune, #1)"), "dune");
  assert.equal(L.titleKey("The Left Hand of Darkness"), "left hand of darkness");
  assert.equal(L.titleKey("Sapiens: A Brief History of Humankind"), "sapiens");
  assert.equal(L.titleKey("Cats & Dogs"), "cats and dogs");
});

test("owning a book: by ISBN first, then by title when the author agrees or the title is unique", () => {
  const idx = L.ownedIndex([
    { id: "a", title: "Dune", authors: ["Frank Herbert"], isbn: "9780441172719" },
    { id: "b", title: "Emma", authors: ["Jane Austen"], isbn: "" },
    { id: "c", title: "Emma", authors: ["Someone Else"], isbn: "" },
  ]);
  assert.equal(idx.find({ isbn: "0441172717" })?.id, "a");
  assert.equal(idx.find({ title: "Dune (Dune Chronicles, #1)" })?.id, "a");
  assert.equal(idx.find({ title: "Emma", author: "Jane Austen" })?.id, "b");
  assert.equal(idx.find({ title: "Emma" }), null, "two Emmas and no author: don't guess");
  assert.equal(idx.find({ title: "Dune", author: "Brian Herbert" })?.id, "a", "same surname is enough");
  assert.equal(idx.find({ title: "Middlemarch" }), null);
});

test("a gift idea's words give up the book and author", () => {
  assert.deepEqual(L.guessTitleAuthor("Dune by Frank Herbert, hardback"), { title: "Dune", author: "Frank Herbert" });
  assert.deepEqual(L.guessTitleAuthor("A record player"), { title: "A record player", author: "" });
});

test("the Goodreads export becomes three shelves; quotes, commas and Goodreads' ISBN wrapping survive", () => {
  const csv = [
    "Book Id,Title,Author,Author l-f,Additional Authors,ISBN,ISBN13,My Rating,Average Rating,Publisher,Binding,Number of Pages,Year Published,Original Publication Year,Date Read,Date Added,Bookshelves,Bookshelves with positions,Exclusive Shelf,My Review,Spoiler,Private Notes,Read Count,Owned Copies",
    '101,"Made-Up Book, The Sequel",Ann Example,"Example, Ann",,="0140283293",="9780140283297",4,3.9,Pub,Paperback,300,2001,1999,2024/05/01,2024/01/02,,,read,"Loved it, ""truly""",,,1,0',
    '102,Another Invented Title,Bob Sample,"Sample, Bob",,="",="",0,4.1,Pub,Hardcover,200,2020,2020,,2025/03/04,to-read,to-read (#1),to-read,,,,0,0',
    '103,Shelved Elsewhere,C Person,"Person, C",,="",="",0,4,Pub,Kindle,1,2,3,,2025/01/01,dnf,dnf (#1),dnf,,,,0,0',
  ].join("\r\n");
  const out = L.fromGoodreadsCsv(csv);
  assert.equal(out.length, 2, "custom exclusive shelves are left out");
  assert.deepEqual(out[0], { gid: "101", title: "Made-Up Book, The Sequel", author: "Ann Example", isbn: "9780140283297",
    shelf: "read", rating: 4, dateRead: "2024-05-01", dateAdded: "2024-01-02" });
  assert.equal(out[1].shelf, "to-read");
  assert.equal(out[1].isbn, "");
  assert.throws(() => L.fromGoodreadsCsv("Name,Phone\nx,y"), /Goodreads/);
});

test("book lookups from Open Library and Google Books come out in one shape", () => {
  const ol = L.fromOpenLibraryData({ "ISBN:9780000000002": { title: "An Invented Novel", authors: [{ name: "Pat Writer" }],
    publish_date: "March 3, 2011", cover: { medium: "https://covers.openlibrary.org/b/id/1-M.jpg" } } }, "9780000000002");
  assert.deepEqual(ol, { title: "An Invented Novel", authors: ["Pat Writer"], isbn: "9780000000002", year: "2011",
    cover: "https://covers.openlibrary.org/b/id/1-M.jpg" });
  assert.equal(L.fromOpenLibraryData({}, "9780000000002"), null);
  const s = L.fromOpenLibrarySearch({ docs: [{ title: "Made Up", author_name: ["A B"], first_publish_year: 1990, isbn: ["nope", "0140283293"], cover_i: 7 }] });
  assert.equal(s[0].isbn, "9780140283297");
  assert.equal(s[0].cover, "https://covers.openlibrary.org/b/id/7-M.jpg");
  const g = L.fromGoogleBooks({ items: [{ volumeInfo: { title: "Pretend", authors: ["Q R"], publishedDate: "2019-02",
    industryIdentifiers: [{ type: "ISBN_13", identifier: "9780140283297" }], imageLinks: { thumbnail: "http://books.google.com/x" } } }] });
  assert.deepEqual(g[0], { title: "Pretend", authors: ["Q R"], year: "2019", isbn: "9780140283297", cover: "https://books.google.com/x" });
});

test("Libby cards are found in whatever he pastes, and searches go to each card", () => {
  assert.equal(L.libbyKey("https://libbyapp.com/search/examplelib/search/query-x/page-1"), "examplelib");
  assert.equal(L.libbyKey("https://libbyapp.com/library/other-lib"), "other-lib");
  assert.equal(L.libbyKey("not a link at all"), "");
  assert.equal(L.libbyUrl("examplelib", { title: "Dune", authors: ["Frank Herbert"] }),
    "https://libbyapp.com/search/examplelib/search/query-Dune%20Frank%20Herbert/page-1");
});

test("lending: back keeps a history; Alfred asks once, three weeks in", () => {
  let b = { title: "X", lent: null };
  b = L.lend(b, "  A Friend ", "2026-11-20");
  assert.deepEqual(b.lent, { to: "A Friend", at: "2026-11-20" });
  assert.equal(L.loansToAskAbout([b], "2026-12-10").length, 0, "20 days: not yet");
  assert.equal(L.loansToAskAbout([b], "2026-12-11").length, 1, "21 days: ask");
  assert.equal(L.loansToAskAbout([{ ...b, lent: { ...b.lent, askedAt: "2026-12-11" } }], "2026-12-20").length, 0, "only once");
  b = L.giveBack(b, "2026-12-15");
  assert.equal(b.lent, null);
  assert.deepEqual(b.lends, [{ to: "A Friend", at: "2026-11-20", back: "2026-12-15" }]);
});

test("bookcases, sorting and search", () => {
  const books = [
    { title: "Zed", authors: ["Amy Adams"], forms: { paper: { where: "Office" } }, addedAt: "2026-01-01" },
    { title: "Alpha", authors: ["Zoe Young"], forms: { paper: {}, nas: {} }, addedAt: "2026-02-01", lent: { to: "Sam" } },
  ];
  assert.deepEqual(L.CASES.map((c) => books.filter(c.has).length), [2, 1, 0]);
  assert.deepEqual(L.sortBooks(books, "author").map((b) => b.title), ["Zed", "Alpha"]);
  assert.deepEqual(L.sortBooks(books, "title").map((b) => b.title), ["Alpha", "Zed"]);
  assert.deepEqual(L.sortBooks(books, "new").map((b) => b.title), ["Alpha", "Zed"]);
  assert.equal(books.filter((b) => L.matchesQuery(b, "sam")).length, 1, "who has it is searchable");
  assert.equal(L.clothOf("Zed"), L.clothOf("Zed"));
});

test("genres: Calibre's fine tags fold into broad shelves", () => {
  assert.deepEqual(L.genresOf({ tags: ["Fiction", "Science Fiction - General", "Space Opera"] }), ["scifi"]);
  assert.deepEqual(L.genresOf({ tags: ["Social Science", "Political"] }), ["ideas"]);
  assert.deepEqual(L.genresOf({ tags: ["Fiction", "Psychological", "Literary"] }), ["fiction"]);
  assert.deepEqual(L.genresOf({ tags: ["Biography & Autobiography"] }), ["history"]);
  assert.deepEqual(L.genresOf({ tags: [] }), ["other"]);
  assert.deepEqual(L.genresOf({ tags: ["General"] }), ["other"]);
});

test("groupBooks: authors by surname, series in order, read first", () => {
  const list = [
    { id: "1", title: "The Moon Book", authors: ["Ada Le Guin"], year: "1970" },
    { id: "2", title: "Zebra Tales", authors: ["Bea Adams"], series: "Zoo", seriesIndex: 2 },
    { id: "3", title: "Aardvarks", authors: ["Bea Adams"], series: "Zoo", seriesIndex: 1, readAt: "2026-01-02" },
  ];
  const a = L.groupBooks(list, "author");
  assert.deepEqual(a.map((g) => g.label), ["Bea Adams", "Ada Le Guin"]);
  assert.equal(a[1].letter, "L");
  assert.deepEqual(L.groupBooks(list, "series")[0].books.map((b) => b.id), ["3", "2"]);
  const r = L.groupBooks(list, "read");
  assert.deepEqual(r.map((g) => [g.key, g.books.length]), [["read", 1], ["unread", 2]]);
  assert.equal(L.groupBooks(list, "all")[0].books.length, 3);
});

test("withNas carries series, tags and date added onto NAS-only books", () => {
  const out = L.withNas([], { books: [{ cid: 4, title: "A Made-up Book", authors: ["N. Body"], isbn: "", year: "2001", tags: ["Horror"], added: "2026-12-15" }] });
  assert.equal(out[0].addedAt, "2026-12-15");
  assert.deepEqual(out[0].tags, ["Horror"]);
});

test("Kindle list: samples and free books left out; owned paper books gain a Kindle copy", () => {
  const list = L.fromKindleExport(JSON.stringify({ books: [
    { asin: "B000TEST01", title: "Paper Too", authors: ["Some Writer"] },
    { asin: "B000TEST02", title: "Only Kindle", authors: ["Other (Middle) Writer", "Other Writer"] },
    { asin: "B000TEST03", title: "A Sample", authors: ["X"], sample: true },
    { asin: "B000TEST04", title: "Freebie", authors: ["Y"], free: true },
    { asin: "B000TEST02", title: "Only Kindle", authors: ["Other Writer"] },
  ] }));
  assert.deepEqual(list.map((b) => b.asin), ["B000TEST01", "B000TEST02"]);
  assert.deepEqual(list[1].authors, ["Other Writer"]);
  const owned = [{ id: "p1", title: "Paper Too", authors: ["Some Writer"], forms: { paper: { where: "Office" } } }];
  let n = 0;
  const { changed, added } = L.mergeKindle(owned, list, { now: "2026-12-15T00:00:00Z", newId: () => "k" + ++n });
  assert.deepEqual(changed[0].forms, { paper: { where: "Office" }, kindle: { asin: "B000TEST01" } });
  assert.equal(added.length, 1);
  assert.deepEqual(added[0].forms, { kindle: { asin: "B000TEST02" } });
  assert.throws(() => L.fromKindleExport("not json"));
  // Loading the same list again changes nothing.
  const again = L.mergeKindle([changed[0], added[0]], list, { now: "x", newId: () => "z" });
  assert.equal(again.changed.length + again.added.length, 0);
});

test("formsFor: paper, Kindle or both", () => {
  assert.deepEqual(L.formsFor("both"), { paper: { where: "Office" }, kindle: { asin: "" } });
  assert.deepEqual(L.formsFor("kindle", { paper: { where: "Office" }, nas: { cid: 3 } }), { kindle: { asin: "" }, nas: { cid: 3 } });
});
