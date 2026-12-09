// The Strava archive import (js/strava-import.js) and how its sessions join the rest. Made-up activities and a
// made-up square route in the middle of the ocean: nothing real.
import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync, gzipSync, crc32 } from "node:zlib";
import * as S from "../js/strava-import.js";
import * as F from "../js/fitness-core.js";
import * as P from "../js/repeats-core.js";
import { fitRecords } from "../js/fit.js";

/** A tiny FIT file: a record definition, one point per 10 s (lat, lon, heart rate), one compressed-timestamp point,
 *  and a definition and data for another message that the reader must skip. */
function fitFile(pts, t0 = 1100000000) {
  const recs = [];
  const def = (local, global, fields) => {
    const r = Buffer.alloc(6 + fields.length * 3);
    r[0] = 0x40 | local; r[2] = 0; r.writeUInt16LE(global, 3); r[5] = fields.length;
    fields.forEach(([num, size, type], i) => { r[6 + i * 3] = num; r[7 + i * 3] = size; r[8 + i * 3] = type; });
    recs.push(r);
  };
  def(1, 18, [[253, 4, 0x86], [2, 4, 0x86]]); // a "session" message: skipped
  const s = Buffer.alloc(9); s[0] = 1; s.writeUInt32LE(t0, 1); s.writeUInt32LE(99, 5); recs.push(s);
  def(0, 20, [[253, 4, 0x86], [0, 4, 0x85], [1, 4, 0x85], [3, 1, 0x02]]);
  pts.forEach(([lat, lon, hr], i) => {
    const r = Buffer.alloc(14);
    r[0] = 0; r.writeUInt32LE(t0 + i * 10, 1);
    r.writeInt32LE(Math.round(lat / (180 / 2 ** 31)), 5); r.writeInt32LE(Math.round(lon / (180 / 2 ** 31)), 9); r[13] = hr;
    recs.push(r);
  });
  // A compressed-timestamp record has no timestamp field, so define local 2 without one.
  def(2, 20, [[0, 4, 0x85], [1, 4, 0x85], [3, 1, 0x02]]);
  const last = t0 + (pts.length - 1) * 10 + 5;
  const c = Buffer.alloc(10);
  c[0] = 0x80 | (2 << 5) | (last & 0x1f);
  c.writeInt32LE(0x7fffffff, 1); c.writeInt32LE(0x7fffffff, 5); c[9] = 150;
  recs.push(c);
  const data = Buffer.concat(recs), h = Buffer.alloc(14);
  h[0] = 14; h[1] = 0x20; h.writeUInt32LE(data.length, 4); h.write(".FIT", 8);
  return Buffer.concat([h, data, Buffer.alloc(2)]);
}

const CSV = [
  'Activity ID,Activity Date,Activity Name,Activity Type,Activity Description,Elapsed Time,Distance,Max Heart Rate,Filename,Moving Time,Distance,Average Heart Rate',
  '101,"Mar 1, 2024, 2:00:00 PM",Morning Walk,Walk,"a walk, with a comma",2700,3.20,120,activities/101.gpx.gz,2400,3200.5,98',
  '102,"Mar 2, 2024, 11:30:00 PM",Late Ride,Ride,,3600,20.1,165,activities/102.fit.gz,3500,20100,140',
  '103,"Jan 5, 2025, 9:00:00 AM",Weights,Weight Training,,1800,0,,,1800,,',
  ',"Jan 6, 2025, 9:00:00 AM",No id,Run,,1800,5,,,1800,5000,',
].join("\n");

// A 1 km square loop of 40 points, made up.
function square() {
  const pts = [], d = 0.0025;
  const corners = [[0, 0], [d, 0], [d, d], [0, d], [0, 0]];
  for (let s = 0; s < 4; s++) for (let i = 0; i < 10; i++) {
    const [a, b] = [corners[s], corners[s + 1]];
    pts.push([10 + a[0] + ((b[0] - a[0]) * i) / 10, -30 + a[1] + ((b[1] - a[1]) * i) / 10]);
  }
  pts.push([10, -30]);
  return pts;
}
const gpx = (pts) => `<?xml version="1.0"?><gpx><trk><trkseg>${pts.map(([la, lo]) => `<trkpt lat="${la}" lon="${lo}"><ele>1</ele></trkpt>`).join("")}</trkseg></trk></gpx>`;

