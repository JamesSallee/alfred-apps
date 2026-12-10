// The Study's touches of whimsy (James, 3 Dec 2026), each with its own switch so any one can be taken back.
// The rules every touch keeps are in WHIMSY.md. In short: each has a trigger, none blocks a tap, nothing is
// ever taken away, and all of them give way to reduced motion.
//
// Switches live in the "study" store under "whimsy" ({ id: true|false }), so they follow James to every device,
// with a copy in localStorage so the page can paint the right way before the store has loaded. A household
// member (Maggie) reads her own empty "study" store, so her devices always show the defaults.
//
//   import { isOn, onWhimsy, chime, openTouches } from "./js/whimsy.js";
//   if (isOn("pen")) ...                 // a switch, read synchronously
//   onWhimsy(() => render());            // re-render when a switch changes
//   chime("tick");                       // a small sound, only if Sounds is on
//
// Each switch also puts a class on <html> (w-pen, w-chalk, ...) so a room's CSS can follow it.

import { openStore } from "./sync.js";

/** Every touch: [id, name, where, on by default]. Order is the order in the Touches sheet. */
export const TOUCHES = [
  ["scene", "The Study through the day", "Front page: the window, lamp and tea follow the clock", true],
  ["surprise", "A small surprise each day", "Front page: one new line each morning", true],
  ["tank-front", "The aquarium on the front page", "Front page: today's tank under the note", true],
  ["room-colours", "Room colours", "Every room: its own colour, and a banner with a drawing", true],
  ["doors", "A doorway into each room", "Every room, when you arrive from the Study: a small brass door opens", true],
  ["voice", "Alfred's lines in italics", "Every room", true],
  ["pen", "Ticks drawn in ink", "Daily Ledger", true],
  ["keepsakes", "The tank keeps what you've earned", "Daily Ledger and front page", true],
  ["focus-dark", "The Focus Room in the dark", "Focus Room: dark, with a brass clock face", true],
  ["marbles", "The marble jar", "Focus Room: a marble for each session finished", true],
  ["desk-paper", "Good stationery", "Writing Desk: ruled paper", true],
  ["seal", "A wax seal on finished drafts", "Writing Desk", true],
  ["chalk", "Chalkboard labels", "Larder (Maggie's devices always show these)", true],
  ["hangers", "A rail that sways", "Wardrobe", true],
  ["odometer", "Rolling odometers", "Garage: the digits roll on when a car has gone further since you last looked", true],
  ["stamps", "A stamped service book", "Garage: each service gets an ink stamp, and round-number miles a brass one", true],
  ["sound", "Sounds", "A bell, a seal, a marble. Off until you turn it on", false],
];
const DEFAULTS = Object.fromEntries(TOUCHES.map(([id, , , on]) => [id, on]));
const LOCAL = "alfred:whimsy";
const REDUCED = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

let saved = (() => { try { return JSON.parse(localStorage.getItem(LOCAL) || "{}") || {}; } catch { return {}; } })();
const listeners = new Set();
let store = null;

/** Whether a touch is on. Unknown ids are off. */
export const isOn = (id) => id in DEFAULTS ? (id in saved ? !!saved[id] : DEFAULTS[id]) : false;
/** Whether a moving touch should move: on, and the device hasn't asked for less motion. */
export const moves = (id) => isOn(id) && !REDUCED();

function paintClasses() {
  const h = document.documentElement;
  for (const [id] of TOUCHES) h.classList.toggle("w-" + id, isOn(id));
}

/** Start following the switches (called by js/shell.js on every page). Safe to call twice. */
export function startWhimsy() {
  paintClasses();
  if (store) return;
  store = openStore("study");
  store.subscribe(() => {
    const next = store.get("whimsy") || {};
    if (JSON.stringify(next) === JSON.stringify(saved)) return;
    // Before the store has loaded it reads as empty: keep the local copy rather than flicking back to defaults.
    if (!Object.keys(next).length && Object.keys(saved).length && store.status === "starting") return;
    saved = next;
    try { localStorage.setItem(LOCAL, JSON.stringify(saved)); } catch { /* private mode */ }
    paintClasses();
    listeners.forEach((fn) => fn());
  });
}

