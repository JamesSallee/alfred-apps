// Talking to Alfred from the watch: what the function accepts, Undo, pairing and the words on the card. Made-up data.
import "./setup.js";
import { fakeStore } from "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { answered, askOpen, cleanSay, forWatch, goodFireUrl, heardTap, newRow, pairingOpen, MAX_WORDS } from "../supabase/functions/alfred-heard/heard.js";
import { closePairing, confirmPairing, heardHtml, heardList, isStuck, openPairing, pairCode, toErrandBook, unanswered, undoItem } from "../js/heard.js";
import { payloadToNotice } from "../supabase/functions/breather/notice.js";

const NOW = new Date("2026-03-04T15:00:00Z"), ago = (min) => new Date(NOW - min * 60e3).toISOString();

test("a sentence needs an id and some words, and is tidied and capped", () => {
  assert.deepEqual(cleanSay({ id: "ABCD-1234", text: "  more \n milk " }), { id: "abcd-1234", text: "more milk" });
  assert.equal(cleanSay({ id: "abcd1234", text: "x".repeat(5000) }).text.length, MAX_WORDS);
  assert.throws(() => cleanSay({ id: "../watch/app", text: "hello" }), /id/);
  assert.throws(() => cleanSay({ id: "abcd1234", text: "   " }), /Nothing/);
  assert.throws(() => cleanSay(null));
});

test("the watch sees only how it's getting on and the answer", () => {
  assert.deepEqual(forWatch(newRow("more milk", ago(0)), +NOW), { status: "waiting", reply: "" });
  assert.deepEqual(forWatch({ text: "x", status: "filed", reply: "Milk's on the list.", items: [{}, { undo: [{}] }, { undo: [{}], undone: "x" }] }, +NOW), { status: "filed", reply: "Milk's on the list.", undo: 1 });
  assert.deepEqual(forWatch(null), { status: "gone", reply: "" });
});

test("the key is only ever sent to Anthropic's own address", () => {
  assert.ok(goodFireUrl("https://api.anthropic.com/v1/claude_code/routines/trig_01Abc/fire"));
  for (const u of ["", undefined, "http://api.anthropic.com/v1/claude_code/routines/trig_1/fire", "https://api.anthropic.com.example.com/v1/claude_code/routines/trig_1/fire"]) assert.ok(!goodFireUrl(u));
});

test("the tap carries Alfred's answer and opens that sentence", () => {
  const n = payloadToNotice({ ...heardTap({ reply: "Mara walked. Ticked." }, "heard/abcd1234"), kind: "heard" });
  assert.equal(n.options.body, "Mara walked. Ticked.");
  assert.equal(n.options.data.open, "index.html#heard?i=abcd1234");
  assert.equal(n.options.tag, "heard");
});

/** Rooms as they stand after Alfred filed something, and the sentence's row. */
function filed(items, rooms) {
  const stores = Object.fromEntries(Object.entries(rooms).map(([a, r]) => [a, fakeStore(r)]));
  const alfred = fakeStore({ "heard/s1": { text: "…", at: ago(1), status: "filed", items } });
  return { alfred, stores, undo: (i = 0) => undoItem(alfred, (a) => stores[a], "s1", i, NOW) };
}

test("Undo takes back a Ledger tick and leaves the rest of the day alone", () => {
  const t = filed([{ room: "Ledger", what: "Piano", undo: [{ do: "field", app: "ledger", key: "days/2026-03-04", path: ["done", "piano"], now: 30 }] }],
    { ledger: { "days/2026-03-04": { done: { piano: 30, write: true }, rest: false } } });
  assert.equal(t.undo(), "Undone.");
  assert.deepEqual(t.stores.ledger.data["days/2026-03-04"], { done: { write: true }, rest: false });
  assert.ok(t.alfred.get("heard/s1").items[0].undone);
  assert.match(t.undo(), /nothing to undo/, "a second tap does nothing");
});

test("Undo never overwrites something James has changed since", () => {
  const t = filed([{ room: "Ledger", what: "Piano", undo: [{ do: "field", app: "ledger", key: "days/2026-03-04", path: ["done", "piano"], now: 30 }] }],
    { ledger: { "days/2026-03-04": { done: { piano: 45 } } } });
  assert.match(t.undo(), /left your version alone/);
  assert.equal(t.stores.ledger.data["days/2026-03-04"].done.piano, 45);
});

test("Undo removes one food entry, and the day's row only when it was the last", () => {
  const step = (id) => [{ do: "entry", app: "training", key: "food/2026-03-04", list: "entries", id }];
  const t = filed([{ room: "Food log", what: "Bagel", undo: step("a") }, { room: "Food log", what: "Tea", undo: step("b") }],
    { training: { "food/2026-03-04": { date: "2026-03-04", entries: [{ id: "a" }, { id: "b" }] } } });
  t.undo(0);
  assert.deepEqual(t.stores.training.data["food/2026-03-04"].entries, [{ id: "b" }]);
  t.undo(1);
  assert.equal(t.stores.training.data["food/2026-03-04"], undefined);
});

