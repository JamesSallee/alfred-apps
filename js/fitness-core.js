// Freshness and effort for the Training Room: pure maths, no DOM, so `node --test` can check it (tests/fitness.test.js).
//
// Load: an Edwards-style TRIMP. Minutes in five heart-rate zones (50–60, 60–70, 70–80, 80–90 and 90%+ of maximum
// heart rate) weighted 1 to 5. Peloton's own five zones are used as they come. A session with no heart rate gets an
// estimate from minutes and kind, marked soft ("≈").
// Fitness is the ~6-week rolling average of daily load, fatigue the ~1-week one; form = fitness − fatigue.

export const FIT_DAYS = 42;
export const FATIGUE_DAYS = 7;
export const LEARN_DAYS = 28; // under four weeks of history the words carry "still learning your usual"
export const EASING_GAP = 10; // days with nothing before "Easing back"
const EDGES = [0.5, 0.6, 0.7, 0.8, 0.9];
/** Load per minute when there's no heart rate: roughly zone 1 for walks and yoga, zone 2 to 3 for the rest. */
export const PER_MIN = { walk: 1, yoga: 1.2, strength: 2, cardio: 2.5, other: 1.8 };

/** Seconds per 5-bpm band -> minutes in each of the five zones (time under 50% of maximum doesn't count). */
export function zonesFromHist(hist, maxHr) {
  const z = [0, 0, 0, 0, 0];
  if (!hist || !maxHr) return z;
  for (const [b, secs] of Object.entries(hist)) {
    const pct = (Number(b) + 2.5) / maxHr; // the middle of the band
    let i = -1;
    EDGES.forEach((e, k) => { if (pct >= e) i = k; });
    if (i >= 0) z[i] += secs / 60;
  }
  return z;
}

/** Minutes in zones 1..5 -> a load figure. */
export const edwards = (z) => Math.round((z || []).slice(0, 5).reduce((a, m, i) => a + (Number(m) || 0) * (i + 1), 0));

const DUP_MS = 15 * 60 * 1000;

/** Activities from the imported Strava archive (training strava/<year>), from `fromYear` on. */
export const stravaActivities = (store, fromYear = "0000") =>
  store.list("strava/").filter((r) => r.key.slice(7) >= fromYear).flatMap((r) => r.value?.activities || []);

/** Only an average heart rate (the Strava archive): every minute counted in that average's zone. Null below zone 1. */
export function avgLoad(hrAvg, minutes, maxHr) {
  if (!hrAvg || !maxHr || !minutes) return null;
  const pct = hrAvg / maxHr;
  let i = -1;
  EDGES.forEach((e, k) => { if (pct >= e) i = k; });
  return i < 0 ? null : Math.round(minutes * (i + 1));
}

export const estimate = (minutes, kind) => Math.round((Number(minutes) || 0) * (PER_MIN[kind] ?? PER_MIN.other));

/** The maximum heart rate to use: James's own, else the highest seen in the last 180 days (or null). */
export function maxHrOf({ settings, seen }) {
  if (settings?.maxHr) return Number(settings.maxHr);
  const vals = (seen || []).filter((v) => v > 120 && v < 230);
  return vals.length ? Math.max(...vals) : null;
}

/** Every session on every day, each counted once, with its load.
 *  peloton: [{ id, start, kind, minutes, title, hr: { zones? } }], watch: [{ day, workouts }] (body rows),
 *  strava: [{ id, start, kind, minutes, name, hrHist?, hrAvg?, distanceM? }] (from `strava/<year>`, the old archive): one is
 *  dropped when a Peloton or watch session started within 15 minutes of it (Peloton posts its rides to Strava).
 *  dayOf: iso -> "YYYY-MM-DD". Returns { "<day>": [{ id, name, kind, minutes, load, soft, src }] }. */
