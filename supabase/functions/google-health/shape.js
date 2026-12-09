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
  const hrAvg = num(ms.averageHeartRateBeatsPerMinute);
  const mm = num(ms.distanceMillimeters);
  const pace = num(ms.averagePaceSecondsPerMeter);
  return { id, kind, name: e.displayName || words(type), start, minutes, ...(kcal != null ? { kcal: Math.round(kcal) } : {}),
    ...(end ? { end } : {}),
    ...(hrAvg ? { hrAvg: Math.round(hrAvg) } : {}),
    ...(mm ? { distanceM: Math.round(mm / 1000) } : {}),
    ...(pace ? { paceSPerKm: Math.round(pace * 1000) } : {}) };
}

/** Heart-rate samples -> { hist: { "<5-bpm floor>": seconds }, max }. Each sample stands for the time until the
 *  next one (at most 30 s, so a gap in the strap isn't read as a long effort); the last stands for 5 s. Kept as a
 *  histogram so the room can work out zones from whichever maximum heart rate James uses. */
export function hrHistogram(points) {
  const s = points.map((p) => {
    const h = p.heartRate || p;
    const t = Date.parse(h.sampleTime?.physicalTime || h.time || "");
    return { t, bpm: num(h.beatsPerMinute) };
  }).filter((x) => !isNaN(x.t) && x.bpm > 25 && x.bpm < 250).sort((a, b) => a.t - b.t);
  if (!s.length) return null;
  const hist = {};
  let max = 0;
  s.forEach((x, i) => {
    const secs = i + 1 < s.length ? Math.min(30, (s[i + 1].t - x.t) / 1000) : 5;
    if (secs <= 0) return;
    const b = String(Math.floor(x.bpm / 5) * 5);
    hist[b] = (hist[b] || 0) + secs;
    if (x.bpm > max) max = x.bpm;
  });
  for (const k of Object.keys(hist)) hist[k] = Math.round(hist[k]);
  return { hist, max: Math.round(max) };
}

/** Trackpoints from a TCX file: [[lat, lon], ...]. Plain text matching (no XML parser in the function). */
export function tcxPoints(xml) {
  const out = [];
  const re = /<Position>\s*<LatitudeDegrees>(-?[\d.]+)<\/LatitudeDegrees>\s*<LongitudeDegrees>(-?[\d.]+)<\/LongitudeDegrees>/g;
  let m;
  while ((m = re.exec(String(xml || "")))) out.push([Number(m[1]), Number(m[2])]);
  return out;
}

const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;
function metres(a, b) {
  const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function bearing(a, b) {
  const y = Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0]));
  const x = Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
/** FNV-1a, 32 bits, as hex: a short tag for the start cell, so the row never holds a coordinate. */
export function fnv(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

const SEGS = 12;
/** A route's fingerprint, never its coordinates: { cell, dirs, loop }.
 *  cell: a hash of the start, rounded to about 2 km; dirs: the compass heading (one of 8 letters) of each twelfth
 *  of the route; loop: it ended within 250 m of the start. Enough to say "the same route again", not to draw it. */
export function routeFingerprint(points) {
  if (!points || points.length < 10) return null;
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + metres(points[i - 1], points[i]));
  const total = cum.at(-1);
  if (total < 300) return null;
  const at = (d) => { // the point `d` metres along
    let i = cum.findIndex((c) => c >= d);
    if (i <= 0) return points[Math.max(0, i)];
    const f = (d - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]);
    return [points[i - 1][0] + f * (points[i][0] - points[i - 1][0]), points[i - 1][1] + f * (points[i][1] - points[i - 1][1])];
  };
  let dirs = "";
  for (let k = 0; k < SEGS; k++) {
    const a = at((total * k) / SEGS), b = at((total * (k + 1)) / SEGS);
    dirs += "abcdefgh"[Math.round(bearing(a, b) / 45) % 8];
  }
  const cellOf = (p) => `${Math.round(p[0] / 0.02)}:${Math.round(p[1] / 0.02)}`;
  return { cell: fnv(cellOf(points[0])), dirs, loop: metres(points[0], points.at(-1)) < 250 };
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