test("Undo removes a new row, a wear, and reopens a ticked errand with its next copy gone", () => {
  const t = filed([
    { room: "Larder", what: "Milk", undo: [{ do: "row", app: "larder", key: "items/m" }] },
    { room: "Wardrobe", what: "Trainers", undo: [{ do: "value", app: "wardrobe", key: "pieces/t", list: "wears", value: "2026-03-04" }] },
    { room: "Errand Book", what: "Bins done", undo: [
      { do: "field", app: "todo", key: "tasks/b", path: ["status"], now: "done", was: "todo" },
      { do: "field", app: "todo", key: "tasks/b", path: ["doneAt"], now: "2026-03-04T15:00:00Z" },
      { do: "row", app: "todo", key: "tasks/b2" }] },
  ], { larder: { "items/m": { name: "Milk" } }, wardrobe: { "pieces/t": { name: "Trainers", wears: ["2026-03-01", "2026-03-04"] } },
    todo: { "tasks/b": { title: "Bins", status: "done", doneAt: "2026-03-04T15:00:00Z" }, "tasks/b2": { title: "Bins" } } });
  t.undo(0); t.undo(1); t.undo(2);
  assert.deepEqual(t.stores.larder.data, {});
  assert.deepEqual(t.stores.wardrobe.data["pieces/t"].wears, ["2026-03-01"]);
  assert.deepEqual(t.stores.todo.data, { "tasks/b": { title: "Bins", status: "todo" } });
});

test("Undo only reaches the rooms, never Alfred's keys or the Journal", () => {
  const t = filed([{ room: "?", what: "?", undo: [{ do: "row", app: "alfred", key: "watch/app" }] }, { room: "?", what: "?", undo: [{ do: "row", app: "journal", key: "keys" }] }],
    { alfred: { "watch/app": { hash: "x" } }, journal: { keys: {} } });
  t.undo(0); t.undo(1);
  assert.ok(t.stores.alfred.data["watch/app"]);
  assert.ok(t.stores.journal.data.keys);
});

test("a sentence Alfred hasn't reached can go to the Errand Book by hand, but not while he's on it", () => {
  assert.equal(isStuck({ status: "waiting", at: ago(1) }, +NOW), false);
  assert.equal(isStuck({ status: "waiting", at: ago(1), trouble: "answered 429" }, +NOW), true);
  assert.equal(isStuck({ status: "waiting", at: ago(6) }, +NOW), true);
  assert.equal(isStuck({ status: "filing", at: ago(6) }, +NOW), false);
  assert.equal(isStuck({ status: "filing", at: ago(30) }, +NOW), true);
  assert.equal(isStuck({ status: "filed", at: ago(900) }, +NOW), false);
  const todo = fakeStore(), alfred = fakeStore({ "heard/s1": { text: "post the parcel", at: ago(9), status: "waiting", trouble: "x" }, "heard/s2": { text: "y", at: ago(1), status: "filing" } });
  assert.equal(toErrandBook(alfred, todo, "s2", { now: NOW }), false);
  assert.equal(toErrandBook(alfred, todo, "s1", { now: NOW, newId: () => "t1" }), true);
  assert.equal(todo.get("tasks/t1").title, "Post the parcel");
  assert.equal(alfred.get("heard/s1").status, "filed");
  assert.equal(undoItem(alfred, () => todo, "s1", 0, NOW), "Undone.");
  assert.deepEqual(todo.data, {});
});

test("pairing needs the window open, the same six characters and James's yes", () => {
  const alfred = fakeStore(), hash = "4fa29c" + "0".repeat(58), other = "b".repeat(64);
  assert.equal(pairingOpen(null, +NOW), false);
  openPairing(alfred, +NOW);
  assert.equal(pairingOpen(alfred.get("watch/pairing"), +NOW), true);
  assert.equal(pairingOpen(alfred.get("watch/pairing"), +NOW + 11 * 60e3), false);
  assert.equal(confirmPairing(alfred, "", NOW), false, "nothing has knocked yet");
  alfred.set("watch/pairing", { ...alfred.get("watch/pairing"), hash });
  assert.equal(pairCode(hash), "4FA 29C");
  alfred.set("watch/pairing", { ...alfred.get("watch/pairing"), hash: other });
  assert.equal(confirmPairing(alfred, "4FA 29C", NOW), false, "a different watch arrived after the code was drawn");
  alfred.set("watch/pairing", { ...alfred.get("watch/pairing"), hash });
  assert.equal(confirmPairing(alfred, "4FA 29C", NOW), true);
  assert.equal(alfred.get("watch/app").hash, hash);
  assert.equal(alfred.get("watch/pairing"), undefined);
  openPairing(alfred, +NOW); closePairing(alfred);
  assert.equal(alfred.get("watch/pairing"), undefined);
});

