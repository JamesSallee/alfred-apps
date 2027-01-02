// Alfred's pose through the day: the `alfred` / `launcher` row that the phone's Alfred tile (Pocket) reads, written
// by the 5-minute calendar sync (index.ts). Pure functions, no imports, so node --test can check them.
// Tests: tests/pose.test.js.
//
// The day is laid out minute by minute in New York time: a resting pose by the clock underneath (planning first
// thing, standby through the workday, tea, the armchair, bed, asleep), then James's own calendar events on top
// (◆ blocks by their title; anything else he's going out to gets the pocket watch from half an hour before), then
// the work meetings (times only, never a topic). The runs become the row's `moments`, each inside the day, two-digit
// HH:MM, `to` after `from`, nothing past 23:59, so the launcher can read every one.
//
// Family-calendar meals come in with `family: true` and `out` (isOut): a meal out gets the pocket watch like any
// engagement; a meal at home leaves him as he is (19 Dec).

export const TZ = "America/New_York";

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
  [/dolphins|\bcornell\b.*(hockey|🏒|\bvs\b|\s@\s)|(hockey|🏒).*\bcornell\b|big red hockey/i, "dolphins"], // game day (Cornell hockey too, until it has its own pose)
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

/** The pose for a calendar title, or null when nothing fits (an appointment, a dinner). */
export function poseForTitle(title) {
  const t = String(title || "").replace(/^◆\s*/, "");
  for (const [re, pose] of RULES) if (re.test(t)) return pose;
  return null;
}
/** Is a Family-calendar meal one he goes out for? A place set on the event, or a title like "Dinner at Uva Rossa". */
export function isOut(title, location) {
  if (String(location || "").trim()) return true;
  const t = plainTitle(title);
  return !/\bat home\b|\bin\b/i.test(t) && /\b(at|out|restaurant)\b/i.test(t);
}
/** Is this a Dolphins or Cornell hockey game? Used to pick games (and only games) off the shared calendar, which
 *  carries them as "🐬 - Miami Dolphins @ GB". Both teams' games are James's (20 Dec). A Cornell event counts only
 *  when it looks like a game: "hockey", a 🏒, or "vs" / "@" an opponent. */
const DOLPHINS = /\bdolphins\b/i;
const CORNELL = /\bcornell\b.*(hockey|🏒|\bvs\b|\s@\s)|(hockey|🏒).*\bcornell\b|big red hockey/i;
export const isGame = (title) => DOLPHINS.test(String(title || "")) || CORNELL.test(String(title || ""));
/** What to search the shared calendar for (Google's free-text q); isGame then decides. */
export const GAME_SEARCHES = ["Dolphins", "Cornell"];
export const plainTitle = (t) => String(t || "").replace(/^◆\s*/, "").trim();

const pad = (n) => String(n).padStart(2, "0");
export const hm = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
export const toMin = (s) => { const [h, m] = String(s).split(":").map(Number); return h * 60 + (m || 0); };

