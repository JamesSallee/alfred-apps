// The Training Room's watch parts: last night and calories out on Today, the Sleep tab, seven days side by side,
// and watch workouts in the Log. Maths in sleep-core.js. Reads training `body/*`, `food/*`, `settings` and
// `health-sync/last`; writes nothing (the `google-health` function writes `body/*`).
import { esc } from "./ui.js";
import { today, addDays, parse } from "./dates.js";
import { supabase } from "./sync.js";
import * as S from "./sleep-core.js";
import { dayTotals, targetsOn } from "./food-core.js";

const n0 = (x) => Math.round(Number(x) || 0).toLocaleString("en-GB");
const clock = (iso) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const when = (iso) => new Date(iso).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" });
const dname = (d) => parse(d).toLocaleDateString("en-GB", { weekday: "short" });
const dlong = (d) => parse(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const STAGES = [["deep", "Deep"], ["rem", "REM"], ["light", "Light"], ["awake", "Awake"]];

export function sleepRoom({ store, $, workoutsOn }) {
  let busy = "";
  const status = () => store.get("health-sync/last")?.google || {};
  const body = (d) => store.get(`body/${d}`);
  const foodKcal = (d) => { const es = store.get(`food/${d}`)?.entries || []; return es.length ? dayTotals(es).kcal : null; };

  async function call(a, extra = {}) {
    const { data, error } = await supabase.functions.invoke("google-health", { body: { a, ...extra } });
    if (error) { let m = error.message; try { m = (await error.context.json()).error || m; } catch { /* plain */ } throw new Error(m); }
    if (data?.error) throw new Error(data.error);
    return data;
  }
  async function connect() {
    busy = "Opening Google…"; render();
    try { location.href = (await call("start")).url; } catch (e) { busy = e.message; render(); }
  }
  async function pullNow() {
    busy = "Asking the watch…"; render();
    try {
      const r = await call("pull", { days: 7 }); await store.sync();
      busy = r.failed?.length ? `Brought in ${r.days} days; ${r.failed.join(", ")} didn't come back.` : r.days ? `Brought in ${r.days} days.` : "Nothing new.";
    } catch (e) { busy = e.message; }
    render();
  }

  /** One night as a single bar, stages in order of depth. Quiet colours, nothing for "too little". */
  const stageBar = (st) => {
    const tot = STAGES.reduce((a, [k]) => a + (st?.[k] || 0), 0);
    if (!tot) return "";
    return `<div class="sbar" role="img" aria-label="${STAGES.filter(([k]) => st[k]).map(([k, l]) => `${l} ${S.hm(st[k])}`).join(", ")}">${
      STAGES.filter(([k]) => st[k]).map(([k]) => `<span class="s-${k}" style="flex:${st[k]}"></span>`).join("")}</div>
      <div class="skey">${STAGES.filter(([k]) => st[k]).map(([k, l]) => `<span><i class="s-${k}"></i>${l} ${S.hm(st[k])}</span>`).join("")}</div>`;
  };

  const connectRow = () => {
    const st = status();
    const msg = busy ? `<p class="muted">${esc(busy)}</p>`
      : st.error ? `<p class="muted">The watch didn't answer last time: ${esc(st.error)}</p>` : "";
    const reconnect = st.error && /invalid_grant|reconnect/i.test(st.error);
    return `<div class="row"><span class="muted">${st.ran_at ? `Watch checked ${esc(when(st.ran_at))}.` : ""}</span>${
      !st.connectedAt || reconnect ? `<button class="btn solid" type="button" data-g="connect">${st.connectedAt ? "Reconnect the watch" : "Connect the watch"}</button>`
      : `<button class="btn quiet" type="button" data-g="pull">Check now</button>`}</div>${msg}`;
  };

  // ---------- Today: last night and calories out ----------
  function renderToday() {
    const el = $("today-sleep");
    if (!el) return;
    const st = status();
    const t = today();
    const b = body(t) || {};
    const n = b.sleep;
    if (!st.connectedAt && !Object.keys(b).length) {
      el.innerHTML = `<div class="head"><h2>Sleep and calories out</h2></div>
        <p class="muted">Connect the watch and last night, the day's calories burned and steps land here, with a Sleep tab for the fortnight.</p>${connectRow()}`;
      return;
    }
    el.innerHTML = `<div class="head"><h2>Last night</h2>${n ? `<span class="muted">${esc(clock(n.start))} to ${esc(clock(n.end))}</span>` : ""}</div>
      ${n ? `<div class="fbig">${S.hm(n.asleepMin)} <small>asleep${n.awakeMin ? `, ${S.hm(n.awakeMin)} awake` : ""}</small></div>${stageBar(n.stages)}`
        : `<p class="muted">No night from the watch yet today. It usually arrives once the watch syncs after you wake.</p>`}
      <div class="head" style="margin-top:4px"><h2>Calories out</h2><span class="muted">so far today</span></div>
      ${b.kcalOut != null ? `<div class="fbig">${n0(b.kcalOut)} <small>kcal${b.activeKcal != null ? `, ${n0(b.activeKcal)} active` : ""}</small></div>` : `<p class="muted">Nothing from the watch yet today.</p>`}
      <p class="wline">${b.steps != null ? `<span class="label">Steps</span> ${n0(b.steps)}` : ""}${b.restingHr ? ` <span class="label">Resting heart</span> ${b.restingHr} bpm` : ""}</p>
      <p class="muted">The food target stays as you set it; calories out are for reading, never added back.</p>
      ${connectRow()}`;
  }

  // ---------- Today: seven days side by side ----------
  function renderWeek() {
    const el = $("today-week7");
    if (!el) return;
    const rows = S.weekRows({ get: (k) => store.get(k), today: today(), addDays, foodKcal, workoutsOn });
    if (!rows.some((r) => r.kcalIn != null || r.kcalOut != null || r.asleepMin != null)) { el.hidden = true; return; }
    el.hidden = false;
    const settings = store.get("settings")?.food;
    const dash = `<span class="muted">·</span>`;
    el.innerHTML = `<div class="head"><h2>Seven days</h2><span class="muted">in, out, sleep, workouts</span></div>
      <table class="w7"><thead><tr><th></th><th>Food in</th><th>Out</th><th>Sleep</th><th>Work&shy;outs</th></tr></thead><tbody>${
      rows.map((r) => { const tg = targetsOn(settings, r.date)?.kcal;
        return `<tr><th>${esc(dname(r.date))}</th><td>${r.kcalIn != null ? `${n0(r.kcalIn)}${tg ? `<small> / ${n0(tg)}</small>` : ""}` : dash}</td>
        <td>${r.kcalOut != null ? n0(r.kcalOut) : dash}</td><td>${r.asleepMin != null ? S.hm(r.asleepMin) : dash}</td><td>${r.workouts || dash}</td></tr>`; }).join("")}
      </tbody></table>`;
  }

  // ---------- Sleep tab: resting heart rate and HRV, quietly ----------
  /** One small line per measure: no colours, no score, no "good" or "bad". */
  function spark(s, unit, label) {
    if (!s) return "";
    const vals = s.points.filter((p) => p.v != null).map((p) => p.v);
    const lo = Math.min(...vals), hi = Math.max(...vals), span = Math.max(1, hi - lo);
    const W = 140, H = 28, step = W / (s.points.length - 1);
    const segs = []; let cur = [];
    s.points.forEach((p, i) => { if (p.v == null) { if (cur.length) segs.push(cur); cur = []; } else cur.push(`${(i * step).toFixed(1)},${(H - 3 - ((p.v - lo) / span) * (H - 6)).toFixed(1)}`); });
    if (cur.length) segs.push(cur);
    return `<div class="vrow"><span class="label">${label}</span><span class="vnum">${s.last} ${unit}</span>
      <svg class="vspark" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}, fourteen days, ${lo} to ${hi} ${unit}">${segs.map((g) => g.length > 1
        ? `<polyline points="${g.join(" ")}"/>` : `<circle cx="${g[0].split(",")[0]}" cy="${g[0].split(",")[1]}" r="1.8"/>`).join("")}</svg>
      <span class="muted">14-day average ${s.avg}</span></div>`;
  }
  function vitals() {
    const t = today(), get = (k) => store.get(k);
    const rhr = S.series(get, t, 14, addDays, "restingHr"), hrv = S.series(get, t, 14, addDays, "hrv");
    if (!rhr && !hrv) return "";
    return `<div class="vitals">${spark(rhr, "bpm", "Resting heart")}${spark(hrv, "ms", "HRV")}</div>`;
  }

  // ---------- Sleep tab ----------
  function strip(list) {
    const max = Math.max(540, ...list.map((x) => x.night?.asleepMin || 0));
    const W = 360, H = 120, bw = W / list.length;
    const bars = list.map((x, i) => {
      const n = x.night;
      const lbl = `<text x="${i * bw + bw / 2}" y="${H + 12}" text-anchor="middle">${esc(dname(x.date)[0])}</text>`;
      if (!n) return `<rect x="${i * bw + bw * 0.2}" y="${H - 2}" width="${bw * 0.6}" height="2" class="s-none"/>${lbl}`;
      let y = H;
      const segs = n.stages ? STAGES.filter(([k]) => k !== "awake" && n.stages[k]).map(([k]) => {
        const h = (n.stages[k] / max) * H; y -= h;
        return `<rect x="${i * bw + bw * 0.2}" y="${y}" width="${bw * 0.6}" height="${h}" class="s-${k}"/>`;
      }).join("") : (() => { const h = (n.asleepMin / max) * H; return `<rect x="${i * bw + bw * 0.2}" y="${H - h}" width="${bw * 0.6}" height="${h}" class="s-light"/>`; })();
      return `<g><title>${esc(dlong(x.date))}: ${S.hm(n.asleepMin)} asleep</title>${segs}</g>${lbl}`;
    }).join("");
    const lines = [360, 480].filter((m) => m <= max).map((m) => `<line x1="0" x2="${W}" y1="${H - (m / max) * H}" y2="${H - (m / max) * H}" class="gl"/>
      <text x="${W}" y="${H - (m / max) * H - 3}" text-anchor="end" class="gt">${m / 60}h</text>`).join("");
    return `<svg class="strip" viewBox="0 -4 ${W} ${H + 18}" role="img" aria-label="Fourteen nights of sleep">${lines}${bars}</svg>`;
  }

  function renderTab() {
    const el = $("tab-sleep");
    if (!el) return;
    const t = today();
    const list = S.nights((k) => store.get(k), t, 14, addDays);
    if (!list.some((x) => x.night)) {
      el.innerHTML = `<h2>Sleep</h2><p class="empty">${status().connectedAt ? "Connected. Nights appear here after the next pull." : "Nights from the watch appear here once it's connected."}</p>${connectRow()}`;
      return;
    }
    const thisWk = S.average(list.slice(7)), lastWk = S.average(list.slice(0, 7));
    const diff = thisWk && lastWk ? thisWk.asleepMin - lastWk.asleepMin : null;
    el.innerHTML = `<div class="head"><h2>Sleep</h2><span class="muted">fourteen nights</span></div>
      ${strip(list)}
      <div class="skey">${STAGES.filter(([k]) => k !== "awake").map(([k, l]) => `<span><i class="s-${k}"></i>${l}</span>`).join("")}</div>
      ${thisWk ? `<p class="wline"><span class="label">Last 7 nights</span> ${S.hm(thisWk.asleepMin)} a night <span class="muted">(${thisWk.nights} ${thisWk.nights === 1 ? "night" : "nights"} from the watch${
        diff != null && Math.abs(diff) >= 10 ? `; ${S.hm(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than the week before` : diff != null ? "; about the same as the week before" : ""})</span></p>` : ""}
      ${thisWk?.stages ? `<p class="wline muted">On average ${STAGES.filter(([k]) => k !== "awake").map(([k, l]) => `${k === "rem" ? l : l.toLowerCase()} ${S.hm(thisWk.stages[k])}`).join(", ")}.</p>` : ""}
      ${vitals()}
      <p class="muted">The watch starts the night when you fall asleep, not when you get into bed, so it never ticks "In bed by 11".</p>
      <ul class="list">${list.slice().reverse().filter((x) => x.night).map((x) => `<li><span class="txt"><span class="ttl">${esc(dlong(x.date))}</span>
        <span class="muted">${esc(clock(x.night.start))} to ${esc(clock(x.night.end))}${x.night.awakeMin ? ` · ${S.hm(x.night.awakeMin)} awake` : ""}</span></span>
        <span class="mv">${S.hm(x.night.asleepMin)}</span></li>`).join("")}</ul>
      ${connectRow()}`;
  }

  // ---------- Log: watch workouts that aren't Peloton ----------
  function logSection() {
    const ws = S.watchOnly(store.list("body/")).slice(0, 12);
    if (!ws.length) return "";
    return `<div class="head" style="margin-top:6px"><h2>From the watch</h2><span class="muted">not Peloton</span></div>
      <ul class="list">${ws.map((w) => `<li><span class="txt"><span class="ttl">${esc(w.name)}</span>
        <span class="muted">${esc(dlong(w.date))} · ${esc(clock(w.start))}${w.minutes ? ` · ${w.minutes} min` : ""}${w.kcal ? ` · ${n0(w.kcal)} kcal` : ""}</span></span>
        <span class="badge">watch</span></li>`).join("")}</ul>`;
  }

  function render() { renderToday(); renderWeek(); renderTab(); }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-g]");
    if (!b) return;
    if (b.dataset.g === "connect") connect(); else pullNow();
  });

  return { render, renderTab, logSection };
}
