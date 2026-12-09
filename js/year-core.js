// "Your year in training": a once-a-year look back for the Training Room, from the sessions the freshness card
// already counts (each once). Pure functions (tests/year.test.js). Nothing is ranked or scored, and nothing is stored.

const KINDS = ["strength", "cardio", "yoga", "walk", "other"];

/** Which year to look back on, if any: December shows this year; the first half of January still shows last year. */
export function yearToShow(today) {
  const [y, m, d] = today.split("-").map(Number);
  if (m === 12) return y;
  if (m === 1 && d <= 15) return y - 1;
  return null;
}

/**
 * byDay: { "YYYY-MM-DD": [{ kind, minutes, distanceM? }] }; classes: Peloton workouts [{ class_id, start }];
 * goals: training goals [{ name, reached?: { day } }].
 * -> { year, sessions, days, minutes, kinds: {strength,…}, walkM, distanceM, months: [12 × minutes], repeats, goals: [names] }
 */
export function yearSummary({ year, byDay, classes = [], goals = [] }) {
  const y = String(year);
  const kinds = Object.fromEntries(KINDS.map((k) => [k, 0]));
  const months = Array(12).fill(0);
  let sessions = 0, minutes = 0, walkM = 0, distanceM = 0, days = 0;
  for (const [d, list] of Object.entries(byDay)) {
    if (!d.startsWith(y) || !list?.length) continue;
    days++;
    for (const s of list) {
      sessions++;
      const m = Number(s.minutes) || 0;
      minutes += m;
      months[Number(d.slice(5, 7)) - 1] += m;
      kinds[KINDS.includes(s.kind) ? s.kind : "other"]++;
      distanceM += Number(s.distanceM) || 0;
      if (s.kind === "walk") walkM += Number(s.distanceM) || 0;
    }
  }
  const seen = new Map();
  for (const c of classes) if (c?.class_id && String(c.start).startsWith(y)) seen.set(c.class_id, (seen.get(c.class_id) || 0) + 1);
  const repeats = [...seen.values()].filter((n) => n >= 2).length;
  const reached = goals.filter((g) => g?.reached?.day?.startsWith(y)).map((g) => g.name);
  return { year, sessions, days, minutes: Math.round(minutes), kinds, walkM: Math.round(walkM), distanceM: Math.round(distanceM), months: months.map(Math.round), repeats, goals: reached };
}
