// The watch's days for the Training Room: nights, averages and the week side by side. Pure, so node --test can
// check it (tests/watch.test.js). Rows are training `body/<date>` (written by the google-health function).

/** 437 -> "7h 17m". */
export const hm = (min) => {
  if (min == null || isNaN(min)) return "";
  const m = Math.round(min);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}m` : ""}`;
};

/** The last `n` mornings up to `today`, oldest first: { date, night | null }. A missing night is unknown, not short. */
export function nights(get, today, n, addDays) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    out.push({ date, night: get(`body/${date}`)?.sleep || null });
  }
  return out;
}

/** Average of the nights that exist: { asleepMin, nights, stages } or null when none. */
export function average(list) {
  const ns = list.map((x) => x.night).filter((x) => x && x.asleepMin > 0);
  if (!ns.length) return null;
  const mean = (f) => ns.reduce((a, x) => a + (f(x) || 0), 0) / ns.length;
  const staged = ns.filter((x) => x.stages);
  const st = staged.length ? Object.fromEntries(["deep", "rem", "light", "awake"].map((k) =>
    [k, Math.round(staged.reduce((a, x) => a + (x.stages[k] || 0), 0) / staged.length)])) : null;
  return { asleepMin: Math.round(mean((x) => x.asleepMin)), nights: ns.length, ...(st ? { stages: st } : {}) };
}

/** Seven days side by side: food in, calories out, sleep, workouts. Unknowns stay null. */
export function weekRows({ get, today, addDays, foodKcal, workoutsOn }) {
  const rows = [];
  for (let i = 6; i >= 0; i--) {
    const date = addDays(today, -i);
    const b = get(`body/${date}`) || {};
    const watch = (b.workouts || []).filter((w) => !w.peloton);
    rows.push({ date, kcalIn: foodKcal(date), kcalOut: b.kcalOut ?? null, asleepMin: b.sleep?.asleepMin ?? null,
      workouts: (workoutsOn ? workoutsOn(date).length : 0) + watch.length });
  }
  return rows;
}

/** Watch workouts that aren't a Peloton class the watch also caught, newest first: for the Log tab. */
export function watchOnly(list) {
  return list.flatMap((r) => (r.value?.workouts || []).filter((w) => !w.peloton).map((w) => ({ ...w, date: r.key.slice(5) })))
    .sort((a, b) => String(b.start).localeCompare(String(a.start)));
}
