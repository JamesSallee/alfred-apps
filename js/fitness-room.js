// The Training Room's freshness card (Today tab): one word for the day, effort this week against James's usual, a
// 12-week chart behind a tap, and the `fitness/<date>` rows Alfred reads when placing workouts. Maths in
// fitness-core.js. Reads training workouts/*, body/*, settings, health-sync/last and the Ledger's weeks/* (light
// weeks) and strava/* (an imported Strava archive); writes training fitness/*, settings.fitness and strava/*.
import { esc } from "./ui.js";
import { today, addDays, mondayOf, parse, ymd } from "./dates.js";
import { openStore, supabase } from "./sync.js";
import { KIND } from "./rooms.js";
import * as F from "./fitness-core.js";

const KEEP = 21; // days of fitness/* rows kept up to date
const HISTORY = 370; // days of sessions (a yearly goal needs the whole year)
const MAX_HR_DAYS = 180; // the highest heart rate is taken from the last six months
const dlong = (d) => parse(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const dayOf = (iso) => ymd(new Date(iso));

export function fitnessRoom({ store, $, openSheet, closeSheet, toast }) {
  const ledger = openStore("ledger");
  let busy = "";

  const settings = () => store.get("settings")?.fitness || {};
  function compute() {
    const t = today(), from = addDays(t, -HISTORY);
    const peloton = store.list("workouts/").map((x) => x.value).filter((w) => w?.start && dayOf(w.start) >= from)
      .map((w) => ({ id: w.id, start: w.start, title: w.title, minutes: w.minutes, kind: KIND(w.discipline), hr: w.hr }));
    const watch = store.list("body/").filter((r) => r.key.slice(5) >= from).map((r) => ({ day: r.key.slice(5), workouts: r.value?.workouts || [] }));
    const recentFrom = addDays(t, -MAX_HR_DAYS);
    const seen = [...peloton.filter((p) => dayOf(p.start) >= recentFrom).map((p) => p.hr?.max),
      ...watch.filter((b) => b.day >= recentFrom).flatMap((b) => b.workouts.map((w) => w.hrMax))].filter(Boolean);
    const maxHr = F.maxHrOf({ settings: settings(), seen });
    const strava = F.stravaActivities(store, from.slice(0, 4)).filter((a) => dayOf(a.start) >= from);
    const byDay = F.sessionsByDay({ peloton, watch, strava, maxHr, dayOf });
    const days = Object.keys(byDay).filter((d) => d >= from && d <= t).sort();
    const loads = Object.fromEntries(days.map((d) => [d, byDay[d].reduce((a, s) => a + s.load, 0)]));
    const rows = F.series({ loads, first: days[0], last: t, addDays });
    // Weeks: the current one last, back twelve more.
    const weeks = [];
    for (let i = 12; i >= 0; i--) {
      const monday = addDays(mondayOf(t), -7 * i);
      let load = 0;
      for (let k = 0; k < 7; k++) load += loads[addDays(monday, k)] || 0;
      weeks.push({ monday, load, light: !!ledger.get(`weeks/${monday}`)?.light, started: !!days[0] && addDays(monday, 6) >= days[0] });
    }
    const week = F.weekEffort({ weeks, today: t, addDays });
    return { rows, byDay, maxHr, maxOwn: !!settings().maxHr, week, now: rows.at(-1) || null };
  }

  /** Keep the last three weeks of fitness/<date> rows in step; only rows that changed are written. */
  function keepRows(c) {
    const t = today();
    for (const r of c.rows.filter((x) => x.date > addDays(t, -KEEP))) {
      const row = {
        load: r.load, fitness: r.fitness, fatigue: r.fatigue, form: r.form, state: r.state,
        ...(r.learning ? { learning: true } : {}),
        sessions: (c.byDay[r.date] || []).map((s) => ({ id: s.id, load: s.load, ...(s.soft ? { soft: true } : {}) })),
        ...(c.week && r.date >= mondayOf(t) ? { week: { load: c.week.load, low: c.week.low, high: c.week.high, place: c.week.place } } : {}),
      };
      const { at: _a, ...have } = store.get(`fitness/${r.date}`) || {};
      if (JSON.stringify(have) !== JSON.stringify(row)) store.set(`fitness/${r.date}`, { ...row, at: new Date().toISOString() });
    }
  }

  /** The week's load as a dot on a quiet band; the shaded part is the middle half of the last 12 weeks. */
  function band(w) {
    if (w.low == null) return "";
    const top = Math.max(w.high * 1.6, w.load * 1.1, 1);
    const x = (v) => Math.max(1.5, Math.min(98.5, (v / top) * 100)).toFixed(1);
    return `<svg class="eband" viewBox="0 0 100 14" preserveAspectRatio="none" role="img" aria-label="This week ${w.load}, usual ${w.low} to ${w.high}">
      <rect class="track" x="0" y="5" width="100" height="4" rx="2"/>
      <rect class="usual" x="${x(w.low)}" y="3" width="${(x(w.high) - x(w.low)).toFixed(1)}" height="8" rx="3"/>
      </svg><span class="edot" style="left:${x(w.load)}%"></span>`;
  }

  function effortLine(w) {
    if (!w) return "";
    const words = F.EFFORT_WORDS[w.place];
    const tag = w.place === "sofar" || !w.inProgress || w.place === "learning" ? words : `${words}, so far`;
    return `<div class="effort"><div class="wline"><span class="label">Effort this week</span> <span>${esc(tag)}</span>${w.light && w.place !== "light" ? ` <span class="muted">(a light week)</span>` : ""}</div>
      ${w.low != null ? `<div class="ebar">${band(w)}</div><p class="muted">The shaded part is your usual: the middle half of the last 12 weeks.</p>` : ""}</div>`;
  }

  function render() {
    const el = $("today-fresh");
    if (!el) return;
    const c = compute();
    keepRows(c);
    if (!c.now) {
      el.innerHTML = `<div class="head"><h2>Freshness</h2></div>
        <p class="muted">Once a few sessions have come in from Peloton or the watch, one word for the day lands here: Fresh, Building or Rest earned.</p>
        <div class="row"><button class="btn quiet" type="button" data-fx="open">How it works</button></div>`;
      return;
    }
    const w = F.WORDS[c.now.state];
    el.innerHTML = `<div class="head"><h2>Freshness</h2><button class="linkbtn" type="button" data-fx="open">12 weeks</button></div>
      <div class="fbig">${esc(w.word)}</div>
      <p class="voice">${esc(w.line)}</p>
      ${c.now.learning ? `<p class="muted">Still learning your usual: the averages settle after about six weeks of history.</p>` : ""}
      ${effortLine(c.week)}`;
  }

  // ---------- the sheet: 12 weeks, recent sessions, maximum heart rate, history ----------
  function chart(rows) {
    const rs = rows.slice(-84);
    if (rs.length < 2) return `<p class="muted">The chart starts once there are a few days to draw.</p>`;
    const W = 600, H = 150, P = 4;
    const top = Math.max(1, ...rs.map((r) => Math.max(r.fitness, r.fatigue, r.load / 2)));
    const x = (i) => P + (i * (W - 2 * P)) / (rs.length - 1);
    const y = (v) => H - 18 - (Math.min(v, top) / top) * (H - 30);
    const line = (k) => rs.map((r, i) => `${x(i).toFixed(1)},${y(r[k]).toFixed(1)}`).join(" ");
    const bw = Math.max(1.5, (W - 2 * P) / rs.length - 1.5);
    const months = rs.map((r, i) => (r.date.endsWith("-01") || i === 0) ? `<text class="axis" x="${x(i).toFixed(1)}" y="${H - 3}">${parse(r.date).toLocaleDateString("en-GB", { month: "short" })}</text>` : "").join("");
    return `<svg class="fchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Fitness and fatigue over twelve weeks">
      ${rs.map((r, i) => r.load ? `<rect class="lbar" x="${(x(i) - bw / 2).toFixed(1)}" y="${y(r.load / 2).toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - 18 - y(r.load / 2)).toFixed(1)}"/>` : "").join("")}
      <polyline class="fat" points="${line("fatigue")}"/><polyline class="fit" points="${line("fitness")}"/>${months}</svg>
      <div class="skey"><span><i class="k-fit"></i>Fitness (about 6 weeks)</span><span><i class="k-fat"></i>Fatigue (about a week)</span><span><i class="k-load"></i>Each day's sessions</span></div>`;
  }

  const status = () => store.get("health-sync/last")?.google || {};
  async function call(fn, body) {
    const { data, error } = await supabase.functions.invoke(fn, { body });
    if (error) { let m = error.message; try { m = (await error.context.json()).error || m; } catch { /* plain */ } throw new Error(m); }
    if (data?.error) throw new Error(data.error);
    return data;
  }
  function setFitness(patch) {
    const s = store.get("settings") || {};
    store.set("settings", { ...s, fitness: { ...(s.fitness || {}), ...patch } });
  }

  /** The one-off history pull: about 90 days from Peloton and the watch, a fortnight at a time. */
  async function backfill() {
    const say = (m) => { busy = m; sheet(); };
    try {
      say("Asking Peloton for 90 days…");
      for (let i = 0; i < 6; i++) { const r = await call("peloton", { action: "sync", days: 90 }); if (!r.more) break; say(`Peloton: ${i + 2}…`); }
      let end = addDays(today(), 1);
      for (let i = 0; i < 6; i++) {
        say(`Asking the watch: ${i * 15}–${i * 15 + 15} days back…`);
        await call("google-health", { a: "pull", days: 15, end });
        end = addDays(end, -15);
      }
      setFitness({ backfilledAt: new Date().toISOString() });
      await store.sync();
      busy = "";
      toast("90 days brought in.");
    } catch (e) { say(`Stopped: ${e.message}`); return; }
    sheet();
  }
  /** A Strava archive zip, read on this device: totals, heart rate and route fingerprints into strava/<year>. */
  async function importStrava(file) {
    const say = (m) => { busy = m; sheet(); };
    try {
      const { importArchive } = await import("./strava-import.js");
      const existing = Object.fromEntries(store.list("strava/").map((r) => [r.key.slice(7), r.value]));
      const { years, summary } = await importArchive(file, { existing, onStep: say });
      if (!summary.activities) throw new Error("No activities in that archive.");
      const at = new Date().toISOString();
      for (const [y, activities] of Object.entries(years)) store.set(`strava/${y}`, { activities, at });
      setFitness({ strava: { at, ...summary } });
      await store.sync();
      busy = "";
      toast(`${summary.activities} Strava activities brought in.`);
    } catch (e) { say(`Stopped: ${e.message}`); return; }
    sheet();
  }
  async function reconnect() {
    busy = "Opening Google…"; sheet();
    try { location.href = (await call("google-health", { a: "start" })).url; } catch (e) { busy = e.message; sheet(); }
  }

  function sheet() {
    const c = compute();
    const s = settings();
    const recent = Object.entries(c.byDay).filter(([d]) => d > addDays(today(), -7)).sort(([a], [b]) => b.localeCompare(a));
    const routesNeed = /location/i.test(status().parts?.routes || "");
    openSheet(`<div class="head"><h2>Freshness</h2><button class="btn quiet" type="button" data-fx="close">Done</button></div>
      ${chart(c.rows)}
      <p class="muted">Each session gets a load from its heart rate: minutes in each zone, the harder zones counting more. The long average is fitness, the short one fatigue. When fatigue sits well above fitness, rest has been earned; when it dips below, you're fresh.</p>
      <h3 class="sh">Last seven days</h3>
      ${recent.length ? `<table class="w7"><tbody>${recent.flatMap(([d, ss]) => ss.map((x, i) => `<tr><th>${i ? "" : esc(dlong(d))}</th><td style="text-align:left">${esc(x.name || x.kind)}</td><td>${x.minutes ?? ""}<small> min</small></td><td>${x.soft ? `<span class="approx" title="No heart rate: estimated from minutes">≈</span>` : ""}${x.load}</td></tr>`)).join("")}</tbody></table>`
        : `<p class="muted">Nothing in the last seven days.</p>`}
      <h3 class="sh">Maximum heart rate</h3>
      <form class="row" id="maxHrForm"><span class="muted">${c.maxHr ? `${c.maxHr} bpm, ${c.maxOwn ? "your own figure" : "the highest seen in six months"}.` : "Not known yet."}</span>
        <input name="max" type="number" min="120" max="230" inputmode="numeric" placeholder="Your own" value="${s.maxHr || ""}" style="width:96px">
        <button class="btn quiet" type="submit">Save</button></form>
      <h3 class="sh">History</h3>
      ${s.backfilledAt ? `<p class="muted">Brought in 90 days on ${esc(dlong(s.backfilledAt.slice(0, 10)))}.</p>` : `<p class="muted">The averages need about six weeks behind them. Bring in 90 days from Peloton and the watch once, and the word is right from today.</p>`}
      <div class="row"><button class="btn ${s.backfilledAt ? "quiet" : "solid"}" type="button" data-fx="backfill"${busy ? " disabled" : ""}>Bring in 90 days</button>
      ${routesNeed ? `<button class="btn quiet" type="button" data-fx="reconnect">Reconnect for routes</button>` : ""}</div>
      ${routesNeed ? `<p class="muted">Repeats of a walk, run or ride need Google's location permission: one more sign-in. Only a fingerprint of each route is kept, never the map.</p>` : ""}
      <h3 class="sh">Strava archive</h3>
      ${s.strava ? `<p class="muted">${s.strava.activities} activities${s.strava.span ? `, ${esc(s.strava.span[0] === s.strava.span[1] ? s.strava.span[0] : s.strava.span.join(" to "))}` : ""}, brought in ${esc(dlong(s.strava.at.slice(0, 10)))}: ${s.strava.withHr} with heart rate, ${s.strava.routes} routes${s.strava.unread ? ` (${s.strava.unread} files couldn't be read)` : ""}.${s.strava.fit ? ` ${s.strava.fit} were FIT files, which can be read now: choose the zip again to add their routes and heart rate. Nothing is counted twice.` : ""}</p>`
        : `<p class="muted">Strava's archive holds every activity you've recorded there. Request it from Strava (Settings, My Account, Download or Delete Your Account), then choose the zip here. It's read on this phone; only the totals, heart rate and a fingerprint of each route are kept, never the map.</p>`}
      <div class="row"><label class="btn quiet"${busy ? ` aria-disabled="true"` : ""}>Choose the zip<input type="file" accept=".zip,application/zip" id="stravaZip" hidden${busy ? " disabled" : ""}></label></div>
      ${busy ? `<p class="muted">${esc(busy)}</p>` : ""}`);
    const panel = document.getElementById("panel");
    panel.querySelector("#maxHrForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const v = Number(new FormData(e.target).get("max"));
      setFitness({ maxHr: v >= 120 && v <= 230 ? v : null });
      sheet();
    });
    panel.querySelector("#stravaZip").addEventListener("change", (e) => { const f = e.target.files?.[0]; if (f) importStrava(f); });
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-fx]");
    if (!b) return;
    const a = b.dataset.fx;
    if (a === "open") sheet();
    else if (a === "close") closeSheet();
    else if (a === "backfill") backfill();
    else if (a === "reconnect") reconnect();
  });

  return { render, byDay: () => compute().byDay };
}
