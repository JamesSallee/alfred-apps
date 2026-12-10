// The Journal's lock and sums (js/journal-core.js) and its Ledger tick (js/rooms.js). Every entry here is made up.
import "./setup.js";
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { fakeStore } from "./setup.js";

const J = await import("../js/journal-core.js");
const { tickJournal } = await import("../js/rooms.js");
const fast = { iterations: 1000 }; // the real thing uses 600,000; the sums are the same

test("an entry is sealed and opened again; the row holds only its date, time and ciphertext", async () => {
  const { keys, key, code } = await J.createJournal("kettle walrus gravel lantern plum", fast);
  assert.match(code, /^[0-9A-Z]{4}(-[0-9A-Z]{1,4}){6}$/);
  assert.equal(keys.wrapped.iterations, 1000);
  const body = { text: "Rain all day. Good soup.", tags: ["soup"], place: "Home", created: 1 };
  const row = await J.sealEntry(key, "e1", "2026-12-09", body);
  assert.deepEqual(Object.keys(row).sort(), ["ct", "date", "iv", "updated", "v"]);
  assert.ok(!JSON.stringify(row).includes("soup"), "nothing readable in the row");
  assert.ok(!JSON.stringify(keys).includes("kettle"), "no passphrase in the keys row");
  const back = await J.openEntry(key, "e1", row);
  assert.equal(back.text, body.text);
  assert.equal(back.date, "2026-12-09");
  // A fresh IV every time: the same words never look the same twice.
  const again = await J.sealEntry(key, "e1", "2026-12-09", body);
  assert.notEqual(again.iv, row.iv);
  assert.notEqual(again.ct, row.ct);
});

test("a row can't be passed off as another day or another entry", async () => {
  const { key } = await J.createJournal("kettle walrus gravel lantern plum", fast);
  const row = await J.sealEntry(key, "e1", "2026-12-09", { text: "x" });
  await assert.rejects(J.openEntry(key, "e1", { ...row, date: "2026-12-10" }));
  await assert.rejects(J.openEntry(key, "e2", row));
});

test("the passphrase or the recovery code opens it; nothing else does", async () => {
  const made = await J.createJournal("kettle walrus gravel lantern plum", fast);
  const row = await J.sealEntry(made.key, "e1", "2026-12-09", { text: "hello" });
  assert.equal(await J.unlock(made.keys, "kettle walrus gravel lantern"), null);
  const byPass = await J.unlock(made.keys, "kettle walrus gravel lantern plum");
  assert.equal(byPass.by, "passphrase");
  assert.equal((await J.openEntry(byPass.key, "e1", row)).text, "hello");
  // The printed code, typed loosely: lower case, spaces, an O for a 0.
  const typed = made.code.toLowerCase().replace(/-/g, " ").replace(/0/g, "o");
  const byCode = await J.unlock(made.keys, typed);
  assert.equal(byCode.by, "code");
  assert.equal((await J.openEntry(byCode.key, "e1", row)).text, "hello");
});

test("a new passphrase or recovery code leaves every entry readable and retires the old one", async () => {
  const made = await J.createJournal("kettle walrus gravel lantern plum", fast);
  const row = await J.sealEntry(made.key, "e1", "2026-12-09", { text: "hello" });
  const keys2 = await J.changePassphrase(made.keys, made.key, "oak violin tunnel ember swan", fast);
  assert.equal(await J.unlock(keys2, "kettle walrus gravel lantern plum"), null);
  const k2 = await J.unlock(keys2, "oak violin tunnel ember swan");
  assert.equal((await J.openEntry(k2.key, "e1", row)).text, "hello");
  const { keys: keys3, code } = await J.newRecovery(keys2, k2.key, fast);
  assert.equal(await J.unlock(keys3, made.code), null);
  assert.equal((await J.unlock(keys3, code)).by, "code");
});

