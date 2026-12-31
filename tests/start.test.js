import { test } from "node:test";
import assert from "node:assert/strict";
import "./setup.js";
import { stepOf, writingBlock, pieceFor, fallbackPiece, setUp, showInStudy, wroteOn, sizeAsk, logEntry, withPickup,
  wufrWithPickup, withJot, jotsText, clockText, blockTimes, isWorksheet, MAX_JOTS, SIZES } from "../js/start-core.js";

// A made-up Monday with made-up pieces.
const D = "2027-03-01";
const ev = (id, title, h1, h2, day = D) => ({ id, title, start: `${day}T${h1}:00`, end: `${day}T${h2}:00`, allDay: false });
const pieces = [
  { id: "p-lamp", title: "The Lamp", track: "ilkwim", stage: "Draft", publish: "2027-03-10", link: "https://example.substack.com/p/x" },
  { id: "p-lamp2", title: "The Lamp Post", track: "ilkwim", stage: "Idea", publish: "2027-03-24" },
  { id: "i-ferry", title: "Ferry", track: "fiction", stage: "Draft", link: "https://docs.google.com/document/d/abc", pickup: { line: "Dock scene next.", at: "2027-02-27T09:00:00Z" } },
  { id: "i-old", title: "Old one", track: "ilkwim", stage: "Out" },
  { id: "n-1", title: "Lamp", track: "note", stage: "Note" },
];

test("the step is whatever follows Writing in the block's title", () => {
  assert.equal(stepOf("◆ Writing: The Lamp, cut the opening"), "The Lamp, cut the opening");
  assert.equal(stepOf("◆ Writing · Ferry"), "Ferry");
  assert.equal(stepOf("◆ Writing"), "");
  assert.equal(stepOf("Write: draft"), "draft");
  assert.equal(stepOf("◆ Writing Club"), null);
  assert.equal(stepOf("◆ Walk Mara"), null);
  assert.equal(stepOf("Writer's lunch"), null);
});

test("today's block: the first writing event of the day, timed events only", () => {
  const events = [ev("b", "◆ Writing: Ferry", "17:00", "17:30"), ev("a", "◆ Writing: The Lamp, cut", "08:00", "08:30"),
    { id: "x", title: "◆ Writing", allDay: true }, ev("y", "◆ Writing: tomorrow", "08:00", "08:30", "2027-03-02"), ev("w", "◆ Walk Mara", "12:00", "12:30")];
  assert.deepEqual(writingBlock(events, D), { id: "a", step: "The Lamp, cut", start: `${D}T08:00:00`, end: `${D}T08:30:00` });
  assert.equal(writingBlock([], D), null);
});

test("the piece a step names: whole words, the longest title wins, finished pieces and notes never", () => {
  assert.equal(pieceFor("The Lamp, cut the opening", pieces).id, "p-lamp");
  assert.equal(pieceFor("The Lamp Post: gather", pieces).id, "p-lamp2");
  assert.equal(pieceFor("ferry: the dock scene", pieces).id, "i-ferry");
  assert.equal(pieceFor("Old one, polish", pieces), null);
  assert.equal(pieceFor("Lampshade", pieces), null);
});

test("with no named piece: Alfred's pick, then the last one stopped on, then the next post", () => {
  assert.equal(fallbackPiece(pieces, { piece: "p-lamp2" }, D).id, "p-lamp2");
  assert.equal(fallbackPiece(pieces, null, D).id, "i-ferry");
  assert.equal(fallbackPiece(pieces.filter((p) => !p.pickup), null, D).id, "p-lamp");
  assert.equal(fallbackPiece([], null, D), null);
});

test("set-up from the calendar block, the piece's last line and the morning question", () => {
  const now = new Date(2027, 2, 1, 7, 50);
  const s = setUp({ events: [ev("a", "◆ Writing: Ferry, the dock scene", "08:00", "08:30")], pieces, startRow: { question: "Who speaks first?" }, now });
  assert.equal(s.kind, "piece"); assert.equal(s.piece.id, "i-ferry"); assert.equal(s.step, "Ferry, the dock scene");
  assert.equal(s.stopped, "Dock scene next."); assert.equal(s.question, "Who speaks first?");
  assert.equal(s.link, "https://docs.google.com/document/d/abc");
  // Picking another piece by hand drops a step that names a different one.
  const p = setUp({ events: [ev("a", "◆ Writing: Ferry, the dock scene", "08:00", "08:30")], pieces, now, pickId: "p-lamp" });
  assert.equal(p.piece.id, "p-lamp"); assert.equal(p.step, ""); assert.equal(p.stopped, "");
  // Nothing to go on at all.
  assert.equal(setUp({ events: [], pieces: [], now }).kind, "free");
});

