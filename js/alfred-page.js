// The Alfred page (alfred.html): which pose Alfred is in, what he says, and the day's moments.
// Pure functions, no DOM, so tests/alfred-page.test.js can check them.
//
// Where the pose comes from, in order:
//   1. Alfred's own `alfred` / `launcher` row, when it's fresh (today's date, before `validUntil`, default 4 am the
//      next day): the moment we're in, else the row's resting pose. The same row the phone's tile reads.
//   2. Otherwise worked out here from today's calendar (`alfred` calendar/<date>) and the week's work meetings
//      (`shutdown` plans/<Monday>, times only): the event we're in, or one starting within 15 minutes.
//   3. Otherwise the time of day: planning first thing, standby through the workday, tea, the armchair, bed.
// Lines are Alfred's defaults; a row's own line wins. Never a pose or line about phone or TV time, never a score.

export const POSES = {
  planning: "A manageable day.",
  standby: "At your service.",
  tea: "Tea seems appropriate.",
  leave: "Your next engagement, sir.",
  "well-done": "Well done, sir.",
  "off-duty": "Goodnight, sir.",
  walk: "Might I suggest a walk?",
  umbrella: "A wet night for driving.",
  writing: "The page awaits.",
  piano: "A little music.",
  reading: "Fresh reading on the shelf.",
  dolphins: "Game day, sir.",
  armchair: "A well-earned pause.",
  workout: "Limber up, sir.",
  tinkering: "Tinkering time.",
  meeting: "Your next engagement, sir.",
  "writing-club": "Writing Club tonight.",
  chores: "A few jobs, then done.",
  texts: "Someone to catch up with.",
  "mara-games": "Games with Mara.",
  podcast: "On air shortly.",
  bedtime: "Time to wind down, sir.",
};

// A calendar title to a pose. First match wins, so the narrow ones come first.
const RULES = [
  [/writing club/i, "writing-club"],
  [/mara games|mara:|clubhouse/i, "mara-games"],
  [/walk mara|mara walk|\bwalk\b/i, "walk"],
  [/piano/i, "piano"],
  [/dolphins/i, "dolphins"],
  [/podcast|wufr|radio|booth|record(ing)?\b/i, "podcast"],
  [/writ|ilkwim|draft|\bedit|fieri|slaps/i, "writing"],
  [/workout|yoga|strength|cardio|\brun\b|\bride\b|gym|peloton|stretch|swim/i, "workout"],
  [/study|tinker|coding|bootcamp|build/i, "tinkering"],
  [/chore|tidy|clean|laundry|errand|house job|\bshop\b/i, "chores"],
  [/\btexts?\b|\bcalls?\b|catch up|keep in touch/i, "texts"],
  [/\bread/i, "reading"],
  [/\bbed\b|bedtime|wind down/i, "bedtime"],
  [/meeting/i, "meeting"],
];

const pad = (n) => String(n).padStart(2, "0");
/** Minutes since midnight of a Date. */
export const minutesOf = (d) => d.getHours() * 60 + d.getMinutes();
const hm = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const toMin = (s) => { const [h, m] = String(s).split(":").map(Number); return h * 60 + (m || 0); };

/** The pose for a calendar title, or null when nothing fits (an appointment, a dinner). */
export function poseForTitle(title) {
  const t = String(title || "").replace(/^◆\s*/, "");
  for (const [re, pose] of RULES) if (re.test(t)) return pose;
  return null;
}

/** A title fit to show: the ◆ dropped. Work meetings never reach here with a title. */
export const plainTitle = (t) => String(t || "").replace(/^◆\s*/, "").trim();

/** Today's moments, by time: { from, to, title, pose, kind } from the calendar and the work meetings.
 *  Meetings carry no topic: the title is always just "Meeting". All-day events are left out. */