test("recovery codes are 26 unambiguous characters; suggested words come from the list", () => {
  const code = J.newRecoveryCode(new Uint8Array(17).fill(255));
  assert.equal(J.normaliseCode(code).length, 26);
  assert.ok(J.looksLikeCode(J.newRecoveryCode()));
  assert.ok(!J.looksLikeCode("kettle walrus gravel lantern plum"));
  assert.equal(J.WORDS.length, 256);
  assert.equal(new Set(J.WORDS).size, 256);
  assert.deepEqual(J.suggestWords(3, new Uint8Array([0, 1, 255])), [J.WORDS[0], J.WORDS[1], J.WORDS[255]]);
});

const E = (id, date, extra = {}) => ({ id, date, text: "", created: Number(id.slice(1)), ...extra });

test("On this day: the same date in earlier years, newest first; 29 Feb shows on 28 Feb", () => {
  const all = [E("e1", "2024-12-09"), E("e2", "2025-12-09"), E("e3", "2025-12-10"), E("e4", "2026-12-09"), E("e5", "2024-02-29")];
  assert.deepEqual(J.onThisDay(all, "2026-12-09").map((e) => e.id), ["e2", "e1"]);
  assert.deepEqual(J.onThisDay(all, "2025-02-28").map((e) => e.id), ["e5"]);
});

test("search finds every word in text, tags or place, ignoring case and accents", () => {
  const all = [E("e1", "2026-01-02", { text: "Café with the piano group", place: "Montauk" }),
    E("e2", "2026-03-04", { text: "Snow", tags: ["Piano"] }), E("e3", "2026-05-06", { text: "nothing much" })];
  assert.deepEqual(J.search(all, "piano").map((e) => e.id), ["e2", "e1"]);
  assert.deepEqual(J.search(all, "cafe montauk").map((e) => e.id), ["e1"]);
  assert.deepEqual(J.search(all, "  "), []);
});

test("recent places come newest first without repeats", () => {
  const all = [E("e1", "2026-01-01", { place: "Home" }), E("e2", "2026-01-03", { place: "home" }), E("e3", "2026-01-02", { place: "The beach" })];
  assert.deepEqual(J.recentPlaces(all), ["home", "The beach"]);
});

test("the month calendar starts on a Monday and pads to whole weeks", () => {
  const g = J.monthGrid("2026-12"); // 1 Dec 2026 is a Tuesday
  assert.equal(g[0][0], null);
  assert.equal(g[0][1], "2026-12-01");
  assert.ok(g.every((w) => w.length === 7));
  assert.equal(g.flat().filter(Boolean).length, 31);
  assert.equal(J.shiftMonth("2026-12", 1), "2027-01");
  assert.equal(J.shiftMonth("2026-01", -1), "2025-12");
});

test("the day's strip keeps James's own events and drops Alfred's blocks", () => {
  const cal = { events: [
    { id: "a", title: "◆ Focus block", start: "2026-12-09T09:00:00", alfred: true },
    { id: "b", title: "Dentist", start: "2026-12-09T10:00:00-05:00" },
    { id: "c", title: "Holiday", allDay: true },
  ] };
  assert.deepEqual(J.stripEvents(cal), [{ time: "", title: "Holiday" }, { time: "10:00", title: "Dentist" }]);
  assert.deepEqual(J.stripTicks({ done: { walk: true, piano: false } }, [{ id: "piano", name: "Piano" }, { id: "walk", name: "Walk" }]), ["Walk"]);
  assert.equal(J.sky(3), "Overcast");
});

test("a prompt is never the one just shown", () => {
  const list = ["a", "b"];
  for (let i = 0; i < 20; i++) assert.equal(J.pickPrompt(list, {}, "a"), "b");
  assert.match(J.pickPrompt(list, { events: [{ title: "Dentist" }] }, null, () => 0), /^Dentist/);
});