test("WUFR worksheet days: the worksheet link from the morning, its own last line, never a piece", () => {
  assert.ok(isWorksheet("WUFR worksheet")); assert.ok(!isWorksheet("WUFR: running order"));
  const now = new Date(2027, 2, 1, 7, 50);
  const s = setUp({ events: [ev("a", "◆ Writing: WUFR worksheet", "08:00", "08:30")], pieces,
    startRow: { kind: "wufr", question: "Which ID would you say on air?", link: "https://docs.google.com/document/d/ws" },
    wufrPickup: { line: "Weather bit needs a punchline.", jots: [{ text: "Fog, mostly.", at: "x" }] }, now });
  assert.equal(s.kind, "wufr"); assert.equal(s.piece, null); assert.equal(s.title, "WUFR worksheet");
  assert.equal(s.link, "https://docs.google.com/document/d/ws"); assert.equal(s.stopped, "Weather bit needs a punchline.");
  assert.equal(s.jots.length, 1);
  // Only https links open.
  assert.equal(setUp({ events: [ev("a", "◆ Writing: WUFR worksheet", "08:00", "08:30")], startRow: { link: "javascript:alert(1)" }, now }).link, null);
});

test("the Study shows the card from half an hour before to 90 minutes after, until something's written", () => {
  const b = { start: `${D}T08:00:00`, end: `${D}T08:30:00` };
  assert.equal(showInStudy(b, new Date(2027, 2, 1, 7, 29), false), false);
  assert.equal(showInStudy(b, new Date(2027, 2, 1, 7, 30), false), true);
  assert.equal(showInStudy(b, new Date(2027, 2, 1, 10, 0), false), true);
  assert.equal(showInStudy(b, new Date(2027, 2, 1, 10, 1), false), false);
  assert.equal(showInStudy(b, new Date(2027, 2, 1, 8, 0), true), false);
  assert.equal(showInStudy(null, new Date(2027, 2, 1, 8, 0), false), false);
  const t = new Date(2027, 2, 1, 8, 10).getTime();
  assert.ok(wroteOn([{ k: "focus", label: "Writing", t }], D));
  assert.ok(!wroteOn([{ k: "focus", label: "Bootcamp", t }, { k: "breathe", label: "Writing", t }], D));
});

test("each size asks for less", () => {
  assert.equal(sizeAsk("full", { step: "Ferry, the dock scene" }), "The whole step: Ferry, the dock scene.");
  assert.equal(sizeAsk("some", { question: "Who?" }), "One paragraph. Answer the question.");
  assert.equal(sizeAsk("some", {}), "One paragraph.");
  assert.equal(sizeAsk("fumes", {}), "One sentence. Type it here.");
  assert.deepEqual(Object.values(SIZES).map((s) => s.minutes), [30, 10, 2]);
});

test("every session is a Writing session in the Focus log, at least a minute, whatever its size", () => {
  const e = logEntry({ startedAt: 0, endedAt: 40e3, size: "fumes", piece: { id: "i-ferry", title: "Ferry" } });
  assert.deepEqual(e, { t: 40e3, k: "focus", m: 1, label: "Writing", size: "fumes", via: "start", piece: "i-ferry", pieceTitle: "Ferry" });
  assert.equal(logEntry({ startedAt: 0, endedAt: 13.4 * 60e3, size: "some" }).m, 13);
  assert.equal(logEntry({ startedAt: 0, endedAt: 60e3, size: "full" }).piece, undefined);
});

test("the closing line and Fumes sentences", () => {
  assert.deepEqual(withPickup({ title: "Ferry" }, "  Dock scene next. ", "T"), { title: "Ferry", pickup: { line: "Dock scene next.", at: "T" } });
  assert.equal(withPickup({ title: "Ferry" }, "   "), null);
  assert.deepEqual(wufrWithPickup({ jots: [] }, "Punchline", "T"), { jots: [], line: "Punchline", at: "T" });
  let row = { title: "Ferry" };
  for (let i = 0; i < MAX_JOTS + 3; i++) row = withJot(row, "s" + i, "T");
  assert.equal(row.jots.length, MAX_JOTS); assert.equal(row.jots.at(-1).text, "s" + (MAX_JOTS + 2));
  assert.equal(withJot(row, " "), null);
  assert.equal(jotsText([{ text: "One." }, { text: "Two." }]), "One.\n\nTwo.");
});

test("the clock counts down, then on", () => {
  assert.equal(clockText(9 * 60e3 + 5e3), "9:05");
  assert.equal(clockText(0), "0:00");
  assert.equal(clockText(-75e3), "+1:15");
  assert.equal(blockTimes({ start: `${D}T08:00:00`, end: `${D}T13:30:00` }), "8:00 to 1:30");
});
