// The Study's Today card (index.html, James, 23 Dec 2026): today at a glance on the phone, straight from the rooms'
// own data with no model call, so it stays current all day and works whether or not Alfred has written anything.
//   • The weather now, today's high and when rain is likely, from Open-Meteo for the town set in the Wardrobe.
//   • The rest of today's calendar (alfred calendar/<date>, synced every five minutes), outdoor blocks with a word on
//     the weather.
//   • Errands due, overdue or booked today that aren't already on the calendar (never Maggie's chores).
//   • Tomorrow's first block.
// The console (console.html) shows the same things at more length on the tablet. Pure functions, checked in
// tests/today.test.js; the page only fetches and draws.

import { cleanTitle, tickables } from "./calendar.js";
import { isOutdoor, sky, hourAt, localIso, blockWeather } from "./console-day.js";
import { ymd, addDays, pad } from "./dates.js";
import { todoTasks, todoBucket, choreOwner } from "./rooms.js";

// ---------- the forecast (shared with the console) ----------

/** Where the forecast is kept on the device, and for how long it's good before a fresh fetch. */
export const WX_KEY = "alfred:console:wx";
export const WX_FRESH_MS = 30 * 60e3;

/** The Open-Meteo address for a place: hourly temperature, rain and sky, today's high, low and sunset. */
export const forecastUrl = (loc) => `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}`
  + "&hourly=temperature_2m,precipitation_probability,weather_code&daily=sunset,temperature_2m_max,temperature_2m_min"
  + "&current=temperature_2m,weather_code&temperature_unit=fahrenheit&timezone=auto&forecast_days=2";

/** The kept forecast for a place, fetching a fresh one when it's older than half an hour (or `force`). Resolves to the
 *  forecast { key, at, hourly, daily, current }, or the old one (possibly null) when offline or the fetch fails. */
export async function loadForecast(loc, { force = false, fetchFn = fetch, store = globalThis.localStorage } = {}) {
  if (!loc) return null;
  const key = `${loc.lat},${loc.lon}`;
  let old = null;
  try { old = JSON.parse(store?.getItem(WX_KEY) || "null"); } catch {}
  if (old && old.key !== key) old = null;
  if (!force && old && Date.now() - old.at < WX_FRESH_MS) return old;
  if (globalThis.navigator && navigator.onLine === false) return old;
  try {
    const j = await (await fetchFn(forecastUrl(loc))).json();
    if (!j.hourly) return old;
    const wx = { key, at: Date.now(), hourly: j.hourly, daily: j.daily, current: j.current };
    try { store?.setItem(WX_KEY, JSON.stringify(wx)); } catch {}
    return wx;
  } catch { return old; }
}

/** Sunset on a day from the forecast, as a Date, or null. */
export const sunsetOn = (wx, day) => {
  const i = wx?.daily?.time?.indexOf(day) ?? -1;
  return i >= 0 && wx.daily.sunset?.[i] ? new Date(wx.daily.sunset[i]) : null;
};

const hr12 = (hr) => `${hr % 12 || 12} ${hr < 12 ? "am" : "pm"}`;

/**
 * Today's weather in a line: { temp, sky, rain, high, low, sunset }, or null with no forecast for today.
 * rain: "dry for the rest of the day", "rain likely now" or "rain likely from 3 pm" (50% or more, up to 9 pm).
 * The "current" reading is used while it's under three hours old, else the forecast for this hour.
 */
export function weatherLine(wx, now) {
  const H = wx?.hourly, nowW = hourAt(H, localIso(now));
  if (!nowW) return null;
  const cur = wx.current && Date.now() - wx.at < 3 * 3600e3 && wx.current.temperature_2m != null
    ? { temp: Math.round(wx.current.temperature_2m), code: wx.current.weather_code ?? nowW.code } : nowW;
  let rainFrom = null;
  for (let hr = now.getHours(); hr <= 21; hr++) {
    const d = new Date(now); d.setHours(hr, 0, 0, 0);
    const w = hourAt(H, localIso(d));
    if (w && w.rain >= 50) { rainFrom = hr; break; }
  }
  const t = ymd(now), di = wx.daily?.time?.indexOf(t) ?? -1;
  return {
    temp: cur.temp, sky: sky(cur.code ?? 0),
    rain: rainFrom == null ? "dry for the rest of the day" : rainFrom === now.getHours() ? "rain likely now" : `rain likely from ${hr12(rainFrom)}`,
    high: di >= 0 && wx.daily.temperature_2m_max ? Math.round(wx.daily.temperature_2m_max[di]) : null,
    low: di >= 0 && wx.daily.temperature_2m_min ? Math.round(wx.daily.temperature_2m_min[di]) : null,
    sunset: sunsetOn(wx, t),
  };
}

