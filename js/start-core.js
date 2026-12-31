// Start (James, 30 Dec 2026): help with the two minutes between "I should write" and writing. Starting and energy
// were the sticking points, so Start sets the session up in advance and lets the step shrink to fit the tank.
//   • The step comes from today's "◆ Writing: <piece>, <step>" block on the calendar (alfred calendar/<date>).
//   • "Stopped at" is the one line James left when he last stopped (desk pieces/<id>.pickup, or pickup/wufr).
//   • "Answer this first" is one small question Alfred leaves each morning (desk start/<date>).
//   • How much is in the tank? Plenty (30 min, the whole step), Some (10, a paragraph), Fumes (2, one sentence).
// Any session, whatever its size, is a Writing session in the Focus Room's log, so it ticks Write in the Ledger in
// full (James: "Any writing checks off the ledger"). On WUFR worksheet days the draft is the Producer's worksheet in
// Drive: Start only opens it. Nothing here ever writes to Drive. Pure functions, checked in tests/start.test.js;
// js/start.js draws the card and runs the clock.

import { cleanTitle } from "./calendar.js";
import { ymd } from "./dates.js";

/** The three sizes. `minutes` is the clock; the session can run past it, and stopping early still counts. */
export const SIZES = {
  full: { minutes: 30, name: "Plenty" },
  some: { minutes: 10, name: "Some" },
  fumes: { minutes: 2, name: "Fumes" },
};
export const SIZE_ORDER = ["full", "some", "fumes"];

/** The Study shows the Start card from half an hour before the block until 90 minutes after it ends. */
export const SHOW_BEFORE_MIN = 30;
export const SHOW_AFTER_MIN = 90;
/** Fumes sentences waiting to go in a draft: at most this many are kept on a piece. */
export const MAX_JOTS = 20;

const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const finished = (p) => p.stage === (p.track === "ilkwim" ? "Out" : "Done") || p.stage === "Skipped";
/** Pieces worth writing: open ones, leaving out jottings and scraps (raw material, not a session's work). */
export const writable = (pieces) => pieces.filter((p) => p && p.title && !finished(p) && !["note", "scrap"].includes(p.track));

/** "◆ Writing: Tribeca, fix the ending" -> "Tribeca, fix the ending"; "◆ Writing" -> ""; anything else -> null. */
export function stepOf(title) {
  const { display } = cleanTitle(title);
  const m = /^writ(?:ing|e)\b(?!\s*club)\s*[:·\-–—]?\s*(.*)$/i.exec(display); // Writing Club is a club, not a session
  return m ? m[1].trim() : null;
}

/** Today's writing block from the calendar: { id, step, start, end } for the first one on `day`, or null. */
export function writingBlock(events = [], day) {
  const blocks = events.filter((e) => e && !e.allDay && e.start && e.end && ymd(new Date(e.start)) === day && stepOf(e.title) != null)
    .sort((a, b) => new Date(a.start) - new Date(b.start));
  const e = blocks[0];
  return e ? { id: e.id, step: stepOf(e.title), start: e.start, end: e.end } : null;
}

export const isWorksheet = (step) => /\bwufr\b.*\bworksheet\b/i.test(step || "");

/** The piece a step names: the open piece whose title appears in it (the longest such title wins), or null. */
export function pieceFor(step, pieces) {
  const s = ` ${norm(step)} `;
  let best = null;
  for (const p of writable(pieces)) {
    const t = norm(p.title);
    if (t.length >= 3 && s.includes(` ${t} `) && (!best || t.length > norm(best.title).length)) best = p;
  }
  return best;
}

/** With no block naming a piece: the piece Alfred named this morning, else the one last stopped on, else the next post. */
export function fallbackPiece(pieces, startRow, today) {
  const open = writable(pieces);
  const named = startRow?.piece && open.find((p) => p.id === startRow.piece);
  if (named) return named;
  const stopped = open.filter((p) => p.pickup?.at).sort((a, b) => b.pickup.at.localeCompare(a.pickup.at))[0];
  if (stopped) return stopped;
  return open.filter((p) => p.track === "ilkwim" && p.publish && p.publish >= today).sort((a, b) => a.publish.localeCompare(b.publish))[0] || null;
}

/**
 * Everything the Start card shows: { block, kind: "piece"|"wufr"|"free", step, piece, title, stopped, question,
 * link, jots }. `pieces` are desk pieces with their ids; `startRow` is desk start/<today>; `wufrPickup` is desk
 * pickup/wufr. A piece James picks by hand (`pickId`) wins over the block's.
 */
