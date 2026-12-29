import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeStore } from "./setup.js";
import { jobStatus, whenText, comingUp, errands, mpg, entries, keepOrReplace, milestone, milesPerDay, doorFigure, JOBS } from "../js/garage.js";

// Made-up history: oil at 98,000 on 1 Aug, 28 miles a day since.
const accord = (extra = {}) => fakeStore({
  "log/a": { car: "accord", kind: "service", date: "2026-08-01", odo: 98000, jobs: ["oil_change"], cost: 32.5 },
  "log/b": { car: "accord", kind: "odo", date: "2026-12-07", odo: 98000 + 28 * 128 },
  ...extra,
});

test("oil comes due by miles or months, whichever is first, worked out from miles a day", () => {
  const s = jobStatus(accord(), "accord", "2026-12-07").find((x) => x.job.id === "oil_change");
  assert.equal(s.milesLeft, 1416);
  assert.equal(s.dueDate, "2027-02-01");
  assert.equal(s.state, "ok");
  assert.equal(Math.round(milesPerDay(entries(accord(), "accord"), "2026-12-07")), 28);
  assert.match(whenText(s), /^about 1,416 mi, or by 1 Feb · ~7 weeks$/);
});

test("inside 500 miles is soon, past the mark is due, and both reach the Errand Book", () => {
  const soon = accord({ "log/c": { car: "accord", kind: "odo", date: "2026-12-08", odo: 102600 } });
  assert.equal(jobStatus(soon, "accord", "2026-12-08").find((x) => x.job.id === "oil_change").state, "soon");
  const due = accord({ "log/c": { car: "accord", kind: "odo", date: "2026-12-08", odo: 103100 } });
  const s = jobStatus(due, "accord", "2026-12-08").find((x) => x.job.id === "oil_change");
  assert.equal(s.state, "due");
  assert.equal(whenText(s), "was due at 103,000");
  assert.deepEqual(errands(due, "2026-12-08").map((e) => e.title), ["Accord: Engine oil"]);
});

test("a snoozed job leaves Coming up and the Errand Book until its date", () => {
  const st = accord({ "log/c": { car: "accord", kind: "odo", date: "2026-12-08", odo: 103100 }, "snooze/accord/oil_change": { until: "2026-12-20" } });
  assert.equal(errands(st, "2026-12-08").length, 0);
  assert.equal(errands(st, "2026-12-21").length, 1);
});

test("a changed interval wins over the default", () => {
  const st = accord({ "intervals/accord/oil_change": { miles: 3000, months: null } });
  const s = jobStatus(st, "accord", "2026-12-07").find((x) => x.job.id === "oil_change");
  assert.equal(s.state, "due");
  assert.equal(s.dueDate, null);
});

test("high-mileage jobs ask when they were last done until logged or marked don't know", () => {
  const st = fakeStore({ "log/a": { car: "forester", kind: "odo", date: "2026-12-01", odo: 199380 } });
  const ask = jobStatus(st, "forester", "2026-12-07").filter((s) => s.state === "ask").map((s) => s.job.id);
  assert.ok(ask.includes("cvt_fluid") && ask.includes("rear_diff"));
  st.set("unknown/forester/cvt_fluid", { at: "2026-12-07" });
  assert.equal(jobStatus(st, "forester", "2026-12-07").find((s) => s.job.id === "cvt_fluid").state, "new");
  assert.equal(comingUp(st, "2026-12-07").length, 0);
});

test("mpg counts from one full tank to the next, adding any part fills between", () => {
  const log = [
    { id: "1", kind: "fuel", odo: 1000, gallons: 10, full: true },
    { id: "2", kind: "fuel", odo: 1150, gallons: 5, full: false },
    { id: "3", kind: "fuel", odo: 1300, gallons: 7, full: true },
  ];
  assert.deepEqual(mpg(log), { 3: 300 / 12 });
});

test("keep or replace puts repairs a month beside a replacement, with no verdict", () => {
  const log = [
    { car: "forester", kind: "odo", date: "2025-12-07", odo: 188000 },
    { car: "forester", kind: "service", date: "2026-03-01", odo: 191000, cost: 600 },
    { car: "forester", kind: "service", date: "2026-09-01", odo: 196000, cost: 640 },
  ];
  const k = keepOrReplace(log, 450, "2026-12-07");
  assert.equal(k.repairs, 1240);
  assert.equal(Math.round(k.perMonth), 103);
  assert.equal(Math.round(k.share * 100), 23);
  assert.equal(keepOrReplace([], 450), null);
});

test("passing a round 10,000 is a milestone; every 50,000 is a big one", () => {
  assert.deepEqual(milestone(199380, 200012), { miles: 200000, big: true });
  assert.deepEqual(milestone(102410, 110001), { miles: 110000, big: false });
  assert.equal(milestone(102410, 103000), null);
  assert.equal(milestone(null, 1000), null);
});

test("every car has a job list", () => {
  assert.ok(JOBS.accord.length && JOBS.forester.length);
});

test("NHTSA's recalls are read newest first, ticked ones count as done, and the list goes stale after a week", async () => {
  const { parseRecalls, recalls } = await import("../js/garage.js");
  const items = parseRecalls({ results: [
    { NHTSACampaignNumber: "16V162000", Component: "ENGINE AND ENGINE COOLING:ENGINE", ReportReceivedDate: "21/03/2016" },
    { NHTSACampaignNumber: "19V149000", Component: "EXTERIOR LIGHTING:BRAKE LIGHTS:SWITCH", ReportReceivedDate: "28/02/2019", parkIt: false },
  ] });
  assert.deepEqual(items.map((r) => [r.campaign, r.date]), [["19V149000", "2019-02-28"], ["16V162000", "2016-03-21"]]);
  assert.equal(items[0].component, "Exterior Lighting: Brake Lights: Switch");
  const st = fakeStore({ "recalls/forester": { at: "2026-12-01T10:00:00Z", items }, "recall-done/forester/16V162000": { date: "2026-12-07" } });
  const R = recalls(st, "forester", "2026-12-07");
  assert.deepEqual(R.open.map((r) => r.campaign), ["19V149000"]);
  assert.equal(R.stale, false);
  assert.equal(recalls(st, "forester", "2026-12-08").stale, true);
  assert.equal(recalls(st, "accord").stale, true);
});

test("Maggie's Study names the Garage's next job", () => {
  assert.deepEqual(doorFigure(accord(), "2026-12-07"), { v: "7 weeks", c: "Accord engine oil" });
  assert.equal(doorFigure(fakeStore({}), "2026-12-07"), null);
});