export function dayMoments({ events = [], meetings = [] } = {}, day) {
  const out = [];
  for (const e of events) {
    if (!e || e.allDay || !e.start || !e.end) continue;
    const s = new Date(e.start), en = new Date(e.end);
    if (isNaN(s) || isNaN(en)) continue;
    const ds = `${s.getFullYear()}-${pad(s.getMonth() + 1)}-${pad(s.getDate())}`;
    if (day && ds !== day) continue;
    out.push({ from: hm(minutesOf(s)), to: hm(Math.max(minutesOf(s) + 1, en.getDate() !== s.getDate() ? 24 * 60 - 1 : minutesOf(en))),
      title: plainTitle(e.title), pose: poseForTitle(e.title), kind: e.alfred || /^◆/.test(e.title || "") ? "block" : "event" });
  }
  for (const b of meetings) {
    if (!b || (day && b.day !== day) || !b.start || !b.end) continue;
    out.push({ from: b.start, to: b.end, title: "Meeting", pose: "meeting", kind: "meeting" });
  }
  return out.sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
}

/** Resting pose by the clock, when nothing's on. Weekends get tea in the day instead of standing by. */
export function restingPose(now) {
  const m = minutesOf(now), wd = now.getDay(), weekend = wd === 0 || wd === 6;
  if (m < 5 * 60 + 30 || m >= 23 * 60) return "off-duty";
  if (m < 9 * 60) return "planning";
  if (m < 17 * 60) return weekend ? "tea" : "standby";
  if (m < 19 * 60) return "tea";
  if (m < 22 * 60) return "armchair";
  return "bedtime";
}

/** Is the launcher row good for now? Today's date and before validUntil (default 4 am the next day). */
export function rowFresh(row, now) {
  if (!row || !row.date || !row.pose) return false;
  const d = now, today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  // Before 4 am the row for yesterday still counts, as on the tile.
  const y = new Date(d); y.setDate(y.getDate() - 1);
  const yesterday = `${y.getFullYear()}-${pad(y.getMonth() + 1)}-${pad(y.getDate())}`;
  if (row.date !== today && !(row.date === yesterday && minutesOf(d) < 4 * 60)) return false;
  if (row.validUntil && Date.parse(row.validUntil) <= d.getTime()) return false;
  return true;
}

const known = (p) => (p in POSES ? p : "standby");
const lineFor = (pose, line) => (String(line || "").trim() || POSES[pose]);

/** The pose and line to show now: { pose, line, from: "row" | "calendar" | "clock", moment? }. */
export function pickPose({ row = null, events = [], meetings = [], now = new Date() } = {}) {
  const m = minutesOf(now);
  if (rowFresh(row, now)) {
    const mo = (row.moments || []).find((x) => x && x.from && x.to && toMin(x.from) <= m && m < toMin(x.to));
    if (mo) { const pose = known(mo.pose); return { pose, line: lineFor(pose, mo.line), from: "row" }; }
    const pose = known(row.pose);
    return { pose, line: lineFor(pose, row.line), from: "row" };
  }
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const ms = dayMoments({ events, meetings }, day);
  // In something now: its pose (an event with no pose of its own: he's out at it, so "leave").
  const inNow = ms.filter((x) => toMin(x.from) - 10 <= m && m < toMin(x.to));
  const pick = inNow.find((x) => x.kind === "meeting") || inNow.find((x) => x.pose) || inNow[0];
  if (pick) { const pose = pick.pose || "leave"; return { pose, line: POSES[pose], from: "calendar", moment: pick }; }
  // Something with a time and place coming up within 30 minutes: the pocket watch.
  const soon = ms.find((x) => x.kind !== "block" && toMin(x.from) > m && toMin(x.from) - m <= 30);
  if (soon) return { pose: "leave", line: POSES.leave, from: "calendar", moment: soon };
  const pose = restingPose(now);
  return { pose, line: POSES[pose], from: "clock" };
}

/** Is it dark out? A rough New York sunset by month, and dark winter mornings. Drives the lamp and the window. */
export function isEvening(now) {
  const m = minutesOf(now), mon = now.getMonth(); // 0 = Jan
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
