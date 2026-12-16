// Repeating errands: the next copy of a task once it's ticked off. Pure functions, no imports, so the same file
// serves the Errand Book and the rest of the rooms (through js/rooms.js) and the Google Tasks sync (index.ts),
// which ticks errands from the watch. Tests: tests/rooms.test.js.
// Dates are "YYYY-MM-DD" strings, counted the way js/dates.js counts them.

const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const mondayOf = (s) => { const d = parse(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); };

/** The Monday a task is planned for, or null when it's planned only to a month (or not at all). */
export const planWeek = (p) => (typeof p === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p) ? mondayOf(p) : null);
const REPEAT_UNITS = { week: 0, month: 1, year: 12 }; // months per unit (weeks are counted in days instead)
/** Whether a month (1–12) falls in a season { from, to } (which may wrap the new year, e.g. Nov–Mar). No season = always. */
export const inSeason = (m, s) => !s?.from || !s?.to || (s.from <= s.to ? m >= s.from && m <= s.to : m >= s.from || m <= s.to);
const plusMonths = (s, m) => { const [y, mo, d] = s.split("-").map(Number); const total = y * 12 + mo - 1 + m;
  const ny = Math.floor(total / 12), nm = total % 12 + 1; const last = new Date(ny, nm, 0).getDate();
  return `${ny}-${pad(nm)}` + (d ? "-" + pad(Math.min(d, last)) : ""); };
/** The first month on or after "YYYY-MM" that is in season. */
const nextInSeason = (ym, s) => { let m = ym; for (let i = 0; i < 12 && !inSeason(Number(m.slice(5, 7)), s); i++) m = plusMonths(m, 1); return m; };
/** The first Monday whose week starts in that month (the "Which week" list starts there too). */
const firstMondayIn = (ym) => { let w = mondayOf(ym + "-01"); return w < ym + "-01" ? addDays(w, 7) : w; };
/** The next copy of a repeating task, ticked off on `doneDay`: the due date and plan move on by the interval (from
 *  the old due date or planned week when there was one, so a late tick doesn't drift the schedule). Weekly repeats
 *  plan the next copy for a week (its Monday); monthly and yearly ones for a month. Out of season, the copy skips
 *  ahead to the first in-season week or month. */
export function nextRepeat(x, doneDay = ymd(new Date())) {
  const r = x.repeats; if (!r?.unit || !(r.unit in REPEAT_UNITS)) return null;
  const n = Math.max(1, r.n || 1), s = x.season;
  let due = null, planFor;
  if (r.unit === "week") {
    const base = planWeek(x.planFor) || mondayOf(x.due || doneDay);
    planFor = addDays(base, 7 * n);
    if (x.due) due = addDays(x.due, 7 * n);
    if (!inSeason(Number(planFor.slice(5, 7)), s)) {
      planFor = firstMondayIn(nextInSeason(planFor.slice(0, 7), s));
      if (due) due = null;
    }
  } else {
    const months = REPEAT_UNITS[r.unit] * n;
    due = x.due ? plusMonths(x.due, months) : null;
    const base = x.planFor ? x.planFor.slice(0, 7) : (x.due || doneDay).slice(0, 7);
    planFor = due ? due.slice(0, 7) : plusMonths(base, months);
    const ok = nextInSeason(planFor, s);
    if (ok !== planFor) {
      const gap = (+ok.slice(0, 4) - +planFor.slice(0, 4)) * 12 + (+ok.slice(5, 7) - +planFor.slice(5, 7));
      planFor = ok; if (due) due = plusMonths(due, gap);
    }
  }
  // The chore board's fields belong to this copy only: the next copy starts unassigned (see DATA.md).
  const { id, doneAt, booked, snoozeUntil, snoozes, assignee, assignedFor, assignedBy, assignedAt, doneBy, nextKey, ...keep } = x;
  return { ...keep, status: "todo", due, planFor, booked: null, wantsSlot: false, triage: false,
    repeatOf: x.repeatOf || id, created: new Date().toISOString() };
}
