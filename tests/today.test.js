import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeStore } from "./setup.js";
import { todayCard, weatherLine, loadForecast, WX_KEY, clock } from "../js/today.js";

// A made-up Wednesday: dry until 3 pm, rain from 4.
const D = "2026-12-23", T = "2026-12-24";
const hours = [D, T].flatMap((d) => Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, "0")}:00`));
const wx = {
  key: "1,2", at: 0,
  hourly: { time: hours, temperature_2m: hours.map((_, i) => 30 + (i % 24)), precipitation_probability: hours.map((_, i) => (i % 24 >= 16 ? 80 : 10)), weather_code: hours.map(() => 3) },
  daily: { time: [D, T], sunset: [`${D}T16:32`, `${T}T16:33`], temperature_2m_max: [44.4, 50], temperature_2m_min: [28.2, 35] },
};
const ev = (id, title, h1, h2, day = D) => ({ id, title, start: `${day}T${h1}:00`, end: `${day}T${h2}:00`, allDay: false });

test("the weather in a line: now, the high, and when the rain comes", () => {
  const w = weatherLine(wx, new Date(2026, 11, 23, 9, 10));
  assert.equal(w.temp, 39); assert.equal(w.sky, "Cloudy"); assert.equal(w.high, 44); assert.equal(w.low, 28);
  assert.equal(w.rain, "rain likely from 4 pm");
  assert.equal(weatherLine(wx, new Date(2026, 11, 23, 17, 0)).rain, "rain likely now");
  const dry = { ...wx, hourly: { ...wx.hourly, precipitation_probability: hours.map(() => 0) } };
  assert.equal(weatherLine(dry, new Date(2026, 11, 23, 9, 0)).rain, "dry for the rest of the day");
  assert.equal(weatherLine(null, new Date()), null);
});

test("the rest of today's calendar: past blocks counted, Unplanned left out, outdoor blocks get the weather", () => {
  const cal = { day: D, events: [
    { id: "h", title: "Christmas week", allDay: true },
    ev("a", "◆ Writing: Fieri, final pass", "08:00", "08:30"),
    ev("b", "◆ Walk Mara", "12:00", "12:30"),
    ev("u", "◆ Unplanned", "13:00", "14:00"),
    ev("c", "◆ Walk Mara", "16:30", "17:00"),
  ] };
  const c = todayCard({ cal, calTomorrow: null, todo: fakeStore(), wx, now: new Date(2026, 11, 23, 12, 10) });
  assert.equal(c.synced, true);
  assert.deepEqual(c.allDay, ["Christmas week"]);
  assert.equal(c.done, 1);
  assert.deepEqual(c.events.map((e) => [e.title, e.live]), [["Walk Mara", true], ["Walk Mara", false]]);
  assert.equal(c.events[0].wx.text, "dry");
  assert.equal(c.events[1].wx.warn, true);
  assert.equal(c.events[1].wx.better, "3:00"); // the nearest dry hour before dark
  assert.equal(c.more, 0);
});

test("no calendar yet says so, and the card still has errands", () => {
  const todo = fakeStore({ "tasks/x": { title: "Post the parcel", status: "todo", due: D } });
  const c = todayCard({ cal: null, calTomorrow: null, todo, wx: null, now: new Date(2026, 11, 23, 9, 0) });
  assert.equal(c.synced, false); assert.equal(c.weather, null);
  assert.deepEqual(c.errands, [{ id: "x", title: "Post the parcel", late: false, at: null }]);
});

test("errands: overdue first, never Maggie's chores, waiting, snoozed or ones today's calendar already carries", () => {
  const todo = fakeStore({
    "tasks/a": { title: "Renew the parking permit", status: "todo", due: "2026-12-20" },
    "tasks/b": { title: "Order printer ink", status: "todo", due: D },
    "tasks/c": { id: "c", title: "Hoover the stairs", area: "Chores", status: "todo", due: D, assignee: "maggie", assignedFor: "c" },
    "tasks/d": { title: "Hear back from the plumber", status: "waiting", due: D },
    "tasks/e": { title: "Call the dentist", status: "todo", due: D, snoozeUntil: T },
    "tasks/f": { title: "Return the library books", status: "todo", due: D },
    "tasks/g": { title: "Next month's thing", status: "todo", due: "2027-01-10" },
    "tasks/h": { title: "Done already", status: "done", due: D },
    "tasks/i": { title: "Gone", status: "todo", due: D, deleted: true },
    "tasks/j": { title: "Collect the dry cleaning", status: "todo", booked: { start: `${D}T17:30:00`, end: `${D}T17:45:00` } },
  });
  const cal = { day: D, events: [ev("r", "Return the library books", "15:00", "15:30")] };
  const c = todayCard({ cal, calTomorrow: null, todo, wx: null, now: new Date(2026, 11, 23, 9, 0) });
  assert.deepEqual(c.errands.map((x) => [x.title, x.late, x.at]),
    [["Renew the parking permit", true, null], ["Collect the dry cleaning", false, "5:30"], ["Order printer ink", false, null]]);
  assert.equal(c.moreErrands, 0);
});

test("tomorrow's first block, with a word when an outdoor one looks wet", () => {
  const calTomorrow = { day: T, events: [ev("u", "◆ Unplanned", "06:00", "07:00", T), ev("w", "◆ Writing", "08:00", "08:30", T), ev("m", "◆ Walk Mara", "17:00", "17:30", T)] };
  const c = todayCard({ cal: { day: D, events: [] }, calTomorrow, todo: fakeStore(), wx, now: new Date(2026, 11, 23, 20, 0) });
  assert.equal(c.tomorrow.title, "Writing"); assert.equal(clock(c.tomorrow.start), "8:00");
  assert.equal(c.tomorrow.wet.title, "Walk Mara"); assert.equal(c.tomorrow.wet.rain, 80);
  assert.deepEqual(c.events, []);
});

test("at most six blocks, with a count of the rest", () => {
  const events = Array.from({ length: 9 }, (_, i) => ev("e" + i, "◆ Block " + i, String(10 + i).padStart(2, "0") + ":00", String(10 + i).padStart(2, "0") + ":30"));
  const c = todayCard({ cal: { day: D, events }, calTomorrow: null, todo: fakeStore(), wx: null, now: new Date(2026, 11, 23, 9, 0) });
  assert.equal(c.events.length, 6); assert.equal(c.more, 3);
});

test("the forecast is kept for half an hour, and the old one stands when a fetch fails", async () => {
  localStorage.removeItem(WX_KEY);
  let calls = 0;
  const ok = async () => { calls++; return { json: async () => ({ hourly: wx.hourly, daily: wx.daily, current: { temperature_2m: 40, weather_code: 0 } }) }; };
  const a = await loadForecast({ lat: 1, lon: 2 }, { fetchFn: ok });
  assert.equal(a.key, "1,2"); assert.equal(calls, 1);
  await loadForecast({ lat: 1, lon: 2 }, { fetchFn: ok });
  assert.equal(calls, 1); // still fresh
  const b = await loadForecast({ lat: 1, lon: 2 }, { force: true, fetchFn: async () => { throw new Error("offline"); } });
  assert.equal(b.at, a.at); // the old one
  assert.equal(await loadForecast(null), null);
  assert.equal(await loadForecast({ lat: 5, lon: 6 }, { fetchFn: async () => { throw new Error("x"); } }), null); // another town's is no use
});