test("an entry ticks the Ledger's journal habit once, and an untick sticks", () => {
  mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-09T21:00:00") });
  const ledger = fakeStore({ "habits/journal": { name: "Journal" }, "days/2026-12-08": { done: { walk: true } } });
  const journal = fakeStore({
    "entries/a": { date: "2026-12-08", v: 1, iv: "x", ct: "y" },
    "entries/b": { date: "2026-12-09", v: 1, iv: "x", ct: "y" },
    "entries/c": { date: "2026-12-09", v: 1, iv: "x", ct: "y" },
    "entries/old": { date: "2026-10-01", v: 1, iv: "x", ct: "y" },
  });
  assert.deepEqual(tickJournal(ledger, journal), [{ day: "2026-12-08" }, { day: "2026-12-09" }]);
  assert.deepEqual(ledger.data["days/2026-12-08"].done, { walk: true, journal: true });
  assert.ok(journal.data["ticked/2026-12-09"]);
  ledger.data["days/2026-12-09"].done.journal = false; // James unticks it
  assert.deepEqual(tickJournal(ledger, journal), []);
  assert.equal(ledger.data["days/2026-12-09"].done.journal, false);
  mock.timers.reset();
});

// ---------- part 2: photos and the import ----------

const I = await import("../js/journal-import.js");
import { deflateRawSync } from "node:zlib";

/** A made-up zip, built by hand: each file stored (method 0) or deflated (method 8). */
function makeZip(files) {
  const enc = new TextEncoder(), locals = [], central = [];
  let off = 0;
  for (const [name, text, deflate] of files) {
    const raw = typeof text === "string" ? enc.encode(text) : text, data = deflate ? deflateRawSync(raw) : raw, nm = enc.encode(name);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(deflate ? 8 : 0, 8); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(deflate ? 8 : 0, 10); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, nm, data); central.push(ch, nm);
    off += 30 + nm.length + data.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}

const OLD = { entries: [
  { uuid: "U1", creationDate: "2025-12-10T03:30:00Z", timeZone: "America/New_York", text: "Late one\\. Snow on the car\\!\n\n\n![](dayone-moment://ABC)",
    tags: ["snow"], location: { placeName: "Home", localityName: "Town" }, weather: { temperatureCelsius: 0, conditionsDescription: "Snow" },
    photos: [{ md5: "m2", type: "jpeg", orderInEntry: 1 }, { md5: "m1", type: "jpeg", orderInEntry: 0 }] },
  { uuid: "U2", creationDate: "2024-06-01T12:00:00Z", text: "A summer one" },
  { uuid: "U3", creationDate: "2024-06-02T12:00:00Z", text: "" },
] };

