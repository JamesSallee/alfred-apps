// Bringing a Strava archive into the Training Room, on James's own device. The archive is a zip with activities.csv
// (one line per activity) and an activities/ folder of GPS files (.gpx, .tcx or .fit, often gzipped). Only the
// totals, heart rate (second by second, as 5-bpm bands) and a route fingerprint are kept (training `strava/<year>`), never the GPS points, and nothing
// is sent anywhere but his own database. Pure functions plus a zip reader that slices the file rather than loading
// it whole (archives can be large), so Node can test the sums (tests/strava.test.js).
import { routeFingerprint, hrHistogram } from "../supabase/functions/google-health/shape.js";
import { fitRecords } from "./fit.js";

// ---------- a zip reader that reads a slice at a time ----------

/** The files in a zip Blob or File, as Map(name -> { size, read(): Promise<Uint8Array> }). */
export async function readZipBlob(blob) {
  const tailLen = Math.min(blob.size, 65557 + 22);
  const tail = new Uint8Array(await blob.slice(blob.size - tailLen).arrayBuffer());
  const tv = new DataView(tail.buffer);
  let end = -1;
  for (let i = tail.length - 22; i >= 0; i--) if (tv.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error("That file isn't a zip.");
  const count = tv.getUint16(end + 10, true), cdSize = tv.getUint32(end + 12, true), cdOff = tv.getUint32(end + 16, true);
  if (cdOff === 0xffffffff) throw new Error("That archive is too big to read here.");
  const cd = new Uint8Array(await blob.slice(cdOff, cdOff + cdSize).arrayBuffer());
  const v = new DataView(cd.buffer), dec = new TextDecoder(), files = new Map();
  let p = 0;
  for (let n = 0; n < count; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error("That archive looks damaged.");
    const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), size = v.getUint32(p + 24, true);
    const nl = v.getUint16(p + 28, true), el = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const name = dec.decode(cd.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + el + cl;
    if (name.endsWith("/") || name.startsWith("__MACOSX/")) continue;
    files.set(name, {
      size,
      read: async () => {
        const head = new DataView(await blob.slice(off, off + 30).arrayBuffer());
        const start = off + 30 + head.getUint16(26, true) + head.getUint16(28, true);
        const data = blob.slice(start, start + csize);
        if (method === 0) return new Uint8Array(await data.arrayBuffer());
        if (method !== 8) throw new Error(`Can't unpack ${name}.`);
        return new Uint8Array(await new Response(data.stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
      },
    });
  }
  return files;
}

const gunzip = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());

// ---------- activities.csv ----------

/** CSV text -> rows of cells (quotes, doubled quotes and line breaks inside quotes handled). */
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x !== ""));
}

const KIND = [
  [/walk|hike/i, "walk"],
  [/yoga|pilates|stretch/i, "yoga"],
  [/weight|crossfit|strength/i, "strength"],
  [/run|ride|cycl|swim|row|elliptical|stair|ski|hiit|skate|paddle|kayak|surf/i, "cardio"],
];
export const kindOf = (type) => (KIND.find(([re]) => re.test(type || "")) || [null, "other"])[1];

/** Strava's "Dec 9, 2026, 10:05:03 PM" (UTC) -> ISO. */
export function stravaDate(s) {
  const t = Date.parse(`${s} UTC`);
  const u = isNaN(t) ? Date.parse(s) : t;
  return isNaN(u) ? null : new Date(u).toISOString();
}

/** activities.csv -> [{ id, start, type, kind, name, minutes, distanceM?, hrAvg?, hrMax?, paceSPerKm?, file? }]. */
export function activitiesFrom(csv) {
  const [head, ...rows] = parseCsv(csv);
  if (!head) return [];
  const all = (name) => head.map((h, i) => (h.trim() === name ? i : -1)).filter((i) => i >= 0);
  const col = (name, nth = 0) => all(name)[nth] ?? -1;
  const num = (r, i) => { if (i < 0) return null; const n = Number(String(r[i] ?? "").replace(/,/g, "")); return isFinite(n) && n > 0 ? n : null; };
  const dist = all("Distance");
  const out = [];
  for (const r of rows) {
    const id = r[col("Activity ID")], start = stravaDate(r[col("Activity Date")]);
    if (!id || !start) continue;
    const type = r[col("Activity Type")] || "";
    const secs = num(r, col("Moving Time")) ?? num(r, col("Elapsed Time"));
    // Two "Distance" columns: the first is in the athlete's units (km), the second in metres.
    const m = dist.length > 1 ? num(r, dist[1]) : (num(r, dist[0]) != null ? num(r, dist[0]) * 1000 : null);
    const a = { id: String(id), start, type, kind: kindOf(type), name: r[col("Activity Name")] || type, minutes: secs ? Math.round(secs / 60) : 0 };
    if (m) a.distanceM = Math.round(m);
    const hrAvg = num(r, col("Average Heart Rate")), hrMax = num(r, col("Max Heart Rate"));
    if (hrAvg) a.hrAvg = Math.round(hrAvg);
    if (hrMax) a.hrMax = Math.round(hrMax);
    if (m && secs) a.paceSPerKm = Math.round(secs / (m / 1000));
    const file = r[col("Filename")];
    if (file) a.file = file;
    out.push(a);
  }
  return out;
}

