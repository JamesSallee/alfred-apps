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
