// Repeats: the same effort compared over time. Pure functions (tests/repeats.test.js).
// A Peloton class taken again lines up by `class_id`. A walk, run or ride outdoors becomes a repeat when its route
// fingerprint (`fp` on a watch session: a hashed start cell, twelve compass headings, a loop flag) matches another's.
// Nothing here ranks anything: no best, no fastest, no medals.

export const MAX_TURNS = 3; // headings that may differ (of twelve) and still be the same route
export const DIST_TOL = 0.12; // distances within 12%

/** Headings that differ between two fingerprints. */
export function turnsApart(a, b) {
  if (!a?.dirs || !b?.dirs || a.dirs.length !== b.dirs.length) return Infinity;
  let n = 0;
  for (let i = 0; i < a.dirs.length; i++) if (a.dirs[i] !== b.dirs[i]) n++;
  return n;
}

/** Two sessions over the same route: the same start cell and loop-ness, similar headings and distance. */
export function sameRoute(a, b) {
  if (!a.fp || !b.fp || a.fp.cell !== b.fp.cell || !!a.fp.loop !== !!b.fp.loop) return false;
  const d1 = Number(a.distanceM) || 0, d2 = Number(b.distanceM) || 0;
  if (!d1 || !d2 || Math.abs(d1 - d2) / Math.max(d1, d2) > DIST_TOL) return false;
  return turnsApart(a.fp, b.fp) <= MAX_TURNS;
}

/** Group outdoor sessions into routes, oldest first. Each session joins the first route it matches (compared with
 *  the route's first session, so a route doesn't drift). Known routes (`routes/*`) keep their ids and names.
 *  sessions: [{ id, start, kind, minutes, distanceM, hrAvg?, paceSPerKm?, fp }]
 *  known: [{ id, name?, kind, distanceM, fingerprint }]
 *  -> [{ id, name?, kind, distanceM, fingerprint, firstAt, sessions: [...] }] with at least two sessions. */
export function groupRoutes(sessions, known = []) {
  const routes = known.map((r) => ({ ...r, ref: { fp: r.fingerprint, distanceM: r.distanceM }, sessions: [] }));
  const list = sessions.filter((s) => s.fp && s.distanceM).sort((a, b) => String(a.start).localeCompare(String(b.start)));
  for (const s of list) {
    let r = routes.find((x) => (!x.kind || x.kind === s.kind) && sameRoute(x.ref, s));
    if (!r) {
      r = { id: `r-${s.id}`, kind: s.kind, distanceM: s.distanceM, fingerprint: s.fp, ref: s, sessions: [] };
      routes.push(r);
    }
    r.sessions.push(s);
  }
  return routes.filter((r) => r.sessions.length >= 2).map(({ ref: _r, ...r }) => ({ ...r, firstAt: r.sessions[0].start }));
}

/** Outdoor sessions from the watch and the Strava archive together; a Strava one recorded within 15 minutes of a
 *  watch one is the same outing and is dropped (the watch copy is kept). */
export function withStrava(watch, strava) {
  const starts = watch.map((w) => Date.parse(w.start));
  const extra = (strava || []).filter((a) => a?.fp && a.distanceM && !starts.some((t) => Math.abs(t - Date.parse(a.start)) <= 15 * 60 * 1000))
    .map((a) => ({ ...a, id: `strava-${a.id}` }));
  return [...watch, ...extra];
}

/** Peloton classes taken more than once: [{ classId, title, attempts: [workout, ...] }], newest repeat first. */
export function classRepeats(workouts) {
  const by = new Map();
  for (const w of workouts) {
    if (!w?.class_id || !w.start) continue;
    if (!by.has(w.class_id)) by.set(w.class_id, []);
    by.get(w.class_id).push(w);
  }
  return [...by.entries()].filter(([, ws]) => ws.length >= 2)
    .map(([classId, ws]) => ({ classId, title: ws[0].title, attempts: ws.sort((a, b) => a.start.localeCompare(b.start)) }))
    .sort((a, b) => b.attempts.at(-1).start.localeCompare(a.attempts.at(-1).start));
}

/** "Heart rate at this pace": the newest session against the latest earlier one at about the same pace (within 5%).
 *  -> { then, now, diff } (bpm; negative = lower now) or null when no fair comparison exists. */
export function hrAtPace(sessions) {
  const ok = sessions.filter((s) => s.hrAvg && s.paceSPerKm);
  const now = ok.at(-1);
  if (!now) return null;
  const then = ok.slice(0, -1).reverse().find((s) => Math.abs(s.paceSPerKm - now.paceSPerKm) / now.paceSPerKm <= 0.05);
  return then ? { then, now, diff: now.hrAvg - then.hrAvg } : null;
}

/** "18:40 /mi" from seconds per km. */
export function paceMi(sPerKm) {
  if (!sPerKm) return "";
  const s = Math.round(sPerKm * 1.609344);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} /mi`;
}
export const miles = (m) => `${(m / 1609.344).toFixed(m >= 16093 ? 0 : 1)} mi`;
