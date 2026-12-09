// The Strava archive import (js/strava-import.js) and how its sessions join the rest. Made-up activities and a
// made-up square route in the middle of the ocean: nothing real.
import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync, gzipSync, crc32 } from "node:zlib";
import * as S from "../js/strava-import.js";
import * as F from "../js/fitness-core.js";
import * as P from "../js/repeats-core.js";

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

test("a GPX track becomes a fingerprint, never points; a FIT file is left for later", async () => {
  const fp = await S.fingerprintOf("activities/1.gpx.gz", new Uint8Array(gzipSync(gpx(square()))));
  assert.ok(fp && fp.cell && fp.dirs.length === 12 && fp.loop === true);
  assert.ok(!JSON.stringify(fp).match(/10\.|30\./), "no coordinates");
  assert.equal(await S.fingerprintOf("a.fit", new Uint8Array([1, 2, 3])), null);
  assert.equal(await S.fingerprintOf("a.gpx", new TextEncoder().encode(gpx([]))), false);
});

test("the whole archive: zip in, rows by year out, merged with an earlier import", async () => {
  const blob = zip({
    "export_1/activities.csv": CSV,
    "export_1/activities/101.gpx.gz": gzipSync(gpx(square())),
    "export_1/activities/102.fit.gz": gzipSync(Buffer.from([0, 1, 2])),
    "export_1/profile.csv": "x",
  });
  const steps = [];
  const existing = { 2024: { activities: [{ id: "99", start: "2024-01-01T10:00:00.000Z", kind: "walk", minutes: 10 }] } };
  const { years, summary } = await S.importArchive(blob, { existing, onStep: (m) => steps.push(m) });
  assert.deepEqual(Object.keys(years).sort(), ["2024", "2025"]);
  assert.deepEqual(years["2024"].map((a) => a.id), ["99", "101", "102"]);
  assert.ok(years["2024"][1].fp?.cell, "the walk got its route");
  assert.equal(years["2024"][2].fp, undefined, "FIT: totals only");
  assert.ok(!years["2024"].some((a) => "file" in a));
  assert.deepEqual(summary, { activities: 3, withHr: 2, routes: 1, fit: 1, span: ["2024", "2025"] });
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