/** Call `fn` whenever a switch changes. Returns a function that stops it. */
export function onWhimsy(fn) { listeners.add(fn); return () => listeners.delete(fn); }

function setTouch(id, on) {
  saved = { ...saved, [id]: !!on };
  try { localStorage.setItem(LOCAL, JSON.stringify(saved)); } catch { /* private mode */ }
  (store || openStore("study")).set("whimsy", saved);
  paintClasses();
  listeners.forEach((fn) => fn());
}

// ---------- Sound: synthesised, tiny, off by default ----------
let ac = null;
const TONES = {
  tick: { f: 1318, parts: [1, 2.76, 5.4], len: 1.2, vol: 0.12 },     // a small brass bell
  marble: { f: 2093, parts: [1, 1.5], len: 0.35, vol: 0.09 },        // glass on glass
  seal: { f: 196, parts: [1, 2.1], len: 0.3, vol: 0.2 },             // a soft press
};
/** Play a small sound, if Sounds is on. Needs a tap earlier on the page (browsers insist). */
export function chime(kind = "tick") {
  if (!isOn("sound")) return;
  const t = TONES[kind] || TONES.tick;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const now = ac.currentTime;
    t.parts.forEach((m, i) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = kind === "seal" ? "triangle" : "sine";
      o.frequency.value = t.f * m;
      g.gain.setValueAtTime(t.vol / (i + 1), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + t.len / (i + 1));
      o.connect(g).connect(ac.destination);
      o.start(now); o.stop(now + t.len);
    });
  } catch { /* no audio here: carry on silently */ }
}

// ---------- Doors: they open on the room as you arrive from the Study ----------
// The gentle version (James, 4 Dec: the full-screen doors were jarring): a soft paper veil lifts off the room
// while a small brass doorway, about the size of a thumbnail, swings open in the middle and fades. 0.8 s in all,
// never blocks a tap, and nothing moves under reduced motion.
const DOOR_CSS = `
.w-doorway{position:fixed;inset:0;z-index:20000;pointer-events:none;display:grid;place-items:center;
  background:color-mix(in srgb,var(--paper) 55%,transparent);animation:w-veil .55s ease-out .15s both}
.w-doorway .frame{position:relative;width:56px;height:74px;border:2px solid var(--brass);border-radius:28px 28px 3px 3px;overflow:hidden;
  perspective:300px;background:radial-gradient(circle at 50% 60%,#ffe2a1,#f2b860 70%);animation:w-badge .8s ease-out both}
.w-doorway .lf{position:absolute;top:0;bottom:0;width:50%;background:var(--green);transition:transform .5s cubic-bezier(.5,.1,.25,1)}
.w-doorway .lf::after{content:"";position:absolute;top:52%;width:5px;height:5px;border-radius:50%;background:var(--brass)}
.w-doorway .l{left:0;transform-origin:left center;border-radius:26px 0 0 0}.w-doorway .l::after{right:5px}
.w-doorway .r{right:0;transform-origin:right center;border-radius:0 26px 0 0}.w-doorway .r::after{left:5px}
.w-doorway.ajar .l{transform:rotateY(-80deg)}.w-doorway.ajar .r{transform:rotateY(80deg)}
@keyframes w-veil{to{background:transparent}}
@keyframes w-badge{0%{opacity:0;transform:scale(.9)}20%{opacity:.95;transform:none}70%{opacity:.95}100%{opacity:0;transform:scale(1.04)}}
`;
const FLAG = "alfred:doors";
function doorway(ajar) {
  if (!document.getElementById("w-door-css")) {
    const st = document.createElement("style"); st.id = "w-door-css"; st.textContent = DOOR_CSS; document.head.appendChild(st);
  }
  const d = document.createElement("div");
  d.className = "w-doorway" + (ajar ? " ajar" : "");
  d.setAttribute("aria-hidden", "true");
  d.innerHTML = '<span class="frame"><span class="lf l"></span><span class="lf r"></span></span>';
  document.body.appendChild(d);
  return d;
}
/**
 * Leave for `href` through the doors. The link is never held up: the tap navigates at once (a delayed
 * navigation stopped rooms opening on James's phone, 4 Dec), and the doors open on the room when it arrives.
 * Call markDoors() from a link's click handler and let the click carry on; leaveThroughDoors(href) is for taps
 * that aren't links (the front-page tank).
 */
