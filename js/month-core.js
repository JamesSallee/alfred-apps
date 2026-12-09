// The Training Room's month in figures, for James to look back on and for Alfred's longer plans. Pure, over the
// room's own rows (training food/*, body/*, weight/*, workouts/*, settings.food), so node --test can check it.
// A day with nothing logged is unknown, never a zero: every average is over the days that have the figure.
import { dayTotals, targetsOn } from "./food-core.js";
import { trendSeries, trendOn } from "./body-core.js";

const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
const pad = (n) => String(n).padStart(2, "0");
/** Every "YYYY-MM-DD" of a "YYYY-MM". */
export function daysOf(month) {
  const [y, m] = month.split("-").map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${month}-${pad(i + 1)}`);
}
/** The month before "YYYY-MM". */
export const prevMonth = (month) => { const [y, m] = month.split("-").map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`; };

/**
 * One month's summary, or null when the month has nothing at all.
 * get(key) reads a training row; workouts: [{ start, kind }] with kind strength | cardio | yoga | walk | other
 * (Peloton classes and watch sessions that weren't Peloton, already de-duplicated by the caller).
 */
export function monthSummary({ month, get, weights, workouts = [] }) {
  const days = daysOf(month);
  const food = [], protein = [], out = [], steps = [], rhr = [], sleep = [];
  let near = 0, withTarget = 0;
  for (const d of days) {
    const es = get(`food/${d}`)?.entries || [];
    if (es.length) {
      const t = dayTotals(es);
      food.push(t.kcal); protein.push(t.protein);
      const target = targetsOn(get("settings")?.food, d)?.kcal;
      if (target) { withTarget++; if (Math.abs(t.kcal - target) <= target * 0.1) near++; }
    }
    const b = get(`body/${d}`) || {};
    if (b.kcalOut > 0) out.push(b.kcalOut);
    if (b.steps > 0) steps.push(b.steps);
    if (b.restingHr > 0) rhr.push(b.restingHr);
    if (b.sleep?.asleepMin > 0) sleep.push(b.sleep.asleepMin);
  }
  const series = trendSeries(weights || []);
  const first = days[0], last = days.at(-1);
  const inMonth = series.filter((r) => r.date >= first && r.date <= last);
  const startKg = trendOn(series, first) ?? inMonth[0]?.trend ?? null, endKg = trendOn(series, last);
  const musc = inMonth.filter((r) => r.muscleKg > 0);
  const count = { strength: 0, cardio: 0, yoga: 0, walk: 0, other: 0 };
  for (const w of workouts) if (w?.start && w.start.slice(0, 7) === month) count[w.kind in count ? w.kind : "other"]++;
  const anyWorkout = Object.values(count).some(Boolean);
  if (!food.length && !out.length && !sleep.length && !inMonth.length && !anyWorkout) return null;
  const r1 = (x) => (x == null ? null : Math.round(x * 100) / 100);
  return {
    month,
    food: food.length ? { days: food.length, kcal: avg(food), protein: avg(protein), nearTarget: withTarget ? { near, of: withTarget } : null } : null,
    sleep: sleep.length ? { nights: sleep.length, asleepMin: avg(sleep) } : null,
    out: out.length ? { days: out.length, kcal: avg(out), steps: avg(steps), restingHr: avg(rhr) } : null,
    weight: inMonth.length ? { weighIns: inMonth.length, startKg: r1(startKg), endKg: r1(endKg),
      muscleChangeKg: musc.length >= 2 ? r1(musc.at(-1).muscleKg - musc[0].muscleKg) : null } : null,
    workouts: count,
  };
}
