// Weight and the "real burn", without the page. Pure functions over training `weight/<date>` and `food/<date>` rows,
// so they can be tested. Weights are stored in kg (as Withings sends them) and shown in lb.
//
// The trend is an exponentially smoothed average of the weigh-ins (each day's first): one morning's water or salt
// moves it a little, a real change moves it steadily. Gaps between weigh-ins count as that many days of smoothing.
// The real burn is what the trend says he actually burns: average calories eaten on logged days, less the energy
// the trend's change stands for (about 7,700 kcal per kg). Display only: targets never change because of it.

export const LB = 2.20462;
export const KCAL_PER_KG = 7700;
const ALPHA = 0.1; // per day: about a two-week memory

const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
const gapDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const toLb = (kg) => (kg == null ? null : Math.round(kg * LB * 10) / 10);

/** Weigh-ins [{ date, kg, muscleKg? }] (any order) -> the same, oldest first, each with its `trend` in kg. */
export function trendSeries(rows) {
  const out = [];
  let prev = null;
  for (const r of rows.filter((r) => r?.date && r.kg > 0).slice().sort((a, b) => a.date.localeCompare(b.date))) {
    const trend = prev ? prev.trend + (1 - (1 - ALPHA) ** Math.max(1, gapDays(prev.date, r.date))) * (r.kg - prev.trend) : r.kg;
    prev = { ...r, trend: Math.round(trend * 1000) / 1000 };
    out.push(prev);
  }
  return out;
}

/** The trend on a day: from the latest weigh-in on or before it. Null before the first weigh-in. */
export function trendOn(series, date) {
  let hit = null;
  for (const r of series) { if (r.date <= date) hit = r; else break; }
  return hit ? hit.trend : null;
}

/** "down 1.2 lb in 14 days" / "level over 14 days": neutral words for the trend's change. */
export function changeWords(series, today, days, addDays) {
  const now = trendOn(series, today), then = trendOn(series, addDays(today, -days));
  if (now == null || then == null) return "";
  const d = toLb(now) - toLb(then);
  const r = Math.round(Math.abs(d) * 10) / 10;
  return r < 0.3 ? `level over ${days} days` : `${d < 0 ? "down" : "up"} ${r} lb in ${days} days`;
}

/**
 * The real burn over the `days` before today (today is still being eaten). Needs at least `minLogged` days with
 * food logged and a trend at both ends; null otherwise. Unlogged days are left out of the average, not counted as zero.
 */
export function realBurn({ series, kcalOn, today, addDays, days = 21, minLogged = 10 }) {
  const end = addDays(today, -1), start = addDays(today, -days);
  const t0 = trendOn(series, start), t1 = trendOn(series, end);
  if (t0 == null || t1 == null) return null;
  const eaten = [];
  for (let i = days; i >= 1; i--) { const k = kcalOn(addDays(today, -i)); if (k != null) eaten.push(k); }
  if (eaten.length < minLogged) return { burn: null, logged: eaten.length, days };
  const avg = eaten.reduce((a, b) => a + b, 0) / eaten.length;
  const burn = avg - ((t1 - t0) * KCAL_PER_KG) / days;
  return { burn: Math.round(burn / 10) * 10, logged: eaten.length, days, avg: Math.round(avg) };
}

/** The watch's own figure for the same window as the real burn: average calories out over full days it reported.
 *  { avg, days } or null when it reported fewer than `minDays` of the last `days`. Today (half a day) is left out. */
export function watchBurn({ kcalOutOn, today, addDays, days = 21, minDays = 10 }) {
  const out = [];
  for (let i = days; i >= 1; i--) { const k = kcalOutOn(addDays(today, -i)); if (k > 0) out.push(k); }
  if (out.length < minDays) return null;
  return { avg: Math.round(out.reduce((a, b) => a + b, 0) / out.length / 10) * 10, days: out.length };
}

/** The Wardrobe's "worth a fresh measure?": how far the trend has moved (lb, signed) since the last tape-measure
 *  day, or null when it's under `thresholdLb` (default 4) or there's no trend on either day. */
export function remeasureNudge({ series, lastMeasured, today, thresholdLb = 4 }) {
  if (!lastMeasured) return null;
  const then = trendOn(series, lastMeasured), now = trendOn(series, today);
  if (then == null || now == null) return null;
  const d = Math.round((toLb(now) - toLb(then)) * 10) / 10;
  return Math.abs(d) >= thresholdLb ? d : null;
}

/** The scale's trend in lb on a day (for the Wardrobe's fit checks), or null before the first weigh-in. */
export const trendLbOn = (series, date) => toLb(trendOn(series, date));

/** Where the trend is heading, for a goal James set: the trend's pace over the last `days` (default 28) and the day
 *  it would reach `goalKg` at that pace. { status, date?, lbPerWeek }: status "reached" | "on-pace" (date set) |
 *  "far" (more than a year away) | "not-toward" (level or heading the other way) | null without enough weigh-ins. */
export function goalPace({ series, goalKg, today, addDays, days = 28 }) {
  if (!(goalKg > 0)) return null;
  const now = trendOn(series, today), then = trendOn(series, addDays(today, -days));
  if (now == null || then == null || series.length < 7) return null;
  const perDay = (now - then) / days;
  const lbPerWeek = Math.round(perDay * 7 * LB * 10) / 10;
  const gap = goalKg - now;
  if (Math.abs(gap) * LB < 0.5) return { status: "reached", lbPerWeek };
  if (Math.abs(lbPerWeek) < 0.1 || Math.sign(perDay) !== Math.sign(gap)) return { status: "not-toward", lbPerWeek };
  const daysLeft = Math.ceil(gap / perDay);
  if (daysLeft > 365) return { status: "far", lbPerWeek };
  return { status: "on-pace", date: addDays(today, daysLeft), lbPerWeek };
}