// ---------- GPS files -> a fingerprint and heart rate ----------

/** Trackpoints from a GPX or TCX file: [{ lat?, lon?, time?, hr? }]. Plain text matching, one point at a time. */
export function trackPoints(xml, tcx = false) {
  const out = [], text = String(xml || "");
  const re = tcx ? /<Trackpoint\b[\s\S]*?<\/Trackpoint>/g : /<trkpt\b[\s\S]*?(?:<\/trkpt>|\/>)/g;
  const grab = (blk, r) => { const m = r.exec(blk); return m ? m[1] : null; };
  let m;
  while ((m = re.exec(text))) {
    const blk = m[0], pt = {};
    const lat = tcx ? grab(blk, /<LatitudeDegrees>(-?[\d.]+)</) : grab(blk, /\blat="(-?[\d.]+)"/);
    const lon = tcx ? grab(blk, /<LongitudeDegrees>(-?[\d.]+)</) : grab(blk, /\blon="(-?[\d.]+)"/);
    if (lat != null && lon != null) { pt.lat = Number(lat); pt.lon = Number(lon); }
    const time = grab(blk, tcx ? /<Time>([^<]+)</ : /<time>([^<]+)</);
    if (time) pt.time = time;
    const hr = tcx ? grab(blk, /<HeartRateBpm>\s*<Value>(\d+)</) : grab(blk, /<(?:\w+:)?hr>(\d+)</);
    if (hr) pt.hr = Number(hr);
    out.push(pt);
  }
  return out;
}

/** GPX trackpoints: [[lat, lon], ...]. */
export const gpxPoints = (xml) => trackPoints(xml).filter((p) => p.lat != null).map((p) => [p.lat, p.lon]);

/** A GPS file -> { fp, hrHist?, hrMax? }: `fp` the route's fingerprint (never its points), or false when the file
 *  has no track. `hrHist` seconds per 5-bpm band, as the watch's sessions carry. */
export async function readTrack(name, bytes) {
  let b = bytes, n = name.toLowerCase();
  if (n.endsWith(".gz")) { b = await gunzip(b); n = n.slice(0, -3); }
  let pts;
  if (n.endsWith(".fit")) pts = fitRecords(b).map((r) => ({ lat: r.lat, lon: r.lon, time: r.t, hr: r.hr }));
  else pts = trackPoints(new TextDecoder().decode(b), n.endsWith(".tcx"));
  const out = { fp: routeFingerprint(pts.filter((p) => p.lat != null).map((p) => [p.lat, p.lon])) || false };
  const hr = hrHistogram(pts.filter((p) => p.hr && p.time != null).map((p) => ({ time: typeof p.time === "number" ? new Date(p.time).toISOString() : p.time, beatsPerMinute: p.hr })));
  if (hr) { out.hrHist = hr.hist; out.hrMax = hr.max; }
  return out;
}

/** Group activities into `strava/<year>` rows, merged with what was there (the newer import wins per id). */
export function byYear(activities, existing = {}) {
  const out = {};
  for (const [y, row] of Object.entries(existing)) out[y] = new Map((row?.activities || []).map((a) => [a.id, a]));
  for (const a of activities) {
    const y = a.start.slice(0, 4);
    (out[y] ||= new Map()).set(a.id, a);
  }
  return Object.fromEntries(Object.entries(out).map(([y, m]) => [y, [...m.values()].sort((a, b) => a.start.localeCompare(b.start))]));
}

/** The whole import: zip -> rows to store, and a summary for the page. onStep(text) reports progress. */
export async function importArchive(file, { existing = {}, onStep = () => {} } = {}) {
  onStep("Opening the archive…");
  const files = await readZipBlob(file);
  const csvEntry = [...files.keys()].find((k) => /(^|\/)activities\.csv$/i.test(k));
  if (!csvEntry) throw new Error("No activities.csv in that zip. Is it the Strava archive?");
  const acts = activitiesFrom(new TextDecoder().decode(await files.get(csvEntry).read()));
  const prefix = csvEntry.slice(0, csvEntry.length - "activities.csv".length);
  let routes = 0, unread = 0, done = 0;
  for (const a of acts) {
    const name = a.file ? prefix + a.file : "", f = name && files.get(name);
    delete a.file;
    if (++done % 25 === 0) onStep(`Reading routes: ${done} of ${acts.length}…`);
    if (!f) continue;
    try {
      const t = await readTrack(name, await f.read());
      if (a.distanceM) { a.fp = t.fp; if (t.fp) routes++; }
      if (t.hrHist) { a.hrHist = t.hrHist; if (!a.hrMax || t.hrMax > a.hrMax) a.hrMax = t.hrMax; }
    } catch { unread++; /* a damaged file: keep the totals */ }
  }
  const years = byYear(acts, existing);
  const span = acts.length ? [acts.reduce((m, a) => (a.start < m ? a.start : m), acts[0].start).slice(0, 4), acts.reduce((m, a) => (a.start > m ? a.start : m), acts[0].start).slice(0, 4)] : null;
  return { years, summary: { activities: acts.length, withHr: acts.filter((a) => a.hrAvg || a.hrHist).length, routes, unread, span } };
}
