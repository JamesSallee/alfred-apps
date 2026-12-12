// The Training Room's "Your year in training" card (Today tab, December to mid-January): the year's sessions,
// minutes, kinds, distance walked, classes taken again and goals reached, with a quiet bar per month. Maths in
// year-core.js. Reads training workouts/* and goals/*, and the sessions the freshness card counts; writes nothing.
import { esc } from "./ui.js";
import { today } from "./dates.js";
import { yearSummary, yearToShow } from "./year-core.js";

const n0 = (x) => Math.round(Number(x) || 0).toLocaleString("en-GB");
const mi = (m) => n0(m / 1609.344);
const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

export function yearRoom({ store, $, byDay }) {
  function render() {
    const el = $("today-year");
    if (!el) return;
    const year = yearToShow(today());
    const days = year ? byDay() : {};
    const s = year && yearSummary({ year, byDay: days,
      classes: store.list("workouts/").map((x) => x.value),
      goals: store.list("goals/").map((x) => x.value) });
    if (!s || !s.sessions) { el.hidden = true; return; }
    el.hidden = false;
    const first = Object.keys(days).filter((d) => d.startsWith(String(year)) && days[d]?.length).sort()[0];
    const from = first && first > `${year}-01-31` ? new Date(first + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "long" }) : null;
    const top = Math.max(1, ...s.months);
    const kinds = [["strength", "strength"], ["cardio", "cardio"], ["yoga", "yoga or stretch"], ["walk", "walks"], ["other", "other"]]
      .filter(([k]) => s.kinds[k]).map(([k, l]) => `${n0(s.kinds[k])} ${l}`).join(" · ");
    el.innerHTML = `<div class="head"><h2>Your year in training</h2><span class="muted">${year}</span></div>
      <div class="fbig">${n0(s.sessions)} <small>sessions on ${n0(s.days)} days</small></div>
      <p class="wline"><span class="label">Minutes</span> ${n0(s.minutes)}</p>
      <p class="wline"><span class="label">Kinds</span> ${esc(kinds)}</p>
      ${s.walkM ? `<p class="wline"><span class="label">Walked</span> ${mi(s.walkM)} miles</p>` : ""}
      ${s.repeats ? `<p class="wline"><span class="label">Classes taken again</span> ${n0(s.repeats)}</p>` : ""}
      ${s.goals.length ? `<p class="wline"><span class="label">Goals reached</span> ${esc(s.goals.join(", "))}</p>` : ""}
      <div class="ymonths" role="img" aria-label="Minutes each month">${s.months.map((m, i) =>
        `<span class="ym"><b style="height:${Math.round((m / top) * 100)}%"></b><i>${MONTHS[i]}</i></span>`).join("")}</div>
      <p class="voice">A year of turning up. Noted, with quiet approval.</p>
      ${from ? `<p class="muted">Counting from ${esc(from)}, where the room's records begin.</p>` : ""}`;
  }
  return { render };
}