// ---------- the day ----------

/** "9:30" (no am/pm: the card reads through one day) for an ISO time. */
export const clock = (iso) => { const d = new Date(iso); return `${d.getHours() % 12 || 12}:${pad(d.getMinutes())}`; };
const isUnplanned = (e) => /^unplanned\b/i.test(cleanTitle(e.title).display);
const timed = (doc) => (doc?.events || []).filter((e) => !e.allDay && e.start).sort((a, b) => a.start.localeCompare(b.start));

/**
 * The Today card's contents. cal / calTomorrow: alfred calendar/<date> rows (or null when not synced yet);
 * todo: the Errand Book store; wx: the forecast or null.
 * Returns {
 *   weather: weatherLine(...) or null,
 *   synced: whether today's calendar has arrived,
 *   allDay: [title],
 *   events: [{ title, start, end, live, outdoor, wx? }] still to come or under way (not "◆ Unplanned"), at most `max`,
 *   more: how many more after those, done: how many of today's blocks are already over,
 *   errands: [{ id, title, late, at? }] due, overdue or booked today and not on today's calendar, at most 4,
 *   moreErrands, tomorrow: { title, start, wet? } or null.
 * }
 */
export function todayCard({ cal, calTomorrow, todo, wx, now, max = 6 }) {
  const t = ymd(now), sunset = sunsetOn(wx, t);
  const evs = timed(cal).filter((e) => !isUnplanned(e));
  const left = evs.filter((e) => new Date(e.end || e.start) > now);
  const events = left.slice(0, max).map((e) => {
    const out = { title: cleanTitle(e.title).display, start: e.start, end: e.end || null, live: new Date(e.start) <= now, outdoor: isOutdoor(e.title) };
    if (out.outdoor && wx) {
      const w = blockWeather({ start: new Date(e.start), hourly: wx.hourly, sunset, now });
      if (w) out.wx = { text: w.text.replace(/ \(\d+%\)/, "").toLowerCase(), temp: w.temp, warn: w.warn,
        better: w.better ? clock(w.better.toISOString()) : null };
    }
    return out;
  });

  // Errands: today's list in the Errand Book, minus Maggie's chores, waiting ones, and anything today's calendar
  // already carries (matched the way the Ledger and the console match them, js/calendar.js tickables).
  const open = todo ? todoTasks(todo).filter((x) => x.status !== "done" && !x.deleted && !(x.snoozeUntil > t) && !x.someday) : [];
  const covered = new Set(cal ? tickables({ events: cal.events, tasks: open, now }).flatMap((i) => i.taskIds) : []);
  const bookedAt = (x) => (x.booked?.start && ymd(new Date(x.booked.start)) === t ? clock(x.booked.start) : null);
  const due = open.filter((x) => todoBucket(x, t) === "today" && choreOwner(x) !== "maggie" && x.status !== "waiting" && !covered.has(x.id))
    .map((x) => ({ id: x.id, title: x.title, late: !!(x.due && x.due < t), at: bookedAt(x), k: bookedAt(x) ? x.booked.start : "~" }))
    .sort((a, b) => (b.late - a.late) || (a.k < b.k ? -1 : a.k > b.k ? 1 : 0) || a.title.localeCompare(b.title))
    .map(({ k, ...x }) => x);

  // Tomorrow's first block, with a word when it's outdoors and rain is likely.
  const first = timed(calTomorrow).find((e) => !isUnplanned(e));
  let tomorrow = null;
  if (first) {
    tomorrow = { title: cleanTitle(first.title).display, start: first.start };
    const out = timed(calTomorrow).find((e) => isOutdoor(e.title));
    const w = out && wx ? blockWeather({ start: new Date(out.start), hourly: wx.hourly, sunset: sunsetOn(wx, addDays(t, 1)), now }) : null;
    if (w && w.rain >= 50) tomorrow.wet = { title: cleanTitle(out.title).display, start: out.start, rain: w.rain };
  }

  return {
    weather: wx ? weatherLine(wx, now) : null,
    synced: !!cal,
    allDay: (cal?.events || []).filter((e) => e.allDay).map((e) => cleanTitle(e.title).display),
    events, more: Math.max(0, left.length - events.length), done: evs.length - left.length,
    errands: due.slice(0, 4), moreErrands: Math.max(0, due.length - 4),
    tomorrow,
  };
}
