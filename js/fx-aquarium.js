// The day's progress as an aquarium (James, 28 Nov 2026; replaces the Growing Vine): a fish or a plant arrives for
// each habit or calendar job ticked, and a golden fish when everything's done. The tank itself is the Study Aquarium
// (js/vendor/study-aquarium.js, MIT, supplied by James); this wraps it for the Study:
//   • it takes the page's own colours, so it sits in the light, dark and night themes like everything else;
//   • the tank holds 25 at most, so a bigger day is scaled to fit (a full day still shows as full);
//   • a caption on the tall tank ("12 of 19 done"), and the weekday's tank changes at midnight;
//   • the fish swim gently (James asked for it), except while paused (the console's dim night clock).
//
//   import { mountAquarium } from "./js/fx-aquarium.js";
//   const tank = mountAquarium();            // { el, set, pause }; mountAquarium({ mini: true }) for the 46px strip
//   someContainer.prepend(tank.el);          // the element survives re-renders: move it, don't rebuild it
//   tank.set(3, 11);                         // 3 of 11 ticked

import { mount } from "./vendor/study-aquarium.js";

const MAX = 25;
const CSS = `
.fx-aquarium{position:relative;flex:none;border-radius:14px;overflow:hidden;
  --ag:var(--green);--ab:var(--brass);--ap:var(--paper);--ax:var(--bg)}
.fx-aquarium.mini{border-radius:10px}
.fx-aquarium>div{--ag:inherit;--ab:inherit;--ap:inherit;--ax:inherit}
.fx-aquarium .cap{position:absolute;left:14px;bottom:12px;font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;
  color:var(--green);background:color-mix(in srgb,var(--paper) 85%,transparent);padding:3px 8px;border-radius:999px;pointer-events:none}
.fx-aquarium.mini .cap{display:none}
.fx-aquarium .keep{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.fx-aquarium .keep .rare{animation:fx-rare 26s ease-in-out infinite alternate}
@keyframes fx-rare{from{transform:translateX(0)}to{transform:translateX(calc(-1 * var(--swim, 200px)))}}
@media (prefers-reduced-motion: reduce){.fx-aquarium .keep .rare{animation:none}}
`;
const weekday = () => (new Date().getDay() + 6) % 7; // Monday 0, as the tank counts

/** Fit a day bigger than the tank: 30 of 40 becomes 19 of 25, and only a finished day fills it. */
export function fitToTank(done, total) {
  total = Math.max(0, total | 0); done = Math.max(0, Math.min(done | 0, total));
  if (total <= MAX) return [done, total];
  const d = done >= total ? MAX : Math.min(MAX - 1, Math.round((done / total) * MAX));
  return [d, MAX];
}

/**
 * What the tank keeps for good (whimsy "keepsakes"): a tall plant for every seven days with something ticked,
 * up to twelve, and a rare fish visiting when 24 of the last 30 days had a tick. It only ever counts up, so a
 * quiet spell never takes a plant away (WHIMSY.md: nothing is taken away). `days` is the Ledger's
 * { "YYYY-MM-DD": { done: {...} } }; `today` is "YYYY-MM-DD".
 */
export function keepsakes(days, today) {
  const active = Object.entries(days || {}).filter(([d, v]) => d <= today && v && v.done && Object.keys(v.done).length).map(([d]) => d);
  const t = new Date(today + "T12:00"); t.setDate(t.getDate() - 29);
  const from = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  return { plants: Math.min(12, Math.floor(active.length / 7)), rare: active.filter((d) => d >= from).length >= 24 };
}

