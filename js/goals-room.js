// The Training Room's goals card (Today tab): monthly or yearly targets James sets, a calm bar each, and the reward
// chosen with the goal (a bonus in the Ledger's week, a prize on its Store shelf, both or none). Maths in
// goals-core.js. Reads training goals/* and the sessions the freshness card counts, plus the Ledger's weeks/*
// (light weeks) and store/* (things to pick as a prize); writes only training goals/*.
import { esc } from "./ui.js";
import { today, addDays, parse } from "./dates.js";
import { openStore } from "./sync.js";
import * as G from "./goals-core.js";

const MI = 1609.344;
const ymFirst = (d) => `${d.slice(0, 7)}-01`;
const nextMonth = (d) => { const [y, m] = d.split("-").map(Number); return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`; };
const fmtUsd = (n) => "$" + (Number(n) || 0).toFixed(Number(n) % 1 ? 2 : 0);
const KIND_WORD = { "": "Any kind", strength: "Strength", cardio: "Cardio", yoga: "Yoga or stretch", walk: "Walks" };

export function goalsRoom({ store, $, openSheet, closeSheet, toast, byDay }) {
  const ledger = openStore("ledger");
  const goals = () => store.list("goals/").map(({ key, value }) => ({ id: key.slice(6), ...value })).filter((g) => g.start && g.target);
  const lightWeeks = () => new Set(ledger.list("weeks/").filter((r) => r.value?.light).map((r) => r.key.slice(6)));
  const things = () => ledger.list("store/").map(({ key, value }) => ({ id: key.slice(6), ...value })).filter((x) => x.kind !== "time" && x.name);

  /** Keep each goal's progress, reached and closed marks in step (the Ledger reads them). Only changes are written. */
  function keep(list, days, light, t) {
    for (const g of list) {
      const p = G.progressOf({ goal: g, byDay: days, lightWeeks: light, today: t });
      const progress = { value: Math.round(p.value), target: p.target, trimmed: p.trimmed, pace: p.pace, left: p.left };
      const next = { ...g };
      delete next.id;
      next.progress = progress;
      if (p.reachedDay && !g.reached) next.reached = { at: new Date().toISOString(), day: p.reachedDay, value: progress.value, target: p.target };
      if (t > p.last && !g.closed) next.closed = true;
      const { id: _i, ...was } = g;
      if (JSON.stringify(was) !== JSON.stringify(next)) store.set(`goals/${g.id}`, next);
    }
  }

  const rewardChips = (g) => {
    const out = [];
    if (g.reward?.points) out.push(`+${g.reward.points} in the Ledger`);
    if (g.reward?.storeId) { const it = things().find((x) => x.id === g.reward.storeId); if (it) out.push(`Prize: ${it.name}`); }
    return out.length ? `<span class="muted">${out.map(esc).join(" · ")}</span>` : "";
  };

  function render() {
    const el = $("today-goals");
    if (!el) return;
    const t = today(), list = goals(), days = byDay(), light = lightWeeks();
    keep(list, days, light, t);
    const open = list.filter((g) => g.active !== false && !g.closed).sort((a, b) => a.start.localeCompare(b.start));
    const closed = list.filter((g) => g.closed && G.periodOf(g).last >= addDays(t, -45));
    const row = (g) => {
      const p = G.progressOf({ goal: g, byDay: days, lightWeeks: light, today: t });
      const pct = p.target ? Math.min(100, (p.value / p.target) * 100) : 0;
      return `<button class="goalrow" type="button" data-goal="${esc(g.id)}">
        <span class="gname">${esc(g.name)}</span>
        <span class="gbar"><i style="width:${pct.toFixed(1)}%"></i></span>
        <span class="muted">${esc(G.paceLine(g, p))}${p.trimmed ? ` <span title="Light weeks trim the target">(${G.amount(g, p.trimmed)} off for a light week)</span>` : ""}</span>
        ${rewardChips(g)}</button>`;
    };
    el.innerHTML = `<div class="head"><h2>Goals</h2><button class="btn quiet" type="button" data-goal="new">Set a goal</button></div>
      ${open.length ? open.map(row).join("") : `<p class="muted">A month or a year of minutes, distance or sessions. It can pay a bonus into the Ledger, or hold a prize on the Store shelf. A goal that isn't reached closes quietly.</p>`}
      ${closed.length ? `<div class="gclosed">${closed.map((g) => { const p = G.progressOf({ goal: g, byDay: days, lightWeeks: light, today: t });
        return `<p class="wline"><span>${esc(g.name)}</span> <span class="muted">${esc(G.paceLine(g, p))}</span></p>`; }).join("")}</div>` : ""}`;
  }

  // ---------- the sheet ----------
  function form(g) {
    const t = today();
    const starts = [
      ["month", ymFirst(t), `This month (${parse(t).toLocaleDateString("en-GB", { month: "long" })})`],
      ["month", nextMonth(t), `Next month (${parse(nextMonth(t)).toLocaleDateString("en-GB", { month: "long" })})`],
      ["year", `${t.slice(0, 4)}-01-01`, `This year (${t.slice(0, 4)})`],
      ["year", `${Number(t.slice(0, 4)) + 1}-01-01`, `Next year (${Number(t.slice(0, 4)) + 1})`],
    ];
    const cur = g ? `${g.period}|${g.start}` : starts[0].slice(0, 2).join("|");
    if (g && !starts.some(([p, s]) => `${p}|${s}` === cur)) starts.unshift([g.period, g.start, G.autoName(g)]);
    const measure = g?.measure || "sessions";
    const target = g ? (measure === "distance" ? Math.round((g.target / MI) * 10) / 10 : g.target) : "";
    const pts = g ? (g.reward?.points ?? 0) : G.DEFAULT_BONUS.month;
    openSheet(`<div class="head"><h2>${g ? "Change the goal" : "Set a goal"}</h2><button class="btn quiet" type="button" data-gs="close">Cancel</button></div>
      <form id="goalForm" class="qgrid">
        <label class="wide">When<select name="when">${starts.map(([p, s, l]) => `<option value="${p}|${s}"${`${p}|${s}` === cur ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
        <label>Count<select name="measure">${["sessions", "minutes", "distance"].map((m) => `<option value="${m}"${m === measure ? " selected" : ""}>${m === "distance" ? "Distance (miles)" : m[0].toUpperCase() + m.slice(1)}</option>`).join("")}</select></label>
        <label>Of<select name="kind">${Object.entries(KIND_WORD).map(([k, l]) => `<option value="${k}"${(g?.kind || "") === k ? " selected" : ""}>${l}</option>`).join("")}</select></label>
        <label>Target<input name="target" type="number" min="0.1" step="any" inputmode="decimal" required value="${target}"></label>
        <label data-only="sessions">Full session from (min)<input name="minMinutes" type="number" min="1" step="1" inputmode="numeric" value="${g?.minMinutes ?? G.DEFAULT_MIN_MINUTES}"></label>
        <label class="wide">Name<input name="name" maxlength="50" placeholder="Leave blank for a plain name" value="${esc(g?.name || "")}"></label>
        <label>Ledger bonus (points)<input name="points" type="number" min="0" max="400" step="5" inputmode="numeric" value="${pts}"></label>
        <label>Prize on the Store shelf<select name="prize"><option value="">None</option>${things().map((x) => `<option value="${esc(x.id)}"${g?.reward?.storeId === x.id ? " selected" : ""}>${esc(x.name)} (${fmtUsd(x.price)})</option>`).join("")}</select></label>
        <p class="muted wide">The bonus sits inside the weekly cap like any other. A prize can't be bought until the goal is reached, then skips the 48-hour wait. Missing a goal costs nothing, and the prize goes back on the shelf as it was.</p>
        <div class="row wide"><button class="btn solid" type="submit">${g ? "Save" : "Set it"}</button>
        ${g ? `<button class="btn quiet" type="button" data-gs="remove" data-id="${esc(g.id)}">Remove the goal</button>` : ""}</div>
      </form>`);
    const f = document.getElementById("goalForm");
    const sync = () => {
      const m = f.measure.value;
      f.querySelectorAll("[data-only]").forEach((x) => { x.hidden = x.dataset.only !== m; });
    };
    f.measure.addEventListener("change", sync);
    f.when.addEventListener("change", () => {
      if (g) return;
      const per = f.when.value.split("|")[0];
      if (String(f.points.value) === String(G.DEFAULT_BONUS[per === "year" ? "month" : "year"])) f.points.value = G.DEFAULT_BONUS[per];
    });
    sync();
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const [period, start] = f.when.value.split("|");
      const m = f.measure.value, raw = Number(f.target.value);
      if (!(raw > 0)) return;
      const goal = {
        ...(g ? (({ id: _i, ...rest }) => rest)(g) : { created: new Date().toISOString(), active: true }),
        period, start, measure: m, target: m === "distance" ? Math.round(raw * MI) : Math.round(raw),
      };
      if (f.kind.value) goal.kind = f.kind.value; else delete goal.kind;
      if (m === "sessions") goal.minMinutes = Math.max(1, Number(f.minMinutes.value) || G.DEFAULT_MIN_MINUTES); else delete goal.minMinutes;
      const reward = {};
      if (Number(f.points.value) > 0) reward.points = Math.round(Number(f.points.value));
      if (f.prize.value) reward.storeId = f.prize.value;
      if (Object.keys(reward).length) goal.reward = reward; else delete goal.reward;
      goal.name = f.name.value.trim() || G.autoName(goal);
      // A changed target or period is a new start: an old reached or closed mark no longer applies.
      if (g && (g.target !== goal.target || g.start !== goal.start || g.measure !== goal.measure || g.kind !== goal.kind)) {
        delete goal.reached; delete goal.closed; delete goal.progress;
      }
      store.set(`goals/${g?.id || `g${Date.now().toString(36)}`}`, goal);
      closeSheet();
      toast(g ? "Goal changed." : "Goal set.");
    });
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-goal],[data-gs]");
    if (!b) return;
    if (b.dataset.goal === "new") form(null);
    else if (b.dataset.goal) form(goals().find((x) => x.id === b.dataset.goal));
    else if (b.dataset.gs === "close") closeSheet();
    else if (b.dataset.gs === "remove") { store.remove(`goals/${b.dataset.id}`); closeSheet(); toast("Goal removed."); }
  });
  ledger.subscribe(() => render());

  return { render };
}