export function setUp({ events = [], pieces = [], startRow = null, wufrPickup = null, now = new Date(), pickId = null }) {
  const today = ymd(now);
  const block = writingBlock(events, today);
  const step = block?.step || "";
  const picked = pickId && writable(pieces).find((p) => p.id === pickId);
  if (!picked && (isWorksheet(step) || (!step && startRow?.kind === "wufr"))) {
    return { block, kind: "wufr", step: step || "WUFR worksheet", piece: null, title: "WUFR worksheet",
      stopped: wufrPickup?.line || "", question: startRow?.question || "", link: safeLink(startRow?.link), jots: wufrPickup?.jots || [] };
  }
  const piece = picked || (step && pieceFor(step, pieces)) || fallbackPiece(pieces, startRow, today);
  if (!piece) return { block, kind: "free", step, piece: null, title: step || "Writing", stopped: "", question: startRow?.question || "", link: null, jots: [] };
  return { block, kind: "piece", step: picked && step && !pieceFor(step, [picked]) ? "" : step, piece, title: piece.title,
    stopped: piece.pickup?.line || "", question: startRow?.question || "", link: safeLink(piece.link), jots: piece.jots || [] };
}

/** Only web addresses open from the card. */
export const safeLink = (u) => (/^https:\/\//i.test(u || "") ? u : null);

/** Whether the Study should show the card: around today's block, unless James has already written today. */
export function showInStudy(block, now, writtenToday) {
  if (!block || writtenToday) return false;
  const t = now.getTime();
  return t >= new Date(block.start).getTime() - SHOW_BEFORE_MIN * 60e3 && t <= new Date(block.end).getTime() + SHOW_AFTER_MIN * 60e3;
}

/** Any Writing session logged in the Focus Room on `day` (from Start or the room itself). */
export const wroteOn = (logs, day) => logs.some((e) => e && e.k === "focus" && e.label === "Writing" && ymd(new Date(e.t)) === day);

/** What each size asks of today's session, in a few words. */
export function sizeAsk(size, s) {
  if (size === "full") return s.step ? `The whole step: ${s.step}.` : "The whole step.";
  if (size === "some") return s.question ? "One paragraph. Answer the question." : "One paragraph.";
  return "One sentence. Type it here.";
}

/**
 * The Focus Room log entry for a finished Start session. Any time at all counts as a minute: two minutes on
 * fumes that came to forty seconds is still writing. { t, k, m, label, size, via, piece?, pieceTitle? }
 */
export function logEntry({ startedAt, endedAt, size, piece }) {
  const m = Math.max(1, Math.round((endedAt - startedAt) / 60e3));
  const e = { t: endedAt, k: "focus", m, label: "Writing", size, via: "start" };
  if (piece) { e.piece = piece.id; e.pieceTitle = piece.title; }
  return e;
}

/** A row (a piece, or pickup/wufr) with James's closing line, or null when he left none. */
export function withPickup(row, line, at = new Date().toISOString()) {
  const l = String(line || "").trim().slice(0, 280);
  return l ? { ...(row || {}), pickup: { line: l, at } } : null;
}
/** pickup/wufr keeps the same shape as a piece's pickup, flattened: { line, at, jots }. */
export function wufrWithPickup(row, line, at = new Date().toISOString()) {
  const l = String(line || "").trim().slice(0, 280);
  return l ? { ...(row || {}), line: l, at } : null;
}

/** A row with a Fumes sentence added to its jots (newest last, at most MAX_JOTS), or null for an empty one. */
export function withJot(row, text, at = new Date().toISOString()) {
  const t = String(text || "").trim().slice(0, 1000);
  return t ? { ...(row || {}), jots: [...(row?.jots || []), { text: t, at }].slice(-MAX_JOTS) } : null;
}

/** The jots as plain text, one per paragraph, ready to paste into the draft. */
export const jotsText = (jots = []) => jots.map((j) => j.text).join("\n\n");

/** m:ss for the clock; past the end it counts on as "+m:ss". */
export function clockText(leftMs) {
  const over = leftMs < 0, t = Math.floor(Math.abs(leftMs) / 1000);
  return `${over ? "+" : ""}${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

/** "8:00 to 8:30" for a block. */
export function blockTimes(block) {
  const f = (s) => { const d = new Date(s), h = d.getHours(); return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")}`; };
  return block ? `${f(block.start)} to ${f(block.end)}` : "";
}
