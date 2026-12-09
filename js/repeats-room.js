// The Training Room's Repeats tab: the same effort compared over time. Peloton classes taken again, and walks, runs
// and rides outdoors over a route seen before. Maths in repeats-core.js. Reads training workouts/*, body/*, strava/*
// (an imported Strava archive) and routes/*; writes only training routes/* (a repeat route's fingerprint and the
// name James gives it). Nothing here is ranked: no best, no fastest.
import { esc } from "./ui.js";
import { KIND } from "./rooms.js";
import * as P from "./repeats-core.js";

const dshort = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" });
const KIND_WORD = { walk: "Walk", cardio: "Run or ride", strength: "Strength", yoga: "Yoga" };

export function repeatsRoom({ store, $, openSheet, closeSheet, toast }) {
  const known = () => store.list("routes/").map(({ key, value }) => ({ id: key.slice(7), ...value }));
  const outdoor = () => P.withStrava(
    store.list("body/").flatMap((r) => (r.value?.workouts || []).filter((w) => w?.fp && w.distanceM && !w.peloton)),
    store.list("strava/").flatMap((r) => r.value?.activities || []));

  /** Keep a routes/* row for each repeat: its fingerprint (never coordinates), how often, when first seen. */
  function keep(routes) {
    for (const r of routes) {
      const have = store.get(`routes/${r.id}`) || {};
      const row = { ...(have.name ? { name: have.name } : {}), kind: r.kind, distanceM: r.distanceM, fingerprint: r.fingerprint, firstAt: r.firstAt, count: r.sessions.length };
      if (JSON.stringify(have) !== JSON.stringify(row)) store.set(`routes/${r.id}`, row);
    }
  }

  function routeBlock(r) {
    const cmp = P.hrAtPace(r.sessions);
    const title = r.name || `${KIND_WORD[r.kind] || "Route"}, about ${P.miles(r.distanceM)}${r.fingerprint?.loop ? ", a loop" : ""}`;
    return `<section class="rep">
      <div class="head"><h3>${esc(title)}</h3><button class="linkbtn" type="button" data-rname="${esc(r.id)}">${r.name ? "Rename" : "Name it"}</button></div>
      <table class="w7"><thead><tr><th>Date</th><th>Time</th><th>Distance</th><th>Pace</th><th>Heart</th></tr></thead><tbody>${
        r.sessions.slice().reverse().map((s) => `<tr><th>${esc(dshort(s.start))}</th><td>${s.minutes ?? ""}<small> min</small></td><td>${P.miles(s.distanceM)}</td><td>${esc(P.paceMi(s.paceSPerKm))}</td><td>${s.hrAvg ? `${s.hrAvg}<small> bpm</small>` : `<span class="muted">·</span>`}</td></tr>`).join("")}
      </tbody></table>
      ${cmp ? `<p class="voice">${cmp.diff === 0 ? `At about the same pace as on ${esc(dshort(cmp.then.start))}, the same heart rate.`
        : `At about the same pace as on ${esc(dshort(cmp.then.start))}, your heart rate was ${Math.abs(cmp.diff)} bpm ${cmp.diff < 0 ? "lower" : "higher"}.`}</p>`
        : r.kind === "walk" ? `<p class="muted">A slower walk is just a slower walk. Heart rate is only compared at about the same pace.</p>` : ""}
    </section>`;
  }

  function classBlock(c) {
    const ride = c.attempts.some((w) => w.ride);
    return `<section class="rep">
      <div class="head"><h3>${esc(c.title)}</h3><span class="muted">${c.attempts.length} times</span></div>
      <table class="w7"><thead><tr><th>Date</th>${ride ? "<th>Output</th><th>Watts</th>" : "<th>Minutes</th>"}<th>Heart</th></tr></thead><tbody>${
        c.attempts.slice().reverse().map((w) => `<tr><th>${esc(dshort(w.start))}</th>${ride
          ? `<td>${w.ride?.kj ?? "·"}<small> kJ</small></td><td>${w.ride?.avg_watts ?? "·"}</td>`
          : `<td>${w.minutes ?? "·"}</td>`}<td>${w.hr?.avg ? `${w.hr.avg}<small> bpm</small>` : `<span class="muted">·</span>`}</td></tr>`).join("")}
      </tbody></table></section>`;
  }

  function render() {
    const el = $("tab-repeats");
    if (!el) return;
    const routes = P.groupRoutes(outdoor(), known());
    keep(routes);
    const classes = P.classRepeats(store.list("workouts/").map((x) => x.value).filter((w) => w?.start && (KIND(w.discipline) !== "cardio" || w.ride)));
    el.innerHTML = `<h2>Repeats</h2>
      <p class="muted">The same effort, compared with itself. Never ranked.</p>
      <h3 class="sh">Routes</h3>
      ${routes.length ? routes.sort((a, b) => b.sessions.at(-1).start.localeCompare(a.sessions.at(-1).start)).map(routeBlock).join("")
        : `<p class="empty">A walk, run or ride outdoors over the same route twice shows up here. Only a fingerprint of each route is kept, never the map.</p>`}
      <h3 class="sh">Classes taken again</h3>
      ${classes.length ? classes.map(classBlock).join("") : `<p class="empty">Take a Peloton class a second time and the two line up here.</p>`}`;
  }

  function rename(id) {
    const r = store.get(`routes/${id}`) || {};
    openSheet(`<div class="head"><h2>Name this route</h2><button class="btn quiet" type="button" data-rs="close">Cancel</button></div>
      <form class="row" id="routeForm"><input name="name" maxlength="40" placeholder="The usual loop" value="${esc(r.name || "")}" style="flex:1">
      <button class="btn solid" type="submit">Save</button></form>
      <p class="muted">A name of your own, so it reads as yours rather than as a distance.</p>`);
    document.getElementById("routeForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = new FormData(e.target).get("name").trim();
      const next = { ...(store.get(`routes/${id}`) || {}) };
      if (name) next.name = name; else delete next.name;
      store.set(`routes/${id}`, next);
      closeSheet();
      toast(name ? "Named." : "Name cleared.");
    });
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-rname],[data-rs]");
    if (!b) return;
    if (b.dataset.rname) rename(b.dataset.rname);
    else closeSheet();
  });

  return { render };
}