test("the card shows his words safely, newest first, with Undo where there's something to take back", () => {
  const alfred = fakeStore({ "heard/a": { text: "older", at: ago(90), status: "filed", reply: "Nothing on tonight.", items: [] },
    "heard/b": { text: "<b>hi</b>", at: ago(2), status: "filed", reply: "Both done.", items: [{ room: "Larder", what: "Milk", undo: [{}] }, { room: "Ledger", what: "Piano", undone: "x", said: "Undone." }] } });
  const [b, a] = heardList(alfred);
  assert.equal(b.id, "b");
  const h = heardHtml(b, NOW);
  assert.ok(h.includes("&lt;b&gt;hi&lt;/b&gt;") && !h.includes("<b>hi"));
  assert.equal(h.match(/data-undo/g).length, 1);
  assert.ok(heardHtml(a, NOW).includes("Nothing on tonight."), "a question is answered in words");
  assert.ok(heardHtml({ id: "c", text: "x", at: ago(1), status: "waiting" }, NOW).includes("Filing it now"));
  assert.ok(heardHtml({ id: "c", text: "x", at: ago(9), status: "waiting" }, NOW).includes("data-errand"));
});

const ASK = { text: "Move Workout tomorrow from 12:15 to 5:00 pm.", change: { id: "e1" }, until: new Date(+NOW + 3600e3).toISOString(), state: "open" };

test("a change is offered until it's answered or runs out, and the watch sees the words, not the workings", () => {
  const row = { text: "x", status: "filed", reply: "", ask: ASK };
  assert.equal(forWatch(row, +NOW).ask, ASK.text);
  assert.ok(!JSON.stringify(forWatch(row, +NOW)).includes("e1"));
  assert.equal(forWatch(row, +NOW + 2 * 3600e3).ask, undefined);
  assert.equal(askOpen({ ask: { ...ASK, state: "yes" } }, +NOW), false);
  assert.equal(askOpen(null, +NOW), false);
  assert.match(payloadToNotice({ ...heardTap(row, "heard/abcd1234"), kind: "heard" }).options.body, /12:15 to 5:00/);
});

test("yes puts the sentence back in Alfred's queue with the same change; no closes it", () => {
  const row = { text: "x", at: ago(300), status: "filed", claimedAt: "c", items: [{ room: "Larder" }], ask: ASK };
  const yes = answered(row, true, ago(0));
  assert.equal(yes.status, "waiting");
  assert.deepEqual([yes.ask.state, yes.ask.change, yes.items], ["yes", ASK.change, row.items]);
  assert.equal(isStuck(yes, +NOW), false, "the clock starts again at the yes");
  const no = answered(row, false, ago(0));
  assert.deepEqual([no.status, no.ask.state, askOpen(no, +NOW)], ["filed", "no", false]);
});

test("the card asks for a yes with the exact change, then says what became of it", () => {
  const h = { id: "a", text: "x", at: ago(1), status: "filed", reply: "", ask: { ...ASK, text: "Move <Workout>" } };
  assert.equal(heardHtml(h, NOW).match(/data-answer/g).length, 2);
  assert.ok(heardHtml(h, NOW).includes("Move &lt;Workout&gt;"));
  for (const [state, words] of [["no", "You said no"], ["yes", "You said yes"]]) {
    const out = heardHtml({ ...h, ask: { ...h.ask, state } }, NOW);
    assert.ok(out.includes(words) && !out.includes("data-answer"));
  }
  assert.ok(heardHtml(h, new Date(+NOW + 2 * 3600e3)).includes("ran out"));
});

test("the front page asks only what he hasn't answered, once the watch has had its turn", () => {
  const h = { id: "a", text: "x", at: ago(10), status: "filed", filedAt: ago(9), reply: "", ask: ASK };
  assert.equal(unanswered(h, +NOW), true);
  assert.equal(unanswered({ ...h, filedAt: ago(1) }, +NOW), false, "still on his wrist");
  assert.equal(unanswered(h, +NOW + 2 * 3600e3), false, "it ran out");
  assert.equal(unanswered({ ...h, ask: undefined }, +NOW), false, "an answer with nothing to decide");
  for (const yes of [true, false]) assert.equal(unanswered(answered(h, yes, ago(0)), +NOW), false);
  assert.equal(unanswered({ ...h, ask: { ...ASK, state: "done" } }, +NOW), false, "no confirmation afterwards");
});
