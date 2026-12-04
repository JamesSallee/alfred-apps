// A postcard of the week (whimsy "postcards"; James, 3 Dec 2026). Drawn from a Sunday Shutdown record
// (shutdowns/<date>: well, matters, grateful, word, figures), so nothing new is stored: the postcards are simply
// the closed weeks, written up by Alfred. The stamp changes colour with the month (js/whimsy-data.js MONTHS).
//
//   import { postcardHtml, postcardStrip } from "./js/fx-postcard.js";
//   el.innerHTML = postcardStrip(history);   // a row of postcards, newest first, swiping sideways
//   el.innerHTML = postcardHtml(record);     // one postcard

import { esc } from "./ui.js";
import { MONTHS } from "./whimsy-data.js";

const CSS = `
.w-cards{display:flex;gap:14px;overflow-x:auto;scroll-snap-type:x mandatory;padding:4px 2px 12px;margin:0 -2px}
.w-pc{flex:none;width:min(340px,86%);scroll-snap-align:start;aspect-ratio:3/2;background:#fbf6e9;color:#2b2a24;border-radius:6px;
  box-shadow:0 1px 0 rgba(0,0,0,.06),0 6px 16px rgba(0,0,0,.14);padding:14px;display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:12px;position:relative}
.w-pc .msg{font-family:var(--voice,Georgia,serif);font-style:italic;font-size:15px;line-height:1.35;border-right:1px solid #d8ceb4;padding-right:10px;
  display:flex;flex-direction:column;gap:6px;min-width:0;overflow:hidden}
.w-pc .msg .sig{margin-top:auto;font-size:15px}
.w-pc .side{position:relative;display:flex;flex-direction:column;justify-content:flex-end;gap:2px;font:12.5px/1.35 var(--body,system-ui);color:#5b5647;min-width:0}
.w-pc .figs{display:flex;flex-direction:column;gap:1px;border-top:1px solid #d8ceb4;padding-top:6px;font-size:12px}
.w-pc .stamp{position:absolute;right:0;top:0;width:44px;height:54px;border:3px dotted #fbf6e9;outline:1px solid #c9b98f;display:grid;place-items:center}
.w-pc .stamp svg{width:24px;height:30px}
.w-pc .pm{position:absolute;right:34px;top:10px;width:56px;height:56px;border:2px solid rgba(139,58,42,.55);border-radius:50%;display:grid;place-items:center;
  text-align:center;font:700 10px/1.2 var(--body,system-ui);letter-spacing:.06em;color:rgba(139,58,42,.8);transform:rotate(-12deg);text-transform:uppercase}
.w-pc .word{font-family:var(--display,Georgia,serif);font-style:normal;font-size:17px;color:#1f4d3a}
`;
function css() {
  if (document.getElementById("w-pc-css")) return;
  const st = document.createElement("style"); st.id = "w-pc-css"; st.textContent = CSS; document.head.appendChild(st);
}

const LAMP = '<svg viewBox="0 0 24 30" aria-hidden="true"><path d="M5 2 h14 l4 12 h-22z" fill="#fbf6e9" opacity=".92"/><rect x="10.5" y="14" width="3" height="11" fill="#fbf6e9"/><rect x="5" y="25" width="14" height="3" rx="1.5" fill="#fbf6e9"/></svg>';

/** What Alfred writes on the card: the best of the week, in one or two lines. */
export function postcardLine(h) {
  const pick = [h.well, h.matters, h.grateful].map((x) => String(x || "").trim()).find(Boolean);
  if (!pick) return "A week, kept. Nothing to report but the weather.";
  return pick.length > 150 ? pick.slice(0, 147).replace(/\s+\S*$/, "") + "…" : pick;
}

export function postcardHtml(h) {
  css();
  const d = new Date((h.date || "2026-01-04") + "T12:00");
  const m = MONTHS[d.getMonth() + 1] || MONTHS[12];
  const wk = new Date(d); wk.setDate(d.getDate() - 6);   // the shutdown closes the week that started last Monday
  const pm = wk.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + "<br>" + wk.getFullYear();
  const F = h.figures || {};
  const figs = [
    ...(F.habits || []).filter((x) => x.of).slice(0, 3).map((x) => `${esc(x.name)} ${x.n} of ${x.of}`),
    F.focusMins ? `${Math.round(F.focusMins)} min focused` : "",
  ].filter(Boolean);
  return `<article class="w-pc" aria-label="Postcard for the week of ${esc(wk.toDateString())}">
    <div class="msg">${h.word ? `<span class="word">${esc(h.word)}</span>` : ""}<span>${esc(postcardLine(h))}</span><span class="sig">— A.</span></div>
    <div class="side"><span class="stamp" style="background:${m.stamp}">${LAMP}</span><span class="pm">${pm}</span>
      ${figs.length ? `<span class="figs">${figs.map((f) => `<span>${f}</span>`).join("")}</span>` : `<span>To the Study,<br>by hand</span>`}</div>
  </article>`;
}

/** A sideways row of postcards, newest first (at most twelve). */
export function postcardStrip(history) {
  css();
  const hs = (history || []).filter((h) => h && h.date).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 12);
  return hs.length ? `<div class="w-cards" tabindex="0" aria-label="Postcards from past weeks">${hs.map(postcardHtml).join("")}</div>` : "";
}