const PARTS = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** A moment in New York: { day: "YYYY-MM-DD", min: minutes since midnight }. */
export function ny(when) {
  const p = Object.fromEntries(PARTS.formatToParts(new Date(when)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, min: (Number(p.hour) % 24) * 60 + Number(p.minute) };
}
const isWeekend = (day) => { const d = new Date(day + "T12:00:00Z").getUTCDay(); return d === 0 || d === 6; };

/** Resting pose by the clock, when nothing's on. Weekends get tea in the day instead of standing by. */
export function restingAt(min, weekend) {
  if (min < 5 * 60 + 30 || min >= 23 * 60) return "off-duty";
  if (min < 9 * 60) return "planning";
  if (min < 17 * 60) return weekend ? "tea" : "standby";
  if (min < 19 * 60) return "tea";
  if (min < 22 * 60) return "armchair";
  return "bedtime";
}

/** Today's events and meetings as { from, to, title, pose, kind } in minutes, clipped to the day. All-day events and
 *  other days are left out. kind: block (a ◆ block or one Alfred made) | event (anything else of James's) | meeting. */
export function dayItems({ events = [], meetings = [] } = {}, day) {
  const out = [];
  for (const e of events) {
    if (!e || e.allDay || !e.start || !e.end) continue;
    const s = ny(e.start), en = ny(e.end);
    if (s.day > day || en.day < day) continue;
    const from = s.day < day ? 0 : s.min, to = en.day > day ? 1440 : en.min;
    if (to <= from) continue;
    if (e.family) { // Family meals: out → the pocket watch; at home → nothing, unless the title names a pose
      if (e.out) { out.push({ from, to, title: plainTitle(e.title), pose: null, kind: "event" }); continue; }
      if (!poseForTitle(e.title)) continue;
    }
    out.push({ from, to, title: plainTitle(e.title), pose: poseForTitle(e.title), kind: e.alfred || /^◆/.test(e.title || "") ? "block" : "event" });
  }
  for (const b of meetings) {
    if (!b || b.day !== day || !b.start || !b.end) continue;
    const from = toMin(b.start), to = toMin(b.end);
    if (to > from) out.push({ from, to, title: "Meeting", pose: "meeting", kind: "meeting" });
  }
  return out.sort((a, b) => a.from - b.from || a.to - b.to);
}

/** The day as runs of one pose: [{ from: "HH:MM", to: "HH:MM", pose, line }], covering 00:00–23:59. */
export function dayRuns({ events = [], meetings = [] } = {}, day) {
  const weekend = isWeekend(day), t = new Array(1440);
  for (let m = 0; m < 1440; m++) t[m] = restingAt(m, weekend);
  const fill = (from, to, pose) => { for (let m = Math.max(0, from); m < Math.min(1440, to); m++) t[m] = pose; };
  const items = dayItems({ events, meetings }, day);
  for (const x of items) if (x.kind === "block" && x.pose) fill(x.from, x.to, x.pose);
  for (const x of items) if (x.kind === "event") { if (x.pose) fill(x.from, x.to, x.pose); else fill(x.from - 30, x.to, "leave"); }
  for (const x of items) if (x.kind === "meeting") fill(x.from, x.to, "meeting");
  const runs = [];
  for (let m = 0; m < 1440; m++) {
    const last = runs[runs.length - 1];
    if (last && last.pose === t[m]) last.end = m + 1; else runs.push({ start: m, end: m + 1, pose: t[m] });
  }
  return runs.map((r) => ({ from: hm(r.start), to: hm(Math.min(r.end, 1439)), pose: r.pose, line: POSES[r.pose] }))
    .filter((r) => toMin(r.to) > toMin(r.from));
}

/** The launcher row for this moment: the pose now and the whole day's moments. No validUntil: the launcher then
 *  keeps it until 4 am the next day. */
export function launcherRow({ events = [], meetings = [], now = new Date() } = {}) {
  const { day, min } = ny(now);
  const moments = dayRuns({ events, meetings }, day);
  const cur = moments.find((r) => toMin(r.from) <= min && min < toMin(r.to)) || moments[moments.length - 1];
  return { pose: cur.pose, line: cur.line, date: day, updatedAt: new Date(now).toISOString(), moments };
}

/** Is the new row worth writing? Only when the day, the pose now or the moments changed, or the row is getting old
 *  (the launcher wants one saved within 28 hours). */
export function rowChanged(was, next, now = new Date()) {
  if (!was || was.date !== next.date || was.pose !== next.pose) return true;
  // Field by field, not JSON.stringify: the saved row comes back from jsonb with its keys re-sorted.
  const a = was.moments || [], b = next.moments || [];
  const same = a.length === b.length && a.every((m, i) => ["from", "to", "pose", "line"].every((k) => m?.[k] === b[i]?.[k]));
  if (!same) return true;
  return !(Date.parse(was.updatedAt) > new Date(now).getTime() - 20 * 3600e3);
}