export function markDoors() {
  if (!moves("doors")) return;
  try { sessionStorage.setItem(FLAG, "1"); } catch { /* no session storage: the doors just won't open */ }
}
export function leaveThroughDoors(href) { markDoors(); location.href = href; }
/** On arrival: if we came through the doors, open them. Called by js/shell.js. */
export function arriveThroughDoors() {
  let came = false;
  try { came = sessionStorage.getItem(FLAG) === "1"; sessionStorage.removeItem(FLAG); } catch { /* ignore */ }
  if (!came || !moves("doors")) return;
  const d = doorway(false);
  requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => d.classList.add("ajar"), 120)));
  const done = () => d.remove();
  setTimeout(done, 850);
}

// ---------- The Touches sheet: every switch, in plain words ----------
const SHEET_CSS = `
.w-sheet{position:fixed;inset:0;z-index:10001;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.35)}
.w-sheet[hidden]{display:none}
.w-card{width:min(460px,100%);max-height:88vh;overflow:auto;background:var(--paper);color:var(--ink);border-radius:16px 16px 0 0;
  padding:20px 16px calc(20px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:6px;font:15px/1.45 var(--body)}
@media (min-width:600px){.w-sheet{align-items:center}.w-card{border-radius:16px}}
.w-card h2{font-family:var(--display);font-weight:var(--display-w);font-size:22px;margin:0}
.w-card>p{margin:0 0 8px;color:var(--muted);font-size:14px}
.w-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:center;padding:10px 0;border-top:1px solid var(--rule)}
.w-row b{font-weight:600;display:block}
.w-row span{font-size:13px;color:var(--muted)}
.w-sw{appearance:none;-webkit-appearance:none;width:46px;height:28px;border-radius:999px;background:var(--line);position:relative;cursor:pointer;margin:0;flex:none;transition:background .2s}
.w-sw::after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:var(--paper);box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .2s}
.w-sw:checked{background:var(--green)}
.w-sw:checked::after{transform:translateX(18px)}
.w-sw:focus-visible{outline:2px solid var(--brass);outline-offset:2px}
.w-done{margin-top:10px;align-self:flex-end;font:600 15px var(--body);min-height:44px;padding:0 18px;border-radius:10px;border:0;background:var(--green);color:var(--on-green);cursor:pointer}
`;
/** Open the sheet of switches. */
export function openTouches() {
  if (!document.getElementById("w-sheet-css")) {
    const st = document.createElement("style"); st.id = "w-sheet-css"; st.textContent = SHEET_CSS; document.head.appendChild(st);
  }
  let sheet = document.getElementById("w-sheet");
  if (!sheet) {
    sheet = document.createElement("div");
    sheet.id = "w-sheet"; sheet.className = "w-sheet";
    sheet.innerHTML = '<div class="w-card" role="dialog" aria-modal="true" aria-labelledby="w-sheet-h"></div>';
    document.body.appendChild(sheet);
    sheet.addEventListener("click", (e) => { if (e.target === sheet || e.target.closest(".w-done")) sheet.hidden = true; });
    sheet.addEventListener("keydown", (e) => { if (e.key === "Escape") sheet.hidden = true; });
    sheet.addEventListener("change", (e) => { const id = e.target.dataset.touch; if (id) setTouch(id, e.target.checked); });
  }
  sheet.firstElementChild.innerHTML = `<h2 id="w-sheet-h">Touches</h2>
    <p>The small flourishes around the Study. Turn off any you don't enjoy; the change reaches your other devices.</p>
    ${TOUCHES.map(([id, name, where]) => `<label class="w-row"><span><b>${name}</b><span>${where}</span></span>
      <input type="checkbox" class="w-sw" data-touch="${id}" ${isOn(id) ? "checked" : ""}></label>`).join("")}
    <button type="button" class="w-done">Done</button>`;
  sheet.hidden = false;
  sheet.querySelector(".w-sw")?.focus();
}