test("the zip reader opens stored and deflated files", async () => {
  const files = I.readZip(makeZip([["Journal.json", JSON.stringify(OLD), true], ["photos/m1.jpeg", "not really a jpeg", false], ["photos/", "", false]]));
  assert.deepEqual([...files.keys()], ["Journal.json", "photos/m1.jpeg"]);
  assert.equal(new TextDecoder().decode(await files.get("photos/m1.jpeg").read()), "not really a jpeg");
  assert.throws(() => I.readZip(new Uint8Array(40)), /isn't a zip/);
});

test("old entries come across with their own day, plain words, place, weather in °F and photos in order", async () => {
  const files = I.readZip(makeZip([["Journal.json", JSON.stringify(OLD), true]]));
  const list = await I.oldEntries(files);
  assert.equal(list.length, 2, "an empty entry with no photos is left out");
  const [summer, late] = list;
  assert.equal(summer.importedFrom, "U2");
  assert.equal(late.date, "2025-12-09", "22:30 in New York is still the 9th");
  assert.equal(late.text, "Late one. Snow on the car!");
  assert.equal(late.place, "Home");
  assert.deepEqual(late.weather, { temp: 32, sky: "Snow" });
  assert.deepEqual(late.photoFiles.map((p) => p.file), ["photos/m1.jpeg", "photos/m2.jpeg"]);
  assert.equal((await I.oldEntries(files, new Set(["U1", "U2"]))).length, 0, "a second run skips what's already in");
});

test("a photo is sealed to its id and copy, and opens again", async () => {
  const { key } = await J.createJournal("kettle walrus gravel lantern plum", fast);
  const bytes = new Uint8Array([1, 2, 3, 4, 5]);
  const sealed = await J.sealPhoto(key, "p1", "f", bytes);
  assert.equal(sealed.length, 12 + 5 + 16);
  assert.deepEqual([...await J.openPhoto(key, "p1", "f", sealed)], [1, 2, 3, 4, 5]);
  await assert.rejects(J.openPhoto(key, "p1", "t", sealed), "the thumbnail can't be swapped for the full copy");
  await assert.rejects(J.openPhoto(key, "p2", "f", sealed));
  assert.deepEqual(J.fitSize(4000, 3000, 1600), { w: 1600, h: 1200 });
  assert.deepEqual(J.fitSize(800, 600, 1600), { w: 800, h: 600 });
});

// ---------- writing without the passphrase ----------

test("an entry written while locked can't be read back without the passphrase, and opens once unlocked", async () => {
  const made = await J.createJournal("kettle walrus gravel lantern plum", fast);
  assert.ok(made.keys.drop.pub.x && !JSON.stringify(made.keys).includes('"d"'), "only the public half is readable");
  // Locked: all the page has is the readable keys row.
  const drop = await J.dropKeyFor(made.keys.drop.pub);
  const row = await J.sealDropped(drop, "e9", "2026-12-09", { text: "Written on the bus, locked." });
  assert.ok(row.epk && !JSON.stringify(row).includes("bus"));
  // Another one-off key (what a stranger with the phone has) can't open it.
  const other = await J.dropKeyFor(made.keys.drop.pub);
  await assert.rejects(J.openEntry(await J.aesKey(other.raw), "e9", row));
  // Unlocked with the passphrase (or the code), it opens.
  const { key } = await J.unlock(made.keys, "kettle walrus gravel lantern plum");
  const { entry, raw } = await J.openDropped(key, made.keys, "e9", row);
  assert.equal(entry.text, "Written on the bus, locked.");
  assert.deepEqual([...raw], [...drop.raw]);
  const viaCode = await J.unlock(made.keys, made.code);
  assert.equal((await J.openDropped(viaCode.key, made.keys, "e9", row)).entry.text, "Written on the bus, locked.");
  // A new passphrase keeps the drop box.
  const keys2 = await J.changePassphrase(made.keys, key, "oak violin tunnel ember swan", fast);
  assert.deepEqual(keys2.drop, made.keys.drop);
});

test("an older journal gets its drop box made on unlock", async () => {
  const made = await J.createJournal("kettle walrus gravel lantern plum", fast);
  const { drop, ...old } = made.keys;
  const box = await J.makeDropBox(made.key);
  const row = await J.sealDropped(await J.dropKeyFor(box.pub), "e1", "2026-12-09", { text: "hi" });
  assert.equal((await J.openDropped(made.key, { ...old, drop: box }, "e1", row)).entry.text, "hi");
});

// ---------- part 3: download and the printed year ----------

const X = await import("../js/journal-export.js");

test("the zip writer makes a zip the reader (and any computer) can open", async () => {
  assert.equal(X.crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  const zip = X.writeZip([{ name: "journal.json", bytes: new TextEncoder().encode('{"a":1}') }, { name: "photos/p1.jpg", bytes: new Uint8Array([255, 216, 1]) }]);
  const files = I.readZip(zip);
  assert.deepEqual([...files.keys()], ["journal.json", "photos/p1.jpg"]);
  assert.equal(new TextDecoder().decode(await files.get("journal.json").read()), '{"a":1}');
  assert.deepEqual([...await files.get("photos/p1.jpg").read()], [255, 216, 1]);
});

test("the download is readable and leaves out photo keys", () => {
  const out = X.exportJson([E("e2", "2026-03-01", { text: "b", photos: [{ id: "p1", w: 1, h: 1, k: "secret" }] }), E("e1", "2026-01-01", { text: "a" })]);
  assert.deepEqual(out.entries.map((e) => e.text), ["a", "b"]);
  assert.deepEqual(out.entries[1].photos, ["photos/p1.jpg"]);
  assert.ok(!JSON.stringify(out).includes("secret"));
});

test("the printed year: a title page, a page per day written, months marked once, words escaped", () => {
  const all = [E("e1", "2026-01-05", { text: "First <b>day</b>\n\nSecond para", place: "Home", weather: { temp: 30, sky: "Snow" } }),
    E("e2", "2026-01-05", { text: "Later that day", photos: [{ id: "p1" }] }), E("e3", "2026-02-01", { text: "Feb" }), E("e4", "2025-12-31", { text: "Last year" })];
  const html = X.bookHtml("2026", all, (id) => `blob:${id}`);
  assert.match(html, /<h1>2026<\/h1>/);
  assert.match(html, /2 days written/);
  assert.equal((html.match(/class="b-day"/g) || []).length, 2);
  assert.equal((html.match(/class="b-month"/g) || []).length, 2);
  assert.ok(html.includes("&lt;b&gt;day&lt;/b&gt;") && html.includes("<p>Second para</p>"));
  assert.ok(html.includes('src="blob:p1"') && html.includes("Home · 30°F, Snow"));
  assert.ok(!html.includes("Last year"));
  assert.deepEqual(X.yearsWritten(all), ["2026", "2025"]);
});

test("the book is offered in December, once a year", () => {
  assert.equal(X.offerBook("2026-12-09", undefined), true);
  assert.equal(X.offerBook("2026-12-09", "2026"), false);
  assert.equal(X.offerBook("2027-12-01", "2026"), true);
  assert.equal(X.offerBook("2026-11-30", undefined), false);
});

// ---------- light formatting ----------

test("formatting: bold, italic, lists and quotes, and nothing unsafe gets through", () => {
  const html = J.formatHtml("A **good** day, *mostly*.\nSecond line\n\n- eggs\n- *toast*\n> Not bad at all.\n\n<script>x</script> 2 * 3 * 4");
  assert.equal(html,
    "<p>A <strong>good</strong> day, <em>mostly</em>.<br>Second line</p><ul><li>eggs</li><li><em>toast</em></li></ul>" +
    "<blockquote>Not bad at all.</blockquote><p>&lt;script&gt;x&lt;/script&gt; 2 * 3 * 4</p>");
  assert.equal(J.plainOf("**Big** day\n- *one*"), "Big day\none");
});

test("the button bar wraps a selection, or marks and unmarks whole lines", () => {
  assert.deepEqual(J.applyMark("a good day", 2, 6, "b"), { text: "a **good** day", start: 4, end: 8 });
  assert.deepEqual(J.applyMark("ab", 1, 1, "i"), { text: "a**b", start: 2, end: 2 });
  const l = J.applyMark("Shopping\neggs\ntoast", 10, 16, "ul");
  assert.equal(l.text, "Shopping\n- eggs\n- toast");
  assert.equal(J.applyMark(l.text, 10, 20, "ul").text, "Shopping\neggs\ntoast");
  assert.equal(J.applyMark("one line", 3, 3, "q").text, "> one line");
});

test("headlines: imported '# Line' becomes the title; search, export and the book carry it", () => {
  const old = { importedFrom: "u1", text: "# A long walk\n\nCold but bright.", date: "2025-03-01" };
  const h = J.withHeadline(old);
  assert.equal(h.title, "A long walk");
  assert.equal(h.text, "Cold but bright.");
  assert.equal(J.withHeadline({ ...old, title: "" }).title, "", "an entry with its own title is left alone");
  assert.equal(J.withHeadline({ text: "# Not imported" }).title, undefined, "only imported entries are split");
  assert.equal(J.withHeadline({ importedFrom: "u2", text: "No heading here" }).title, undefined);
  assert.equal(J.withHeadline({ importedFrom: "u3", text: "## Only a title ##" }).text, "");

  const body = I.fromOldEntry({ uuid: "X1", creationDate: "2025-03-01T15:00:00Z", timeZone: "America/New_York", text: "# Snow day\n\nWe built a fort." });
  assert.equal(body.title, "Snow day");
  assert.equal(body.text, "We built a fort.");
  assert.equal(I.fromOldEntry({ uuid: "X2", creationDate: "2025-03-01T15:00:00Z", text: "Plain words" }).title, "");

  const e = { id: "a", date: "2025-03-01", created: 1, title: "Snow day", text: "We built a fort.", photos: [] };
  assert.equal(J.search([e], "snow").length, 1);
  assert.equal(X.exportJson([e]).entries[0].title, "Snow day");
  assert.match(X.bookHtml("2025", [e]), /<h4 class="b-headline">Snow day<\/h4>/);
});
