// Push taps (js/push.js): the device's subscription row and the key it needs. Shared by any kind of tap.
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { b64urlToBytes, subscriptionRow, deviceId, withKind } from "../js/push.js";
import { payloadToNotice } from "../supabase/functions/breather/notice.js";

test("b64urlToBytes reads a VAPID public key", () => {
  assert.deepEqual([...b64urlToBytes("AQID_-8")], [1, 2, 3, 255, 239]);
});

test("subscriptionRow keeps only what the server needs to send", () => {
  const sub = { endpoint: "https://push.example/abc", expirationTime: null, keys: { p256dh: "P", auth: "A" } };
  assert.deepEqual(subscriptionRow(sub, { ua: "Android", at: "2026-12-11T12:00:00Z", kinds: { breather: true } }),
    { endpoint: "https://push.example/abc", keys: { p256dh: "P", auth: "A" }, ua: "Android", at: "2026-12-11T12:00:00Z", kinds: { breather: true } });
});

test("deviceId is made once and then kept", () => {
  const mem = new Map(), store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const a = deviceId(store), b = deviceId(store);
  assert.match(a, /^[a-z0-9]{10,}$/);
  assert.equal(a, b);
});

test("withKind turns one kind on or off and says when none is left", () => {
  assert.deepEqual(withKind({ kinds: { breather: true } }, "breather", false), { kinds: {}, empty: true });
  assert.deepEqual(withKind({ kinds: { note: true } }, "breather", true), { kinds: { note: true, breather: true }, empty: false });
  assert.deepEqual(withKind(undefined, "breather", true), { kinds: { breather: true }, empty: false });
});

test("payloadToNotice builds the quiet notification and where a tap goes", () => {
  const n = payloadToNotice({ kind: "breather", title: "Ten minutes", body: "Fourteen minutes before your next thing. Want them?", minutes: 14 });
  assert.equal(n.title, "Ten minutes");
  assert.equal(n.options.tag, "breather");
  assert.equal(n.options.renotify, false);
  assert.deepEqual(n.options.actions, [{ action: "not-today", title: "Not today" }]);
  assert.equal(n.options.data.open, "index.html#breather?m=14");
  assert.equal(n.options.data.notToday, "index.html#breather-not-today");
  assert.equal(payloadToNotice({ kind: "other", title: "T", body: "B", open: "todo.html" }).options.data.open, "todo.html");
});

import { tapBody } from "../supabase/functions/breather/notice.js";

test("tapBody says how long in words, and offers ten minutes of a long gap", () => {
  assert.equal(tapBody(14), "Fourteen minutes before your next thing. Want them?");
  assert.equal(tapBody(10), "Ten minutes before your next thing. Want them?");
  assert.equal(tapBody(27), "Twenty-seven minutes before your next thing. Want them?");
  assert.equal(tapBody(30), "Half an hour before anything else. Want ten minutes of it?");
});

import { resumedRow } from "../js/focus-core.js";

test("resuming a paused Focus session pushes its end on by the pause", () => {
  assert.deepEqual(resumedRow({ start: "2026-12-10T16:00:00.000Z", minutes: 57 }, 20 * 60000), { start: "2026-12-10T16:20:00.000Z", minutes: 57 });
  assert.equal(resumedRow(null, 60000), null);
});

test("the morning note's tap says it's ready and opens that day's note", async () => {
  const { morningTap } = await import("../supabase/functions/alfred-mail/tap.js");
  assert.deepEqual(morningTap({ subject: "Alfred · Friday 12 December", preheader: "A quiet day, one errand." }, "outbox/2026-12-12"),
    { title: "The morning note", body: "A quiet day, one errand.", open: "index.html#morning?d=2026-12-12" });
  assert.equal(morningTap({ subject: "Alfred · Friday 12 December" }, "outbox/2026-12-12").body, "Friday 12 December. It's ready when you are.");
  const n = payloadToNotice({ kind: "morning", ...morningTap({ subject: "S" }, "outbox/2026-12-12") });
  assert.equal(n.options.tag, "morning");
  assert.deepEqual(n.options.actions, []);
  assert.equal(n.options.data.open, "index.html#morning?d=2026-12-12");
});

test("morningNoteHtml lays out the note and links an outfit to the Wardrobe", async () => {
  const { morningNoteHtml } = await import("../js/study.js");
  assert.equal(morningNoteHtml(null), "");
  const html = morningNoteHtml({ subject: "S", greeting: "Morning <you>.", signoff: "Onwards.",
    sections: [{ heading: "Today", items: ["Post the parcel", { text: "Ring the garage", followup: "f-x" }] },
      { heading: "Outfit", items: ["Navy jumper"], pieces: ["p1"] }, { heading: "Empty", items: [] }] });
  assert.match(html, /Morning &lt;you&gt;\./);
  assert.match(html, /<li>Ring the garage<\/li>/);
  assert.match(html, /href="wardrobe\.html#looks"/);
  assert.doesNotMatch(html, /Empty/);
  assert.match(html, /Onwards\./);
});

test("a section's own link opens in a new tab, https only (the WUFR worksheet)", async () => {
  const { morningNoteHtml } = await import("../js/study.js");
  const one = (link) => morningNoteHtml({ subject: "S", sections: [{ heading: "WUFR writing", items: ["Sponsor spot"], link }] });
  const ok = one({ href: "https://docs.example.com/d/abc?x=1&y=2", label: "Open the worksheet" });
  assert.match(ok, /href="https:\/\/docs\.example\.com\/d\/abc\?x=1&amp;y=2" target="_blank" rel="noopener">Open the worksheet</);
  assert.match(one({ href: "https://example.com/" }), />Open it</);
  assert.doesNotMatch(one({ href: "javascript:alert(1)", label: "x" }), /<a /);
  assert.doesNotMatch(one({ href: "http://example.com/", label: "x" }), /<a /);
  assert.doesNotMatch(one({ href: 'https://e.com/"onmouseover=x', label: "x" }), /<a /);
  assert.doesNotMatch(one(undefined), /<a /);
});

test("a follow-up in the note gets buttons while due, and says what was settled", async () => {
  const { morningNoteHtml, settleFollowup } = await import("../js/study.js");
  const note = { subject: "S", sections: [{ heading: "Follow-ups", items: [{ text: "Quote back?", followup: "f-q" }] }] };
  const rows = { "f-q": { what: "Quote", status: "open", checkOn: "2026-12-12" } };
  const html = (r) => morningNoteHtml(note, { followup: () => r, today: "2026-12-12" });
  assert.match(html(rows["f-q"]), /data-f="f-q" data-a="done">Done</);
  assert.match(html(rows["f-q"]), /data-a="later">In 3 days</);
  assert.match(html({ status: "done" }), /Done\. I'll stop asking\./);
  assert.match(html({ status: "open", checkOn: "2026-12-15" }), /I'll ask again on Tue 15 Dec\./);
  assert.doesNotMatch(html(null), /button/);
  assert.deepEqual(settleFollowup("done", "2026-12-12"), { status: "done", settledAt: "2026-12-12", settledBy: "study" });
  assert.deepEqual(settleFollowup("later", "2026-12-12"), { status: "open", checkOn: "2026-12-15" });
});
