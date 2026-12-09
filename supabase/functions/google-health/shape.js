// Pure helpers for the google-health function: Google Health API data points -> the Training Room's `body/<date>`
// rows. Plain JS so `node --test` can check them (tests/watch.test.js).

/** "YYYY-MM-DD" plus n days. */
export function addDay(d, n) {
  const t = new Date(`${d}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

/** The New York (or given zone) date of an instant. */
export function dayOf(iso, tz = "America/New_York") {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(iso));
}

const num = (x) => (x == null || x === "" ? null : Number(x));

/** One night per morning: the main sleep that ended on each day (the longest when none is marked main).
 *  Naps are left out. Minutes come from the watch's own summary. */
export function mainSleeps(points, tz = "America/New_York") {
  const best = {};
  for (const p of points) {
    const s = p.sleep;
    const end = s?.interval?.endTime, start = s?.interval?.startTime;
    if (!end || !start || s.metadata?.mainSleep === false) continue; // naps aren't the night
    const sum = s.summary || {};
    const asleep = num(sum.minutesAsleep);
    if (asleep == null) continue;
    const d = dayOf(end, tz);
    const main = s.metadata?.mainSleep === true;
    const cur = best[d];
    if (cur && (cur.main && !main || (cur.main === main && cur.night.asleepMin >= asleep))) continue;
    const stages = {};
    for (const st of sum.stagesSummary || []) {
      const k = String(st.type || "").toLowerCase();
      if (["awake", "light", "deep", "rem"].includes(k)) stages[k] = num(st.minutes) ?? 0;
    }
    best[d] = { main, night: {
      start, end,
      asleepMin: asleep,
      awakeMin: num(sum.minutesAwake) ?? 0,
      inBedMin: num(sum.minutesInSleepPeriod) ?? Math.round((Date.parse(end) - Date.parse(start)) / 60000),
      ...(Object.keys(stages).length ? { stages } : {}),
    } };
  }
  return Object.fromEntries(Object.entries(best).map(([d, v]) => [d, v.night]));
}

/** The first number found anywhere inside an object (rollup values are named like `kcalSum`, `countSum`). */
export function numberIn(o, skip = []) {
  if (o == null) return null;
  if (typeof o === "number") return o;
  if (typeof o === "string") return /^-?\d+(\.\d+)?$/.test(o) ? Number(o) : null;
  if (typeof o !== "object") return null;
  for (const [k, v] of Object.entries(o)) {
    if (skip.includes(k)) continue;
    const n = numberIn(v, skip);
    if (n != null) return n;
  }
  return null;
}

const KIND = [
  [/YOGA|PILATES|STRETCH|TAI_CHI|BARRE|MEDITATE/, "yoga"],
  [/STRENGTH|WEIGHT|LIFT|FREE_WEIGHTS|BODY_WEIGHT|CALISTHENICS|CORE|RESISTANCE|TRX|CROSSFIT|CIRCUIT/, "strength"],
  [/WALK|HIK|RUCK|STROLLER/, "walk"],
];
/** "STATIONARY_BIKE" -> "Stationary bike". */
const words = (t) => { const s = String(t || "").toLowerCase().replace(/_/g, " "); return s.charAt(0).toUpperCase() + s.slice(1); };

/** A watch exercise session -> { id, kind, name, start, minutes, kcal? }. kind: strength | yoga | walk | cardio. */
export function toWorkout(p) {
  const e = p.exercise;
  const start = e?.interval?.startTime, end = e?.interval?.endTime;
  if (!start) return null;
  const type = String(e.exerciseType || "OTHER");
  const kind = (KIND.find(([re]) => re.test(type)) || [null, "cardio"])[1];
  const active = typeof e.activeDuration === "string" ? parseFloat(e.activeDuration) : null; // "1800s"
  const minutes = Math.round(active != null && !isNaN(active) ? active / 60 : end ? (Date.parse(end) - Date.parse(start)) / 60000 : 0);
  const ms = e.metricsSummary || {};
  const kcalKey = Object.keys(ms).find((k) => /calor|kcal|energy/i.test(k));
  const kcal = kcalKey ? numberIn(ms[kcalKey]) : null;
  const id = String(p.name || p.dataPointName || `${type}-${start}`).split("/").pop();
  return { id, kind, name: e.displayName || words(type), start, minutes, ...(kcal != null ? { kcal: Math.round(kcal) } : {}) };
}

/** The Peloton workout the watch also recorded: start within 15 minutes. Returns its id or null. */
export function matchPeloton(w, peloton, windowMin = 15) {
  const t = Date.parse(w.start);
  let best = null, gap = windowMin * 60000 + 1;
  for (const p of peloton) {
    const g = Math.abs(Date.parse(p.start) - t);
    if (g < gap) { gap = g; best = p.id; }
  }
  return best;
}

/** Field names only (no values), so a status line can show what Google actually sent. */
export function shapeOf(o, depth = 0) {
  if (Array.isArray(o)) return o.length ? [shapeOf(o[0], depth + 1)] : [];
  if (o && typeof o === "object") {
    if (depth > 4) return "{…}";
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shapeOf(v, depth + 1)]));
  }
  return typeof o;
}
