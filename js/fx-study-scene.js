// The Study through the day (whimsy "scene"; James, 3 Dec 2026): a window, a desk, a lamp and a cup, drawn for
// the hour. Morning light and a steaming cup; the lamp comes on at five; after nine the window holds stars and a
// moth visits the lamp. In a wide box the wall and desk run on past the drawing's edges (meet + overflow). The month's sprig stands in a vase (js/whimsy-data.js MONTHS). Redrawn once a minute;
// the only motion is the steam and the moth, and reduced motion stills both. When the page is dark (a dark device, or
// the console after the hard stop) the Study keeps evening hours: dusk at the window and the lamp lit, whatever the
// clock says, so a dark page never holds a bright panel. Real night stays night.
//
//   import { mountScene } from "./js/fx-study-scene.js";
//   mountScene(el);                    // el is sized by its page; the drawing fills it
//
// Also exports ICONS: the small drawings beside the day's surprise (48×40).

import { MONTHS } from "./whimsy-data.js";

const CSS = `
.fx-scene{position:relative;overflow:hidden;border-radius:14px;border:1px solid var(--line)}
.fx-scene svg{position:absolute;inset:0;width:100%;height:100%;display:block;overflow:visible}
.fx-scene .steam{animation:fx-steam 3.2s ease-in-out infinite;transform-box:fill-box;transform-origin:bottom center}
.fx-scene .moth{animation:fx-moth 4.6s ease-in-out infinite alternate;transform-box:fill-box}
@keyframes fx-steam{0%{opacity:0;transform:translateY(4px) scaleY(.8)}40%{opacity:.75}100%{opacity:0;transform:translateY(-10px) scaleY(1.1)}}
@keyframes fx-moth{0%{transform:translate(0,0)}33%{transform:translate(-14px,8px)}66%{transform:translate(6px,-10px)}100%{transform:translate(-6px,4px)}}
@media (prefers-reduced-motion: reduce){.fx-scene .steam,.fx-scene .moth{animation:none}}
`;

// The sky through the day: [hour, top, horizon, wall]. Long Island, roughly; between rows the colours blend.
const SKY = [
  [0, "#0b1120", "#18223a", "#2a2a22"], [5.5, "#1c2433", "#3a3f52", "#2e302a"], [7, "#9fb3c9", "#f2d6b0", "#e9e2d0"],
  [12, "#8fb6d6", "#dceaf2", "#efeadf"], [15.5, "#a7b7c9", "#f3d9a6", "#ebdfc6"], [16.8, "#3d4a6b", "#e08b5a", "#d6b88a"],
  [18.5, "#141c2e", "#2a3550", "#3a3226"], [24, "#0b1120", "#18223a", "#2a2a22"],
];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, k) => "rgb(" + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * k)).join(",") + ")";
function skyAt(h) {
  for (let i = 0; i < SKY.length - 1; i++) {
    const a = SKY[i], b = SKY[i + 1];
    if (h <= b[0]) { const k = (h - a[0]) / (b[0] - a[0] || 1); return [1, 2, 3].map((j) => mix(a[j], b[j], k)); }
  }
  return SKY[SKY.length - 1].slice(1);
}

function sprig(kind, c) {
  const stem = `<path d="M0 0 q-2 -18 2 -34 M0 -6 q6 -10 10 -22" stroke="${c.stem}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  const at = [[2, -34], [10, -28]];
  const head = {
    holly: () => `<path d="M-4 -26 q-10 -4 -6 -12 q6 0 8 6z M8 -30 q8 -8 14 -2 q-4 6 -12 6z" fill="${c.stem}"/><circle cx="2" cy="-30" r="3" fill="${c.bloom}"/><circle cx="7" cy="-27" r="3" fill="${c.bloom}"/><circle cx="3" cy="-24" r="2.6" fill="${c.bloom}"/>`,
    oak: () => at.map(([x, y]) => `<path d="M${x} ${y} q-6 -2 -5 -7 q3 1 4 -3 q3 3 5 0 q1 5 -4 10z" fill="${c.bloom}"/>`).join(""),
    apple: () => `<circle cx="4" cy="-32" r="7" fill="${c.bloom}"/><path d="M4 -39 l1 -4" stroke="${c.stem}" stroke-width="1.6"/>`,
    sunflower: () => `<circle cx="4" cy="-36" r="9" fill="${c.bloom}"/><circle cx="4" cy="-36" r="4" fill="#5a3a1a"/>`,
    lavender: () => at.map(([x, y]) => `<path d="M${x} ${y} v-12" stroke="${c.bloom}" stroke-width="4" stroke-linecap="round" stroke-dasharray="2 1.5"/>`).join(""),
    bluebell: () => at.map(([x, y]) => `<path d="M${x} ${y} q-4 2 -3 6 q3 -1 3 -3 q0 2 3 3 q1 -4 -3 -6z" fill="${c.bloom}"/>`).join(""),
    snowdrop: () => at.map(([x, y]) => `<path d="M${x} ${y} q-4 4 0 9 q4 -5 0 -9z" fill="${c.bloom}" stroke="#c9d2c9" stroke-width=".6"/>`).join(""),
  };
  return stem + (head[kind] || (() => at.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="${c.bloom}"/>`).join("")))();
}

