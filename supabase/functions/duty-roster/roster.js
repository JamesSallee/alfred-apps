// The duty roster: this week's workouts, planned and done, for the Ministry of Public Works game (its own project,
// agreed by James 1 Jan 2027). Pure functions, so tests can run them without Supabase; index.ts reads the rows.
//
// Planned sessions are Alfred's "◆ Workout: …" blocks (copied into alfred calendar/<date>), plus "◆ Walk Mara"
// times. Done comes from Peloton (training workouts/*), the watch (training body/<date> workouts without a
// `peloton` match) and the Ledger (days/<date>: done.workout, rest). Nothing else leaves: no weights, tiers, heart
// rate, food, sleep, steps, or any other calendar event or title.
//
// The three rules (James, 1 Jan 2027):
//   1. A moved block keeps its id, so the game sees the same session on a new day: a move, never a miss.
//   2. No record means "unknown", never "skipped".
//   3. The game never adds to or changes a workout. Nothing comes back.

export const ZONE = "America/New_York";
const SHORT = 10; // minutes: a Peloton add-on (a 5-minute core class) folds into the session it followed

/** "YYYY-MM-DD" and "HH:MM" in New York for an ISO time (with offset or Z). */
export function nyParts(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return null;
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

export const addDays = (s, n) => {
  const d = new Date(`${s}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const mondayOf = (s) => addDays(s, -((new Date(`${s}T12:00:00Z`).getUTCDay() + 6) % 7));
export const weekDates = (monday) => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

export function partOfDay(time) {
  const h = Number(String(time).slice(0, 2));
  if (h < 11) return "morning";
  if (h < 14) return "midday";
  if (h < 17) return "afternoon";
  return "evening";
}

const AREAS = { legs: "legs", leg: "legs", lower: "legs", glutes: "legs", upper: "upper", arms: "upper", chest: "upper", back: "upper", shoulders: "upper", core: "core", abs: "core", full: "full" };

/** What an Alfred block's title says: { types, area?, easy? }, or null if it isn't a workout block. */
export function readWorkoutTitle(title) {
  const m = /^◆\s*Workout\s*:\s*(.+)$/i.exec(String(title || "").trim());
  if (!m) return null;
  const t = m[1].toLowerCase();
  const types = [];
  if (/strength|lift|weights/.test(t)) types.push("strength");
  if (/cardio|ride|spin|bike|run|row/.test(t)) types.push("cardio");
  if (/yoga|stretch/.test(t)) types.push("yoga");
  if (!types.length) return null;
  const out = { types };
  if (types.includes("strength")) {
    const word = (/\(([^)]*)\)/.exec(t)?.[1] || "").split(/[^a-z]+/).find((w) => AREAS[w]);
    if (word) out.area = AREAS[word];
  }
  if (/\beasy\b/.test(t)) out.easy = true;
  return out;
}

export const isMaraWalk = (title) => /^◆\s*Walk Mara\b/i.test(String(title || "").trim());

/** A Peloton discipline or watch kind, in the roster's words (null = not a workout for the roster). */
export function kindOf(discipline) {
  const d = String(discipline || "").toLowerCase();
  if (d === "strength") return "strength";
  if (d === "yoga" || d === "stretching") return "yoga";
  if (["cycling", "cardio", "running", "bike_bootcamp", "tread_bootcamp", "rowing", "caesar", "caesar_bootcamp"].includes(d)) return "cardio";
  return null; // walking and meditation: walks are the game's own (steps), meditation isn't a workout
}

const minutesBetween = (a, b) => Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000));
const moveNames = (moves) => {
  const seen = [];
  for (const m of Array.isArray(moves) ? moves : []) {
    const n = String(m?.name || "").trim();
    if (n && !seen.includes(n)) seen.push(n);
  }
  return seen;
};

/**
 * Every session that happened, by New York date: [{ id, kind, start, minutes, classMinutes?, moves, source }].
 * A watch session the Peloton class also recorded (`peloton` set) is the same session: counted once, as the class.
 */
export function recordsByDay({ workouts = [], body = {} }) {
  const out = {};
  const add = (date, r) => { (out[date] ||= []).push(r); };
  for (const w of workouts) {
    const kind = kindOf(w?.discipline);
    const at = w?.start && nyParts(w.start);
    if (!kind || !at) continue;
    add(at.date, {
      id: String(w.id), kind, start: w.start, time: at.time, minutes: Number(w.minutes) || 0,
      classMinutes: Number(w.class_minutes) || null, moves: kind === "strength" ? moveNames(w.moves) : [], source: "peloton",
    });
  }
  for (const [date, day] of Object.entries(body)) {
    for (const s of day?.workouts || []) {
      if (s?.peloton) continue;
      const kind = kindOf(s?.kind);
      const at = s?.start && nyParts(s.start);
      if (!kind || !at) continue;
      add(at.date || date, { id: String(s.id), kind, start: s.start, time: at.time, minutes: Number(s.minutes) || 0, moves: [], source: "watch" });
    }
  }
  for (const list of Object.values(out)) list.sort((a, b) => String(a.start).localeCompare(String(b.start)));
  return out;
}

/** Short add-ons fold into the main session of the same kind that day; a lone short one stays as it is. */
function foldShort(records) {
  const main = records.filter((r) => r.minutes >= SHORT);
  const out = main.map((r) => ({ ...r, moves: [...r.moves] }));
  for (const r of records) {
    if (r.minutes >= SHORT) continue;
    const host = out.find((m) => m.kind === r.kind);
    if (host) {
      host.minutes += r.minutes;
      for (const n of r.moves) if (!host.moves.includes(n)) host.moves.push(n);
    } else out.push({ ...r, moves: [...r.moves] });
  }
  return out;
}

const didOf = (r) => {
  const did = { kind: r.kind, minutes: r.minutes, source: r.source };
  if (r.classMinutes) did.classMinutes = r.classMinutes;
  if (r.moves.length) did.exercises = r.moves;
  return did;
};
// Partly: a class stopped well short (under 80% of its length). A watch session has no plan to fall short of.
const statusOf = (r) => (r.classMinutes && r.minutes < r.classMinutes * 0.8 ? "partly" : "done");

/**
 * The roster for one week.
 *   today: "YYYY-MM-DD" (New York); monday: the week's Monday
 *   calendar: { <date>: events[] } from alfred calendar/<date>
 *   workouts: training workouts/* values; body: { <date>: training body/<date> value }
 *   ledger: { <date>: ledger days/<date> value }
 */
export function buildRoster({ today, monday, now, calendar = {}, workouts = [], body = {}, ledger = {} }) {
  const records = recordsByDay({ workouts, body });
  const days = [];
  let anyPlanned = false;
  for (const date of weekDates(monday)) {
    const events = (calendar[date] || []).filter((e) => e && !e.allDay && e.start);
    const planned = [];
    const walks = [];
    for (const e of events) {
      const at = nyParts(e.start);
      if (!at || at.date !== date) continue;
      if (isMaraWalk(e.title)) { walks.push({ time: at.time, minutes: minutesBetween(e.start, e.end) }); continue; }
      const w = readWorkoutTitle(e.title);
      if (!w) continue;
      const s = { id: String(e.id), type: w.types.length === 1 ? w.types[0] : "either", time: at.time, part: partOfDay(at.time), minutes: minutesBetween(e.start, e.end) };
      if (w.types.length > 1) s.either = w.types;
      if (w.area) s.area = w.area;
      if (w.easy) s.easy = true;
      planned.push(s);
    }
    planned.sort((a, b) => a.time.localeCompare(b.time));
    if (planned.length) anyPlanned = true;

    const led = ledger[date] || {};
    const rest = !!led.rest;
    const left = foldShort(records[date] || []);
    const fits = (s, r) => (s.either || [s.type]).includes(r.kind);
    // Same kind first, in time order; then a different kind done instead (a swap, not a miss).
    for (const s of planned) {
      const i = left.findIndex((r) => fits(s, r));
      if (i >= 0) { const [r] = left.splice(i, 1); s.status = statusOf(r); s.did = didOf(r); }
    }
    for (const s of planned) {
      if (s.status || !left.length) continue;
      const r = left.shift();
      s.status = statusOf(r); s.did = didOf(r); s.swapped = true;
    }
    // The Ledger's Workout tick with no record behind it (forgot the watch, a class elsewhere).
    const ticked = led.done?.workout;
    if (ticked && !planned.some((s) => s.status) && !(records[date] || []).length) {
      const s = planned.find((x) => typeof ticked !== "string" || (x.either || [x.type]).includes(ticked)) || planned[0];
      if (s) { s.status = "done"; s.did = { kind: typeof ticked === "string" ? ticked : s.type, source: "ledger" }; }
      else left.push({ kind: typeof ticked === "string" ? ticked : null, minutes: 0, moves: [], source: "ledger", ledger: true });
    }
    for (const s of planned) {
      if (s.status) continue;
      s.status = rest ? "rest" : date < today ? "unknown" : "planned";
    }
    const extra = left.map((r) => (r.ledger ? { status: "done", did: { kind: r.kind, source: "ledger" } } : { status: statusOf(r), did: didOf(r) }));
    days.push({ date, rest, sessions: planned, extra, walks });
  }
  return {
    week: monday,
    asOf: now,
    subjectToChange: true,
    planned: anyPlanned, // false: the Sunday plan hasn't booked this week yet ("not planned yet", never "rest")
    days,
  };
}
