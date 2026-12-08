import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIGHTS, URGENCY, findLights, ROADSIDE, ROADSIDE_EXTRA, minderItems, minderCode, minderJobs } from "../js/car-help.js";
import { CARS, JOBS } from "../js/garage.js";

test("every car has warning lights, each with what it means and what to do", () => {
  for (const c of CARS) {
    assert.ok(LIGHTS[c.id].length >= 15, c.id);
    const ids = new Set();
    for (const l of LIGHTS[c.id]) {
      assert.ok(!ids.has(l.id), `${c.id} ${l.id} twice`); ids.add(l.id);
      assert.ok(l.name && l.meaning && l.steps.length && l.q, `${c.id} ${l.id}`);
      assert.ok(URGENCY[l.urgency], `${c.id} ${l.id} urgency`);
      assert.ok(["red", "amber", "green", "blue"].includes(l.colour), `${c.id} ${l.id} colour`);
    }
  }
});

test("lights are found by what you can see, the urgent ones first", () => {
  assert.equal(findLights("accord", "battery")[0].id, "charging");
  assert.equal(findLights("forester", "AWD")[0].id, "awd");
  const all = findLights("forester");
  assert.equal(all[0].urgency, "stop");
  assert.equal(all.at(-1).urgency, "info");
  assert.deepEqual(findLights("accord", "nothing like this"), []);
});

test("roadside steps cover both cars", () => {
  assert.deepEqual(ROADSIDE.map((g) => g.id), ["safe", "flat", "jump", "hot"]);
  for (const c of CARS) assert.ok(ROADSIDE_EXTRA[c.id].flat, c.id);
});

test("a Minder code is read in any order and ticks real Accord jobs", () => {
  assert.equal(minderCode("31b"), "B13");
  assert.deepEqual(minderItems("A1").map((m) => m.title), ["Replace engine oil", "Rotate tyres"]);
  assert.deepEqual(minderJobs("a 2"), ["oil_change", "engine_air_filter", "cabin_filter", "drive_belt"]);
  assert.equal(minderCode("xyz"), "");
  const ids = new Set(JOBS.accord.map((j) => j.id));
  for (const j of minderJobs("AB12345")) assert.ok(ids.has(j), j);
});

test("guides have steps and point at real jobs, and the common ones are found from a job", async () => {
  const { GUIDES, guideFor, SAFETY } = await import("../js/car-help.js");
  for (const c of CARS) {
    const jobs = new Set(JOBS[c.id].map((j) => j.id));
    for (const g of GUIDES[c.id]) {
      assert.ok(g.title && g.summary && g.steps.length && SAFETY[g.safety], `${c.id} ${g.id}`);
      for (const s of g.steps) assert.ok(s.title && s.body, `${c.id} ${g.id} step`);
      assert.ok(g.jobIds.some((j) => jobs.has(j)) || ["tpms", "headlight_bulb"].includes(g.id), `${c.id} ${g.id} jobs`);
    }
  }
  assert.equal(guideFor("accord", "oil_filter").id, "oil_change");
  assert.equal(guideFor("forester", "cabin_filter").id, "cabin_filter");
  assert.equal(guideFor("forester", "cvt_fluid"), null);
});