export function sessionsByDay({ peloton, watch, strava, maxHr, dayOf }) {
  const out = {};
  const add = (d, s) => (out[d] ||= []).push(s);
  const pel = new Map((peloton || []).filter((p) => p?.start).map((p) => [p.id, p]));
  const usedPel = new Set();
  for (const { workouts } of watch || []) {
    for (const w of workouts || []) {
      if (!w?.start) continue;
      const p = w.peloton ? pel.get(w.peloton) : null;
      if (p) usedPel.add(p.id);
      const kind = p?.kind || w.kind || "other";
      const minutes = p?.minutes ?? w.minutes;
      const classMinutes = p?.classMinutes;
      let load = null, src = "";
      if (w.hrHist && maxHr) { load = edwards(zonesFromHist(w.hrHist, maxHr)); src = "watch"; }
      else if (p?.hr?.zones?.some((m) => m > 0)) { load = edwards(p.hr.zones); src = "peloton"; }
      add(dayOf(p?.start || w.start), {
        id: p ? p.id : w.id, name: p?.title || w.name, kind, minutes, start: p?.start || w.start,
        load: load ?? estimate(minutes, kind), soft: load == null, src: src || "estimate",
        ...(classMinutes ? { classMinutes } : {}),
        ...(w.distanceM ? { distanceM: w.distanceM } : {}),
      });
    }
  }
  for (const p of pel.values()) {
    if (usedPel.has(p.id)) continue;
    const z = p.hr?.zones;
    const has = Array.isArray(z) && z.some((m) => m > 0);
    add(dayOf(p.start), { id: p.id, name: p.title, kind: p.kind || "other", minutes: p.minutes, start: p.start,
      load: has ? edwards(z) : estimate(p.minutes, p.kind), soft: !has, src: has ? "peloton" : "estimate",
      ...(p.classMinutes ? { classMinutes: p.classMinutes } : {}) });
  }
  const near = (iso) => {
    const t = Date.parse(iso);
    return (out[dayOf(iso)] || []).some((x) => Math.abs(Date.parse(x.start) - t) <= DUP_MS);
  };
  for (const a of strava || []) {
    if (!a?.start || near(a.start)) continue;
    const kind = a.kind || "other";
    const load = a.hrHist && maxHr ? edwards(zonesFromHist(a.hrHist, maxHr)) : avgLoad(a.hrAvg, a.minutes, maxHr);
    add(dayOf(a.start), { id: `strava-${a.id}`, name: a.name, kind, minutes: a.minutes, start: a.start,
      load: load ?? estimate(a.minutes, kind), soft: load == null, src: load == null ? "estimate" : "strava",
      ...(a.distanceM ? { distanceM: a.distanceM } : {}) });
  }
  for (const list of Object.values(out)) list.sort((a, b) => String(a.start).localeCompare(String(b.start)));
  return out;
}

/** Daily rows from `first` to `last` (inclusive): { date, load, fitness, fatigue, form, state, learning, gap }. */
export function series({ loads, first, last, addDays }) {
  const rows = [];
  if (!first || first > last) return rows;
  // Start both averages at the first fortnight's daily mean, so steady training doesn't read as a climb from zero.
  let seed = 0;
  for (let i = 0, d = first; i < 14 && d <= last; i++, d = addDays(d, 1)) seed += (loads[d] || 0) / 14;
  let fit = seed, fat = seed, gap = 0, day = 0;
  for (let d = first; d <= last; d = addDays(d, 1), day++) {
    const load = loads[d] || 0;
    fit += (load - fit) / FIT_DAYS;
    fat += (load - fat) / FATIGUE_DAYS;
    gap = load > 0 ? 0 : gap + 1;
    const r = { date: d, load, fitness: round1(fit), fatigue: round1(fat), form: round1(fit - fat), gap, learning: day + 1 < LEARN_DAYS };
    r.state = stateOf(r);
    rows.push(r);
  }
  return rows;
}
const round1 = (x) => Math.round(x * 10) / 10;

/** fresh | building | rest | easing. Plain thresholds on form as a share of fitness. */
export function stateOf({ fitness, fatigue, gap }) {
  if (gap >= EASING_GAP) return "easing";
  if (!fitness || fitness < 1) return fatigue > 0 ? "building" : "easing";
  const r = (fitness - fatigue) / fitness;
  if (r < -0.25) return "rest";
  if (r > 0.08) return "fresh";
  return "building";
}

export const WORDS = {
  fresh: { word: "Fresh", line: "A good day for the hard class." },
  building: { word: "Building", line: "Steady training. Carry on as planned." },
  rest: { word: "Rest earned", line: "A run of hard days. An easy day or a walk will do more good than another hard class." },
  easing: { word: "Easing back", line: "It's been a little while. Shorter sessions to start." },
};

const quantile = (sorted, q) => {
  const i = (sorted.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
};

/** This week's load against the middle half of the last 12 weeks (light weeks and weeks before any data left out).
 *  weeks: [{ monday, load, light }] oldest first, the current week last. today: "YYYY-MM-DD".
 *  -> { load, low, high, place: below | within | above | sofar | light | learning, inProgress, light } */
export function weekEffort({ weeks, today, addDays }) {
  const cur = weeks.at(-1);
  if (!cur) return null;
  const inProgress = today < addDays(cur.monday, 6);
  const past = weeks.slice(0, -1).slice(-12).filter((w) => !w.light && w.started);
  const base = { load: Math.round(cur.load), inProgress, light: !!cur.light };
  if (past.length < 4) return { ...base, low: null, high: null, place: "learning" };
  const s = past.map((w) => w.load).sort((a, b) => a - b);
  const low = Math.round(quantile(s, 0.25)), high = Math.round(quantile(s, 0.75));
  let place = cur.load > high ? "above" : cur.load >= low ? "within" : "below";
  if (place === "below" && cur.light) place = "light"; // a light week is never read as a dip
  if (place === "below" && inProgress) place = "sofar"; // nor is a week that isn't over
  return { ...base, low, high, place };
}

export const EFFORT_WORDS = {
  below: "a quieter week than usual",
  within: "about usual",
  above: "a big week",
  sofar: "so far",
  light: "a light week",
  learning: "still learning your usual",
};
