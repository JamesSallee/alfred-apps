// The Alfred page (alfred.html): which pose Alfred is in, what he says, and the day's moments.
// Pure functions, no DOM, so tests/alfred-page.test.js can check them.
//
// Where the pose comes from: Alfred's `alfred` / `launcher` row (the one the phone's tile reads, written every
// 5 minutes by the calendar sync) when it's fresh; otherwise the same day plan, worked out here from today's calendar
// (`alfred` calendar/<date>) and the week's meetings (`shutdown` plans/<Monday>), with the clock underneath. The day
// plan itself lives in supabase/functions/alfred-gtasks/pose.js, so the page and the sync can't drift apart.
// Lines are Alfred's defaults; a row's own line wins. Never a pose or line about phone or TV time, never a score.

export { POSES, poseForTitle, plainTitle, restingAt, dayRuns, launcherRow, ny } from "../supabase/functions/alfred-gtasks/pose.js";
import { POSES, dayItems, launcherRow, ny, hm, toMin } from "../supabase/functions/alfred-gtasks/pose.js";

/** Minutes since midnight in New York. */
export const minutesOf = (d) => ny(d).min;

/** Today's moments for the panel, by time: { from, to, title, pose, kind }. Meetings are only ever "Meeting". */
export function dayMoments({ events = [], meetings = [] } = {}, day) {
  return dayItems({ events, meetings }, day).map((x) => ({ ...x, from: hm(x.from), to: hm(Math.min(x.to, 1439)) }));
}

/** Is the launcher row good for now? Today's date and before validUntil (default 4 am the next day). */
export function rowFresh(row, now) {
  if (!row || !row.date || !row.pose || !row.updatedAt) return false;
  const { day: today, min } = ny(now);
  // Before 4 am the row for yesterday still counts, as on the tile.
  const yesterday = ny(new Date(now).getTime() - 864e5).day;
  if (row.date !== today && !(row.date === yesterday && min < 4 * 60)) return false;
  if (row.validUntil && Date.parse(row.validUntil) <= new Date(now).getTime()) return false;
  return true;
}

const known = (p) => (p in POSES ? p : "standby");
const lineFor = (pose, line) => (String(line || "").trim() || POSES[pose]);

/** The pose and line to show now: { pose, line, from: "row" | "calendar" }. A fresh row wins (its moment, else its
 *  pose; after midnight only its pose); otherwise the same day plan the calendar sync writes, worked out here. */
export function pickPose({ row = null, events = [], meetings = [], now = new Date() } = {}) {
  const { day, min } = ny(now);
  if (rowFresh(row, now)) {
    const mine = row.date === day;
    const mo = (mine ? row.moments || [] : []).find((x) => x && x.from && x.to && toMin(x.from) <= min && min < toMin(x.to));
    if (mo) { const pose = known(mo.pose); return { pose, line: lineFor(pose, mo.line), from: "row" }; }
    const pose = known(row.pose);
    return { pose, line: lineFor(pose, row.line), from: "row" };
  }
  const r = launcherRow({ events, meetings, now });
  return { pose: r.pose, line: r.line, from: "calendar" };
}

/** Is it dark out? A rough New York sunset by month, and dark winter mornings. Drives the lamp and the window. */
export function isEvening(now) {
  const m = minutesOf(now), mon = Number(ny(now).day.slice(5, 7)) - 1; // 0 = Jan
  const SUNSET = [17 * 60, 17 * 60 + 30, 19 * 60, 19 * 60 + 30, 20 * 60, 20 * 60 + 20, 20 * 60 + 20, 19 * 60 + 50, 19 * 60, 18 * 60 + 15, 16 * 60 + 50, 16 * 60 + 30];
  const SUNRISE = [7 * 60 + 15, 7 * 60, 6 * 60 + 45, 6 * 60 + 30, 5 * 60 + 45, 5 * 60 + 25, 5 * 60 + 35, 6 * 60, 6 * 60 + 30, 7 * 60, 6 * 60 + 40, 7 * 60 + 5];
  return m >= SUNSET[mon] || m < SUNRISE[mon];
}

/** Follow-ups Alfred wants answered: open and due (no checkOn, or checkOn today or before). */
export function dueFollowups(rows, today) {
  return rows.filter((r) => r.value && r.value.status === "open" && (!r.value.checkOn || r.value.checkOn <= today))
    .map((r) => ({ id: r.key.slice("followups/".length), what: r.value.what || "", why: r.value.why || "" }));
}

/** Reading Room pieces saved in the last three days and not read yet (the bookshelf only lights up for these). */
export function freshReading(items, now) {
  const since = now.getTime() - 3 * 864e5;
  return items.filter((x) => x && x.kind !== "curio" && !x.readAt && !x.filedAt && Date.parse(x.savedAt || 0) >= since);
}