/** A tiny zip writer (deflate), enough to test the reader. */
function zip(files) {
  const parts = [], central = [];
  let off = 0;
  for (const [name, raw] of Object.entries(files)) {
    const data = Buffer.from(raw), comp = deflateRawSync(data), nb = Buffer.from(name);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8);
    h.writeUInt32LE(crc32(data), 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nb.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(8, 10);
    c.writeUInt32LE(crc32(data), 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(nb.length, 28); c.writeUInt32LE(off, 42);
    parts.push(h, nb, comp); central.push(c, nb);
    off += 30 + nb.length + comp.length;
  }
  const cd = Buffer.concat(central), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(central.length / 2, 8); e.writeUInt16LE(central.length / 2, 10);
  e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return new Blob([...parts, cd, e]);
}

test("activities.csv: quotes, the second Distance column in metres, moving time, heart rate", () => {
  const acts = S.activitiesFrom(CSV);
  assert.equal(acts.length, 3, "a line with no id is skipped");
  const [walk, ride, weights] = acts;
  assert.equal(walk.start, "2024-03-01T14:00:00.000Z");
  assert.equal(walk.kind, "walk");
  assert.equal(walk.minutes, 40);
  assert.equal(walk.distanceM, 3201);
  assert.equal(walk.hrAvg, 98);
  assert.equal(walk.hrMax, 120);
  assert.equal(walk.paceSPerKm, Math.round(2400 / 3.2005));
  assert.equal(walk.file, "activities/101.gpx.gz");
  assert.equal(ride.kind, "cardio");
  assert.equal(weights.kind, "strength");
  assert.equal(weights.distanceM, undefined);
  assert.equal(weights.hrAvg, undefined);
});

test("a GPX track becomes a fingerprint, never points", async () => {
  const { fp } = await S.readTrack("activities/1.gpx.gz", new Uint8Array(gzipSync(gpx(square()))));
  assert.ok(fp && fp.cell && fp.dirs.length === 12 && fp.loop === true);
  assert.ok(!JSON.stringify(fp).match(/10\.|30\./), "no coordinates");
  assert.equal((await S.readTrack("a.gpx", new TextEncoder().encode(gpx([])))).fp, false);
  await assert.rejects(S.readTrack("a.fit", new Uint8Array([1, 2, 3])));
});

test("FIT: points, heart rate and a compressed timestamp; other messages skipped", async () => {
  const pts = square().map(([la, lo], i) => [la, lo, 100 + (i % 3)]);
  const recs = fitRecords(fitFile(pts));
  assert.equal(recs.length, pts.length + 1);
  assert.ok(Math.abs(recs[0].lat - 10) < 1e-6 && Math.abs(recs[0].lon + 30) < 1e-6);
  assert.equal(recs[0].t, (1100000000 + 631065600) * 1000);
  const tail = recs.at(-1);
  assert.equal(tail.t, recs.at(-2).t + 5000, "compressed timestamp: 5 s after the last");
  assert.equal(tail.lat, undefined);
  assert.equal(tail.hr, 150);
  const t = await S.readTrack("a.fit.gz", new Uint8Array(gzipSync(fitFile(pts))));
  const { fp: gpsFp } = await S.readTrack("a.gpx", new TextEncoder().encode(gpx(square())));
  assert.deepEqual(t.fp, gpsFp, "the same route whichever file it came in");
  assert.equal(t.hrMax, 150);
  assert.ok(t.hrHist["100"] > 300, "about 400 s at 100–104 bpm");
  assert.throws(() => fitRecords(Buffer.from("not a fit file at all")), /Not a FIT/);
});

test("TCX and GPX heart rate comes in too", async () => {
  const tcx = `<TrainingCenterDatabase><Activities><Activity><Lap><Track>${square().map(([la, lo], i) =>
    `<Trackpoint><Time>2024-03-01T14:00:${String(i).padStart(2, "0")}Z</Time><Position><LatitudeDegrees>${la}</LatitudeDegrees><LongitudeDegrees>${lo}</LongitudeDegrees></Position><HeartRateBpm><Value>${120 + (i % 2)}</Value></HeartRateBpm></Trackpoint>`).join("")}</Track></Lap></Activity></Activities></TrainingCenterDatabase>`;
  const t = await S.readTrack("x.tcx", new TextEncoder().encode(tcx));
  assert.ok(t.fp?.cell);
  assert.equal(t.hrMax, 121);
  assert.ok(t.hrHist["120"] >= 40);
  const g = `<gpx><trk><trkseg>${square().map(([la, lo], i) => `<trkpt lat="${la}" lon="${lo}"><time>2024-03-01T14:00:${String(i).padStart(2, "0")}Z</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>99</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`).join("")}</trkseg></trk></gpx>`;
  assert.equal((await S.readTrack("x.gpx", new TextEncoder().encode(g))).hrMax, 99);
});

test("the whole archive: zip in, rows by year out, merged with an earlier import", async () => {
  const blob = zip({
    "export_1/activities.csv": CSV,
    "export_1/activities/101.gpx.gz": gzipSync(gpx(square())),
    "export_1/activities/102.fit.gz": gzipSync(fitFile(square().map(([la, lo]) => [la + 1, lo, 140]))),
    "export_1/profile.csv": "x",
  });
  const steps = [];
  const existing = { 2024: { activities: [{ id: "99", start: "2024-01-01T10:00:00.000Z", kind: "walk", minutes: 10 }] } };
  const { years, summary } = await S.importArchive(blob, { existing, onStep: (m) => steps.push(m) });
  assert.deepEqual(Object.keys(years).sort(), ["2024", "2025"]);
  assert.deepEqual(years["2024"].map((a) => a.id), ["99", "101", "102"]);
  assert.ok(years["2024"][1].fp?.cell, "the walk got its route");
  assert.ok(years["2024"][2].fp?.cell, "the FIT ride got its route");
  assert.ok(years["2024"][2].hrHist, "and its heart rate, second by second");
  assert.ok(!years["2024"].some((a) => "file" in a));
  assert.deepEqual(summary, { activities: 3, withHr: 2, routes: 2, unread: 0, span: ["2024", "2025"] });
  assert.ok(steps.length);
  await assert.rejects(S.importArchive(zip({ "a.txt": "hello" })), /activities\.csv/);
});

test("Strava sessions count once: the same outing on Peloton or the watch wins", () => {
  const dayOf = (iso) => iso.slice(0, 10);
  const peloton = [{ id: "p1", start: "2025-06-01T12:00:00Z", kind: "cardio", minutes: 30, title: "Ride", hr: { zones: [0, 10, 20, 0, 0] } }];
  const strava = [
    { id: "s1", start: "2025-06-01T12:05:00Z", kind: "cardio", minutes: 30, name: "Ride copy", hrAvg: 150 },
    { id: "s2", start: "2025-06-02T08:00:00Z", kind: "cardio", minutes: 40, name: "Run", hrAvg: 150 },
    { id: "s3", start: "2025-06-03T08:00:00Z", kind: "walk", minutes: 30, name: "Walk" },
  ];
  const by = F.sessionsByDay({ peloton, watch: [], strava, maxHr: 190, dayOf });
  assert.deepEqual(by["2025-06-01"].map((s) => s.id), ["p1"]);
  assert.equal(by["2025-06-02"][0].id, "strava-s2");
  assert.equal(by["2025-06-02"][0].load, 40 * 3, "150 of 190 is zone 3: 40 minutes × 3");
  assert.equal(by["2025-06-02"][0].src, "strava");
  assert.equal(by["2025-06-03"][0].soft, true, "no heart rate: estimated");
  assert.equal(F.avgLoad(80, 30, 190), null, "under half of maximum doesn't count");
  const hist = F.sessionsByDay({ strava: [{ id: "s4", start: "2025-06-04T08:00:00Z", kind: "cardio", minutes: 20, hrAvg: 150, hrHist: { 160: 600, 175: 600 } }], maxHr: 190, dayOf });
  assert.equal(hist["2025-06-04"][0].load, 10 * 4 + 10 * 5, "second-by-second heart rate beats the average");
});

test("Repeats: a Strava walk joins the watch's, and a copy of a watch walk is dropped", () => {
  const fp = { cell: "0a1b2c3d", dirs: "aabbccddeeff", loop: true };
  const watch = [{ id: "w1", start: "2026-03-01T14:00:00Z", kind: "walk", minutes: 40, distanceM: 3200, fp }];
  const strava = [
    { id: "s1", start: "2026-03-01T14:03:00Z", kind: "walk", minutes: 40, distanceM: 3200, fp },
    { id: "s2", start: "2025-03-01T14:00:00Z", kind: "walk", minutes: 42, distanceM: 3250, fp },
    { id: "s3", start: "2025-04-01T14:00:00Z", kind: "walk", minutes: 42, distanceM: 3250, fp: false },
  ];
  const all = P.withStrava(watch, strava);
  assert.deepEqual(all.map((s) => s.id), ["w1", "strava-s2"]);
  const routes = P.groupRoutes(all);
  assert.equal(routes.length, 1);
  assert.equal(routes[0].firstAt, "2025-03-01T14:00:00Z");
});