/** True when the page is in its dark palette (css/base.css: data-theme wins, else the device). */
export function pageIsDark() {
  const t = document.documentElement.dataset.theme;
  return t === "dark" || (t !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
}
/** The hour the scene paints: the real one, or early evening on a dark page between 6:00 and 17:40. */
export function sceneHour(h, dark) { return dark && h >= 6 && h < EVENING ? EVENING : h; }
const EVENING = 17.67;

function draw(host, now) {
  const real = now.getHours() + now.getMinutes() / 60;
  const h = sceneHour(real, pageIsDark());
  const [top, low, dusk] = skyAt(h);
  const wall = h !== real ? "#3b3228" : dusk; // the evening the dark page keeps has the wall in lamplight, not daylight
  const lamp = h >= 17 || h < 6.5, night = h >= 19 || h < 6, steam = real >= 6 && real < 11;
  const day = Math.min(1, Math.max(0, (h - 6.5) / 10.5));
  const sx = 30 + day * 200, sy = 128 - Math.sin(day * Math.PI) * 92;
  const month = MONTHS[now.getMonth() + 1];
  let stars = "";
  if (night) { let s = 7; for (let i = 0; i < 20; i++) { s = (s * 16807) % 2147483647; const x = 8 + (s % 244); s = (s * 16807) % 2147483647; stars += `<circle cx="${x}" cy="${8 + (s % 100)}" r="${(s % 3) / 2 + 0.5}" fill="#fff" opacity=".7"/>`; } }
  host.querySelector("svg").innerHTML = `
  <defs><linearGradient id="fxs-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${low}"/></linearGradient>
  <radialGradient id="fxs-glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffcf73" stop-opacity=".5"/><stop offset="1" stop-color="#ffcf73" stop-opacity="0"/></radialGradient>
  <clipPath id="fxs-win"><rect x="60" y="22" width="260" height="146"/></clipPath></defs>
  <rect x="-900" y="-300" width="2400" height="560" fill="${wall}"/>
  <g clip-path="url(#fxs-win)"><rect x="60" y="22" width="260" height="146" fill="url(#fxs-sky)"/>
    <g transform="translate(60 22)">${stars}${night ? `<circle cx="200" cy="34" r="13" fill="#f1ecd9"/><circle cx="206" cy="30" r="11.5" fill="${top}"/>` : `<circle cx="${sx}" cy="${sy}" r="13" fill="#fbe3a6"/>`}
    <path d="M0 116 Q70 92 140 108 T260 102 V146 H0z" fill="#557a68" opacity=".8"/><path d="M0 132 Q90 116 170 128 T260 122 V146 H0z" fill="#2f5646"/></g></g>
  <rect x="54" y="16" width="272" height="158" fill="none" stroke="#6a5240" stroke-width="10"/>
  <path d="M190 22 V168 M60 95 H320" stroke="#6a5240" stroke-width="5"/>
  <rect x="44" y="172" width="292" height="8" rx="2" fill="#7a5f4a"/>
  ${lamp ? `<circle cx="480" cy="${night ? 150 : 160}" r="${night ? 150 : 120}" fill="url(#fxs-glow)"/>` : ""}
  <rect x="-900" y="206" width="2400" height="300" fill="#594538"/><rect x="-900" y="206" width="2400" height="7" fill="#6e5747"/>
  <g transform="translate(446 110)"><path d="M8 0 h52 l14 40 h-80z" fill="#1f4d3a"/><rect x="31" y="40" width="6" height="58" fill="#b49a65"/><ellipse cx="34" cy="99" rx="26" ry="5" fill="#b49a65"/>
    ${lamp ? `<ellipse cx="34" cy="41" rx="31" ry="5" fill="#ffd98a" opacity=".9"/>` : ""}</g>
  ${night ? `<g class="moth"><path d="M508 104 q-8 -9 -2 -12 q4 4 2 12 q2 -8 7 -7 q2 4 -7 7z" fill="#d8cfb8" opacity=".9"/></g>` : ""}
  <g transform="translate(370 188)"><path d="M-9 18 q-2 -12 3 -18 h12 q5 6 3 18z" fill="#b8c9c2" opacity=".85"/>${month ? `<g transform="translate(0 2)">${sprig(month.sprig, month)}</g>` : ""}</g>
  <g transform="translate(240 178)"><rect width="62" height="28" rx="2" fill="#f3efe5"/><path d="M31 0v28" stroke="#c9bfa8"/><path d="M7 9h18M7 15h16M38 9h18M38 15h12" stroke="#9a9180" stroke-width="1.3"/></g>
  <g transform="translate(150 176)"><path d="M0 8 h30 v18 q0 8 -15 8 q-15 0 -15 -8z" fill="#f3efe5"/><path d="M30 13 q10 0 8 8 q-2 6 -8 5" fill="none" stroke="#f3efe5" stroke-width="3.5"/>
    <ellipse cx="15" cy="9" rx="15" ry="3.5" fill="${steam ? "#8a5a3a" : "#6e4b33"}"/>
    ${steam ? `<path class="steam" d="M9 2 q-5 -8 1 -14 q5 -6 0 -13" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2.2" stroke-linecap="round"/>` : ""}</g>`;
  const what = night ? "Night in the Study: stars at the window and the lamp lit" : lamp ? "Evening in the Study: the lamp is lit" : steam ? "Morning in the Study: a cup of tea steaming on the desk" : "Daylight in the Study";
  host.setAttribute("aria-label", what);
}

export function mountScene(host, { now = () => new Date() } = {}) {
  if (!host) return;
  if (!document.getElementById("fx-scene-css")) {
    const st = document.createElement("style"); st.id = "fx-scene-css"; st.textContent = CSS; document.head.appendChild(st);
  }
  host.classList.add("fx-scene");
  host.setAttribute("role", "img");
  host.innerHTML = `<svg viewBox="0 0 600 260" preserveAspectRatio="xMidYMid meet" aria-hidden="true"></svg>`;
  draw(host, now());
  const tick = () => { if (!document.hidden) draw(host, now()); };
  setInterval(tick, 60_000);
  document.addEventListener("visibilitychange", tick);
  // Repaint when the page turns light or dark.
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", tick);
  new MutationObserver(tick).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
}

/** The small drawings beside the day's surprise, on a 48×40 box. */
export const ICONS = {
  fish: '<path d="M6 20 q14 -14 30 0 q-16 14 -30 0z M36 20 l8 -7 v14z" fill="#e07b3a"/><circle cx="14" cy="18" r="2" fill="#222"/>',
  note: '<g transform="rotate(-6 24 20)"><rect x="7" y="8" width="34" height="24" fill="#fbf6e9" stroke="#b49a65"/><path d="M13 16h20M13 22h14" stroke="#9a9180"/></g>',
  pennant: '<path d="M8 6 v32" stroke="#594538" stroke-width="3"/><path d="M10 8 L42 16 L10 24z" fill="#008e97"/><circle cx="22" cy="16" r="3" fill="#fc4c02"/>',
  snow: '<path d="M24 6v28M11 13l26 14M11 27l26-14" stroke="#6fa9c4" stroke-width="3" stroke-linecap="round"/>',
  sprig: '<path d="M10 32 q10 -10 26 -16" stroke="#2f5646" stroke-width="3" fill="none"/><path d="M18 26 q-8 -10 4 -12 q2 8 -4 12z M28 20 q2 -12 12 -8 q-4 8 -12 8z" fill="#2f5646"/><circle cx="25" cy="29" r="3.5" fill="#b3261e"/><circle cx="31" cy="27" r="3.5" fill="#b3261e"/>',
  tea: '<path d="M8 14 h24 v12 q0 8 -12 8 q-12 0 -12 -8z" fill="#f3efe5" stroke="#b49a65"/><path d="M32 18 q8 0 6 6 q-2 4 -6 3" fill="none" stroke="#b49a65" stroke-width="2"/><path d="M16 10 q-3 -4 1 -7 M23 10 q-3 -4 1 -7" stroke="#9a9180" fill="none" stroke-linecap="round"/>',
  book: '<path d="M6 10 q9 -4 18 0 v22 q-9 -4 -18 0z" fill="#1f4d3a"/><path d="M24 10 q9 -4 18 0 v22 q-9 -4 -18 0z" fill="#2f6b51"/><path d="M31 8 v14 l3 -3 l3 3 v-15" fill="#a4472f"/>',
  key: '<circle cx="14" cy="20" r="7" fill="none" stroke="#b49a65" stroke-width="3.5"/><path d="M21 20 h20 M35 20 v6 M40 20 v5" stroke="#b49a65" stroke-width="3.5" stroke-linecap="round"/>',
  moth: '<path d="M24 20 q-16 -14 -18 -2 q4 8 18 2z M24 20 q16 -14 18 -2 q-4 8 -18 2z" fill="#cfc4a8"/><path d="M24 12 v16" stroke="#6a5240" stroke-width="2"/>',
  pen: '<path d="M8 34 l4 -10 l22 -18 l6 6 l-18 22z" fill="#1f2a24"/><path d="M8 34 l4 -10 l6 6z" fill="#b49a65"/>',
  clock: '<circle cx="24" cy="20" r="15" fill="#f3efe5" stroke="#b49a65" stroke-width="3"/><path d="M24 20 v-9 M24 20 l6 4" stroke="#1f2a24" stroke-width="2.2" stroke-linecap="round"/>',
  record: '<circle cx="24" cy="20" r="16" fill="#1f2a24"/><circle cx="24" cy="20" r="11" fill="none" stroke="#3a463f"/><circle cx="24" cy="20" r="5" fill="#a4472f"/>',
  paw: '<ellipse cx="24" cy="26" rx="8" ry="6.5" fill="#6a5240"/><circle cx="14" cy="17" r="3.4" fill="#6a5240"/><circle cx="20" cy="12" r="3.4" fill="#6a5240"/><circle cx="28" cy="12" r="3.4" fill="#6a5240"/><circle cx="34" cy="17" r="3.4" fill="#6a5240"/>',
};
