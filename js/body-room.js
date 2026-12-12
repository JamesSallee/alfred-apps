// The Training Room's weight card (Today tab): the Withings scale's weigh-ins as a quiet trend, muscle mass beside it,
// and the real burn worked out from the food log and the trend. Maths in body-core.js. Reads training `weight/*`,
// `food/*` and `health-sync/last`; writes nothing (the `withings` function writes the weigh-ins).
import { esc } from "./ui.js";
import { today, addDays, parse } from "./dates.js";
import { supabase } from "./sync.js";
import * as B from "./body-core.js";
import { dayTotals } from "./food-core.js";

const n0 = (x) => Math.round(Number(x) || 0).toLocaleString("en-GB");
const lb = (kg) => `${B.toLb(kg).toFixed(1)} lb`;
const when = (iso) => new Date(iso).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" });

export function bodyRoom({ store, $, openSheet, closeSheet, toast }) {
  let busy = "";
  // How far back the chart looks: a per-device choice, so it lives in localStorage.
  const RANGES = [["60", "2 months"], ["182", "6 months"], ["365", "1 year"], ["all", "All"]];
  let range = (() => { try { return localStorage.getItem("alfred:training:wrange") || "60"; } catch { return "60"; } })();

  const weights = () => store.list("weight/").map((x) => ({ date: x.key.slice(7), ...x.value }));
  const kcalOutOn = (d) => store.get(`body/${d}`)?.kcalOut ?? null;
  const kcalOn = (d) => { const es = store.get(`food/${d}`)?.entries || []; return es.length ? dayTotals(es).kcal : null; };

  async function call(a) {
    const { data, error } = await supabase.functions.invoke("withings", { body: { a } });
    if (error) { let m = error.message; try { m = (await error.context.json()).error || m; } catch { /* plain */ } throw new Error(m); }
    if (data?.error) throw new Error(data.error);
    return data;
  }
  async function connect() {
    busy = "Opening Withings…"; render();
    try { location.href = (await call("start")).url; } catch (e) { busy = e.message; render(); }
  }
  async function pullNow() {
    busy = "Asking Withings…"; render();
    try { const r = await call("pull"); await store.sync(); busy = r.added ? `Brought in ${r.added} ${r.added === 1 ? "day" : "days"}.` : "Nothing new."; }
    catch (e) { busy = e.message; }
    render();
  }

  const goalKg = () => Number(store.get("settings")?.body?.goalKg) || null;
  /** James's own goal, in lb on screen and kg in the row. Clearing it takes the line and the pace away. */
  function goalSheet() {
    const g = goalKg();
    openSheet(`<div class="head"><h2>Goal weight</h2><button class="btn quiet" data-close type="button">Close</button></div>
      <p class="muted">Optional. With a goal, the card says roughly when the trend gets there at its current pace, and the chart shows a faint line. Nothing else changes: food targets stay as you set them.</p>
      <form class="row" id="goalForm"><input id="goalLb" type="number" step="0.5" inputmode="decimal" placeholder="lb" value="${g ? B.toLb(g) : ""}" aria-label="Goal weight in pounds" style="max-width:9em">
        <button class="btn solid" type="submit">Save</button>${g ? `<button class="btn quiet" type="button" id="goalClear">Clear the goal</button>` : ""}</form>`);
    const save = (kg) => { const s = store.get("settings") || {}; const body = { ...(s.body || {}) };
      if (kg) body.goalKg = Math.round(kg * 100) / 100; else delete body.goalKg;
      store.set("settings", { ...s, body }); closeSheet(); render(); };
    $("goalForm").addEventListener("submit", (e) => { e.preventDefault(); const v = parseFloat($("goalLb").value); if (v > 50 && v < 700) save(v / B.LB); });
    $("goalClear")?.addEventListener("click", () => { save(null); toast?.("Goal cleared."); });
  }
  /** "At this pace, around mid-March" and its plain cousins. Neutral words, no colour, no countdown. */
  function paceLine(series) {
    const g = goalKg();
    if (!g) return `<p class="wline"><span class="label">Goal</span> <span class="muted">none set.</span> <button class="linkbtn" type="button" data-w="goal">Set one</button></p>`;
    const p = B.goalPace({ series, goalKg: g, today: today(), addDays });
    const rate = p ? `${p.lbPerWeek < 0 ? "down" : "up"} ${Math.abs(p.lbPerWeek)} lb a week` : "";
    const words = !p ? "the pace shows after a few weeks of weigh-ins."
      : p.status === "reached" ? "you're there, give or take the day's water."
      : p.status === "on-pace" ? `at this pace (${rate}), around ${fuzzy(p.date)}.`
      : p.status === "far" ? `more than a year away at this pace (${rate}).`
      : "the trend isn't heading that way at the moment.";
    return `<p class="wline"><span class="label">Goal</span> ${lb(g)}: ${words} <button class="linkbtn" type="button" data-w="goal">Change</button></p>`;
  }
  /** "early March", "mid-March", "late March": a date that doesn't pretend to be exact. */
  const fuzzy = (d) => { const x = parse(d), day = x.getDate(); const m = x.toLocaleDateString("en-GB", { month: "long" });
    return `${day <= 10 ? "early" : day <= 20 ? "mid-" : "late"}${day <= 10 || day > 20 ? " " : ""}${m}${x.getFullYear() !== parse(today()).getFullYear() ? " " + x.getFullYear() : ""}`; };

  /** The chosen range: each weigh-in a small dot, the trend a line through them. A faint goal line only if James set one; no colour for up or down. */
  function chart(series) {
    const from = range === "all" ? "" : addDays(today(), -Number(range));
    const pts = series.filter((r) => r.date >= from);
    if (pts.length < 2) return "";
    const W = 360, H = 150, L = 34, R = 8, T = 10, Bm = 20;
    const ys = pts.flatMap((p) => [B.toLb(p.kg), B.toLb(p.trend)]);
    const gl = goalKg() ? B.toLb(goalKg()) : null;
    // The goal joins the scale only when it's near the data, so a far goal doesn't flatten the line.
    if (gl != null && gl > Math.min(...ys) - 8 && gl < Math.max(...ys) + 8) ys.push(gl);
    let y0 = Math.floor(Math.min(...ys) - 1), y1 = Math.ceil(Math.max(...ys) + 1);
    const t0 = parse(pts[0].date).getTime(), t1 = Math.max(parse(pts.at(-1).date).getTime(), t0 + 864e5);
    const sx = (d) => L + ((parse(d).getTime() - t0) / (t1 - t0)) * (W - L - R);
    const sy = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - Bm);
    const step = Math.max(1, Math.round((y1 - y0) / 3));
    const ticks = []; for (let v = y0; v <= y1; v += step) ticks.push(v);
    const long = parse(pts.at(-1).date) - parse(pts[0].date) > 300 * 864e5;
    const short = (d) => parse(d).toLocaleDateString("en-GB", long ? { month: "short", year: "numeric" } : { day: "numeric", month: "short" });
    const r = pts.length > 150 ? 1.6 : 3;
    return `<svg class="wchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weight trend">
      ${ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${sy(v)}" y2="${sy(v)}" class="grid"/><text x="${L - 6}" y="${sy(v) + 4}" text-anchor="end" class="axis">${v}</text>`).join("")}
      <text x="${L}" y="${H - 4}" class="axis">${short(pts[0].date)}</text><text x="${W - R}" y="${H - 4}" text-anchor="end" class="axis">${short(pts.at(-1).date)}</text>
      ${gl != null && gl >= y0 && gl <= y1 ? `<line x1="${L}" x2="${W - R}" y1="${sy(gl)}" y2="${sy(gl)}" class="wgoal"/><text x="${W - R}" y="${sy(gl) - 4}" text-anchor="end" class="axis">goal</text>` : ""}
      ${pts.map((p) => `<circle cx="${sx(p.date)}" cy="${sy(B.toLb(p.kg))}" r="${r}" class="wdot"><title>${short(p.date)}: ${lb(p.kg)}</title></circle>`).join("")}
      <polyline fill="none" stroke="var(--green)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"
        points="${pts.map((p) => `${sx(p.date)},${sy(B.toLb(p.trend))}`).join(" ")}"/></svg>`;
  }

  function render() {
    const el = $("today-weight");
    if (!el) return;
    const st = store.get("health-sync/last")?.withings || {};
    const series = B.trendSeries(weights());
    const status = busy ? `<p class="muted">${esc(busy)}</p>` : st.error ? `<p class="muted">Withings didn't answer last time: ${esc(st.error)}</p>` : "";
    if (!series.length) {
      el.innerHTML = `<div class="head"><h2>Weight</h2></div>
        <p class="muted">${st.connectedAt ? "Connected. The next weigh-in lands here within a minute or so." : "Connect the Withings scale and each morning's weigh-in lands here as a quiet trend, with muscle mass beside it."}</p>
        <div class="row">${st.connectedAt ? `<button class="btn quiet" type="button" data-w="pull">Check now</button>` : `<button class="btn solid" type="button" data-w="connect">Connect the scale</button>`}</div>${status}`;
      return;
    }
    const last = series.at(-1);
    const t = today();
    const trendNow = B.trendOn(series, t);
    const change = B.changeWords(series, t, 14, addDays);
    const musc = series.filter((r) => r.muscleKg > 0);
    const muscleThen = musc.filter((r) => r.date <= addDays(t, -14)).at(-1);
    const muscleNow = musc.at(-1);
    const burn = B.realBurn({ series, kcalOn, today: t, addDays });
    const watch = B.watchBurn({ kcalOutOn, today: t, addDays });
    el.innerHTML = `<div class="head"><h2>Weight</h2><span class="muted">trend</span></div>
      <div class="fbig">${lb(trendNow)}</div>
      <p class="muted">Last weigh-in ${lb(last.kg)}, ${esc(when(last.at || last.date))}${change ? `. The trend is ${esc(change)}.` : "."}</p>
      ${chart(series)}
      ${paceLine(series)}
      <div class="row wranges" role="group" aria-label="How far back">${RANGES.map(([v, l]) => `<button class="chip" type="button" data-wrange="${v}" aria-pressed="${v === range}">${l}</button>`).join("")}</div>
      ${muscleNow ? `<p class="wline"><span class="label">Muscle</span> ${lb(muscleNow.muscleKg)}${muscleThen ? `, ${(() => {
        const d = B.toLb(muscleNow.muscleKg) - B.toLb(muscleThen.muscleKg); const r = Math.round(Math.abs(d) * 10) / 10;
        return r < 0.3 ? "level over two weeks" : `${d < 0 ? "down" : "up"} ${r} lb over two weeks`; })()}` : ""}${muscleNow.fatPct ? ` · <span class="label">Body fat</span> ${muscleNow.fatPct}%` : ""}</p>` : ""}
      <p class="wline">${burn?.burn ? `<span class="label">Real burn</span> about ${n0(burn.burn)} kcal a day <span class="muted">(from ${burn.logged} logged days and the trend over the last three weeks)</span>`
        : `<span class="label">Real burn</span> <span class="muted">${burn ? `appears once 10 of the last ${burn.days} days have food logged (${burn.logged} so far).` : "appears after three weeks of weigh-ins and food."}</span>`}</p>
      ${watch ? `<p class="wline"><span class="label">Watch vs scale</span> ${burn?.burn
        ? `The watch says ${n0(watch.avg)} a day; your weight trend says ${n0(burn.burn)}.${Math.abs(watch.avg - burn.burn) >= 150 ? ` <span class="muted">${watch.avg > burn.burn ? "Watches often count high; the trend is the one to trust." : "The trend is the one to trust."}</span>` : ` <span class="muted">Close enough to agree.</span>`}`
        : `The watch says ${n0(watch.avg)} a day <span class="muted">(the trend's figure appears beside it once the real burn does)</span>`}</p>` : ""}
      <div class="row"><span class="muted">${st.ran_at ? `Withings checked ${esc(when(st.ran_at))}.` : ""}</span><button class="btn quiet" type="button" data-w="pull">Check now</button></div>${status}`;
  }

  document.addEventListener("click", (e) => {
    const rb = e.target.closest("[data-wrange]");
    if (rb) { range = rb.dataset.wrange; try { localStorage.setItem("alfred:training:wrange", range); } catch { /* fine */ } render(); return; }
    const b = e.target.closest("[data-w]");
    if (!b) return;
    if (b.dataset.w === "goal") goalSheet(); else if (b.dataset.w === "connect") connect(); else pullNow();
  });

  return { render };
}
