import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeStore } from "./setup.js";

const { bookView, wipeName, agoText, routesText } = await import("../js/people.js");
const { summarise, fixText } = await import("../js/people-import.js");

const rows = () => ({
  "days/2026-12-01": { "Ana M": { whatsapp: 2, last: "19:00" }, "Bert": { group: 1 }, "Maggie": { whatsapp: 9 } },
  "days/2026-12-02": { "Ana Montano": { sms: 1, calls: 1, callSecs: 300 }, "Dr Smith Office": { sms: 1 } },
  "mailcal/2026-11-20": { "Ana Montano": { email: 1 } },
  "instagram/2026-10": { "Ana Montano": { "2026-10-03": { dm: 4 } }, "Matt Kodner": { "2026-10-05": { dm: 1 } } },
  "persons/a1": { name: "Ana Montano", status: "person", aliases: ["Ana M"], notes: [{ id: "n", text: "Ask about Lisbon", done: false }] },
  "persons/b1": { name: "Dr Smith Office", status: "business", aliases: [] },
  "settings": { exclude: ["Maggie"] },
});

test("aliases join up, Maggie and businesses never show, the rest wait in New names", () => {
  const v = bookView(fakeStore(rows()), "2026-12-02");
  assert.deepEqual(v.fresh.map((f) => f.raw), ["Bert", "Matt Kodner"]);
  const ana = v.people[0];
  assert.equal(ana.name, "Ana Montano");
  assert.equal(ana.last, "2026-12-02");
  assert.equal(ana.ago, 0);
  assert.equal(ana.open, 1);
  assert.deepEqual(ana.routes30, { whatsapp: 2, sms: 1, calls: 1, email: 1 });
  assert.equal(ana.n30, 5); // Instagram in October is outside the 30 days
  assert.deepEqual(v.aside.map((a) => a.name), ["Dr Smith Office"]);
});

test("marking a business wipes its past entries, and empties records that held only it", () => {
  const s = fakeStore({ "days/2026-12-02": { "CVS": { sms: 1 } }, "days/2026-12-01": { "CVS": { sms: 1 }, "Bert": { sms: 1 } } });
  assert.deepEqual(wipeName(s, ["cvs"]), [["days/2026-12-02", null], ["days/2026-12-01", { Bert: { sms: 1 } }]]);
});

test("wording", () => {
  assert.equal(agoText(0), "today");
  assert.equal(agoText(1), "yesterday");
  assert.equal(agoText(20), "3 weeks ago");
  assert.equal(routesText({ sms: 1, whatsapp: 3 }), "WhatsApp 3 · Text 1");
});

test("Instagram: only who and when; one-to-one counts both ways, groups count other senders, me is left out", () => {
  const at = (d) => Date.parse(d + "T15:00:00");
  const r = summarise([
    { participants: [{ name: "Ana" }, { name: "James" }], messages: [{ sender_name: "James", timestamp_ms: at("2026-10-03"), content: "secret" }, { sender_name: "Ana", timestamp_ms: at("2026-10-03") }] },
    { participants: [{ name: "Bert" }, { name: "James" }], messages: [{ sender_name: "Bert", timestamp_ms: at("2026-11-01") }] },
    { participants: [{ name: "Bert" }, { name: "Ana" }, { name: "James" }], messages: [{ sender_name: "Bert", timestamp_ms: at("2026-11-02") }, { sender_name: "James", timestamp_ms: at("2026-11-02") }] },
  ]);
  assert.equal(r.me, "James");
  assert.deepEqual(r.months, { "2026-10": { Ana: { "2026-10-03": { dm: 2 } } }, "2026-11": { Bert: { "2026-11-01": { dm: 1 }, "2026-11-02": { group: 1 } } } });
  assert.ok(!JSON.stringify(r).includes("secret"));
  assert.equal(fixText("JosÃ©"), "José");
});

const { countText, summariseChat, chatNameOf } = await import("../js/people-import.js");

test("texts: names and days only; unknown numbers skipped; several names is a group", () => {
  const months = {};
  const at = Date.parse("2026-11-03T15:00:00");
  countText(months, { date: String(at), contact_name: "Ana Montano" });
  countText(months, { date: String(at), contact_name: "Ana Montano" });
  countText(months, { date: String(at), contact_name: "(Unknown)" });
  countText(months, { date: String(at), contact_name: "Bert, Ana Montano" });
  assert.deepEqual(months, { "2026-11": { "Ana Montano": { "2026-11-03": { sms: 2, group: 1 } }, Bert: { "2026-11-03": { group: 1 } } } });
});

test("WhatsApp: one-to-one counts both ways and learns my name; groups count others; dates read either way round", () => {
  assert.equal(chatNameOf("WhatsApp Chat with Ana Montano.txt"), "Ana Montano");
  const one = summariseChat("12/31/25, 9:41 PM - Ana Montano: secret\n12/31/25, 9:42 PM - James: also secret\n1/2/26, 8:00 AM - Ana Montano: hi\ncontinued line", "WhatsApp Chat with Ana Montano.txt");
  assert.equal(one.kind, "one");
  assert.equal(one.me, "James");
  assert.deepEqual(one.people, { "Ana Montano": { "2025-12-31": { whatsapp: 2 }, "2026-01-02": { whatsapp: 1 } } });
  assert.ok(!JSON.stringify(one).includes("secret"));
  const grp = summariseChat("[13/11/2026, 21:41:05] Bert: x\n[13/11/2026, 21:42:00] James: y\n[14/11/2026, 08:00:00] Sophie: z", "WhatsApp Chat with Softball.txt", "James");
  assert.equal(grp.kind, "group");
  assert.deepEqual(grp.people, { Bert: { "2026-11-13": { group: 1 } }, Sophie: { "2026-11-14": { group: 1 } } });
  assert.throws(() => summariseChat("[13/11/2026, 21:41:05] Bert: x\n[13/11/2026, 21:42:00] Sophie: y\n[13/11/2026, 21:42:00] Al: y", "WhatsApp Chat with Softball.txt"));
});

test("an import never double counts a day the phone already logged", async () => {
  const { touches } = await import("../js/people.js");
  const s = fakeStore({ "days/2026-12-01": { Ana: { whatsapp: 1 } }, "import/whatsapp/ana": { Ana: { "2026-12-01": { whatsapp: 5 }, "2026-11-30": { whatsapp: 2 } } } });
  assert.deepEqual(touches(s).map((t) => [t.day, t.n]), [["2026-12-01", 1], ["2026-11-30", 2]]);
});