function keepSvg({ plants = 0, rare = false }, mini, w, h) {
  // Drawn in the tank's own pixels so nothing stretches on a wide tank.
  let s = 23, out = "";
  const k = h / 120, step = Math.min(14, w / 30);
  for (let i = 0; i < plants; i++) {
    s = (s * 16807) % 2147483647;
    // Alternate sides, working inwards, so the middle stays clear for the day's fish.
    const side = i % 2, n = Math.floor(i / 2), x = side ? w - 10 - n * step - (s % 4) : 10 + n * step + (s % 4);
    const tall = (44 + (s % 38)) * k, lean = (side ? -1 : 1) * (5 + (s % 8)) * k, base = h - 8 * k;
    const col = ["#3f7a52", "#5f9a5a", "#2f6b5f", "#6d9a39"][i % 4];
    out += `<path d="M${x} ${base} Q${x + lean * 0.2} ${base - tall / 2} ${x + lean} ${base - tall}" stroke="${col}" stroke-width="${mini ? 1.2 : 2.2}" fill="none" stroke-linecap="round" opacity=".85"/>`;
    if (!mini) for (const f of [0.45, 0.75]) out += `<ellipse cx="${x + lean * f * 0.6}" cy="${base - tall * f}" rx="2" ry="5" fill="${col}" opacity=".8" transform="rotate(${side ? -30 : 30} ${x + lean * f * 0.6} ${base - tall * f})"/>`;
  }
  const z = mini ? 0.5 : 1;
  const fish = rare ? `<g class="rare"><g transform="translate(${w - 40} ${mini ? 18 : 30}) scale(${z})"><path d="M0 0 q9 -9 18 0 q-9 9 -18 0z" fill="#d9aa55"/><path d="M5 -5 v10 M10 -6 v12" stroke="#2b4a6b" stroke-width="1.6"/><path d="M18 0 l6 -5 v10z" fill="#2b4a6b"/><circle cx="4" cy="-1" r="1.2" fill="#111"/></g></g>` : "";
  return `<svg class="keep" viewBox="0 0 ${w} ${h}" aria-hidden="true">${out}${fish}</svg>`;
}

export function mountAquarium({ mini = false } = {}) {
  if (!document.getElementById("fx-aquarium-css")) {
    const st = document.createElement("style"); st.id = "fx-aquarium-css"; st.textContent = CSS; document.head.appendChild(st);
  }
  const el = document.createElement("div");
  el.className = "fx-aquarium" + (mini ? " mini" : "");
  const tank = mount({ mini, motion: "ambient" });
  el.appendChild(tank.el);
  const cap = Object.assign(document.createElement("span"), { className: "cap" });
  el.appendChild(cap);
  let day = weekday(), paused = false;
  const today = () => { const w = weekday(); if (w !== day) { day = w; tank.setWeekday(w); } };
  document.addEventListener("visibilitychange", () => { if (!document.hidden) today(); });

  /** `d` of `t` ticked. */
  function set(d, t) {
    today();
    const total = Math.max(0, t | 0), done = Math.max(0, Math.min(d | 0, total));
    tank.set(...fitToTank(done, total));
    cap.textContent = total ? (done >= total ? "Day complete" : `${done} of ${total} done`) : "Waiting for today";
    el.setAttribute("aria-label", total ? `An aquarium: ${done} of ${total} done${done >= total ? ", day complete" : ""}` : "An empty aquarium");
    tank.el.removeAttribute("aria-label"); tank.el.setAttribute("aria-hidden", "true"); el.setAttribute("role", "img");
  }
  /** Draw what the tank keeps for good: keep(keepsakes(days, today)), or keep(null) to clear it. */
  let kept = "", keepWith = null, keptW = 0;
  const drawKeep = () => {
    el.querySelector(".keep")?.remove();
    const w = Math.round(el.clientWidth), h = mini ? 46 : 120;
    keptW = w;
    if (!keepWith || !w) return;
    cap.insertAdjacentHTML("beforebegin", keepSvg(keepWith, mini, w, h));
    el.style.setProperty("--swim", Math.round(w * 0.6) + "px");
  };
  new ResizeObserver(() => { if (Math.round(el.clientWidth) !== keptW) drawKeep(); }).observe(el);
  function keep(k) {
    const next = k && (k.plants || k.rare) ? JSON.stringify(k) : "";
    if (next === kept) return;
    kept = next; keepWith = next ? k : null;
    drawKeep();
  }
  /** Stop the swimming (true) or let it carry on (false). */
  function pause(on) { if (on === paused) return; paused = on; tank.setMotion(on ? "event" : "ambient"); }
  return { el, set, pause, keep };
}
