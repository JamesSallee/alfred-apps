// The recording-day run sheet (James, 12 Dec 2026): a full-screen, big-type page for the tablet propped by the mic.
// It walks the running order one cue at a time: first the Record checklist, then each song (play it whole, then the
// back-announcement to read) and each link (its notes and a button to open the script, which lives in the Writing
// Desk's own link). A stopwatch times each take; "Take done" ticks the cue. The screen is kept awake while it's open.
//
// Data (store "podcast", on the episode): takes { <slot id>: { done: true, secs, at } }, the last take's length;
// the Record checklist ticks are the episode's usual checks.record; jots [{ at, cue, secs?, text }], notes jotted
// during the session, each stamped with the cue it was written on (and the take's time, if the stopwatch was running).
// All of it is the Booth's own half of the episode (prep/<id>, js/wufr.js). Nothing else is written.
// "Copy notes" puts the jots on the clipboard, ready to paste into the episode's doc in the Drive.

import { esc } from "./ui.js";

/** m:ss, or h:mm:ss past an hour. */
export function clock(ms) {
  const t = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

/** How far through: { done, total, next } where next is the index of the first cue not yet done (or -1). */
export function progress(cues, takes = {}) {
  const cue = (c) => c.kind === "song" || c.kind === "bit";
  const work = cues.filter(cue);
  const done = work.filter((c) => takes[c.id]?.done).length;
  const next = cues.findIndex((c) => cue(c) && !takes[c.id]?.done);
  return { done, total: work.length, next };
}

/** The jots as plain text for the episode's doc: one line each, "[cue · m:ss] note". */
export function jotsText(jots = [], label = "") {
  if (!jots.length) return "";
  const lines = jots.map((j) => `[${j.cue || "General"}${j.secs ? " · " + clock(j.secs * 1000) : ""}] ${j.text}`);
  return (label ? `Recording notes: ${label}\n\n` : "") + lines.join("\n");
}

const CSS = `
.rs{position:fixed;inset:0;z-index:30000;display:flex;flex-direction:column;background:#1d1a16;color:#efe6cf;
  padding:max(14px,env(safe-area-inset-top)) max(18px,env(safe-area-inset-right)) max(14px,env(safe-area-inset-bottom)) max(18px,env(safe-area-inset-left));font-family:var(--body)}
.rs button{font:inherit;color:inherit;cursor:pointer}
.rs-top{display:flex;align-items:center;gap:12px}
.rs-top .ep{font-size:13px;letter-spacing:.14em;text-transform:uppercase;font-weight:700;color:rgba(239,230,207,.6);flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rs-x{border:1px solid rgba(239,230,207,.3);background:none;border-radius:8px;padding:6px 12px;font-size:14px}
.rs-dots{display:flex;gap:5px;margin:12px 0 4px}
.rs-dots i{flex:1;height:5px;border-radius:3px;background:rgba(239,230,207,.16)}
.rs-dots i.done{background:#7fbf9d}.rs-dots i.now{background:#e0a032}
.rs-body{flex:1;overflow:auto;display:flex;flex-direction:column;gap:14px;padding:18px 2px}
.rs-kind{font-size:14px;letter-spacing:.16em;text-transform:uppercase;font-weight:800}
.rs-kind.song{color:#7fbf9d}.rs-kind.bit{color:#e58f75}.rs-kind.ready{color:#e0a032}
.rs-title{font-family:var(--display);font-size:clamp(30px,6vw,54px);line-height:1.1;margin:0;color:#fff6e2}
.rs-sub{font-size:clamp(17px,2.6vw,22px);color:rgba(239,230,207,.75)}
.rs-read{font-family:var(--voice,Georgia,serif);font-style:italic;font-size:clamp(22px,3.6vw,34px);line-height:1.35;background:rgba(239,230,207,.07);
  border-left:4px solid #e0a032;border-radius:6px;padding:14px 16px;margin:0}
.rs-note{font-size:clamp(17px,2.4vw,21px);white-space:pre-wrap;margin:0}
.rs-open{align-self:flex-start;border:1px solid #e0a032;color:#ffd98f;border-radius:10px;padding:10px 16px;text-decoration:none;font-weight:700}
.rs-checks{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.rs-checks label{display:flex;gap:14px;align-items:center;padding:11px 0;border-top:1px solid rgba(239,230,207,.12);font-size:clamp(18px,2.6vw,22px);cursor:pointer}
.rs-checks input{width:26px;height:26px;accent-color:#7fbf9d;flex:none}
.rs-checks input:checked+span{color:rgba(239,230,207,.5);text-decoration:line-through}
.rs-watch{display:flex;align-items:center;gap:12px;flex-wrap:wrap;border-top:1px solid rgba(239,230,207,.14);padding-top:12px}
.rs-time{font-variant-numeric:tabular-nums;font-size:clamp(40px,8vw,64px);font-weight:700;min-width:3.6ch;color:#fff6e2}
.rs-time.on{color:#ffd27a}
.rs-btn{border:1px solid rgba(239,230,207,.35);background:linear-gradient(180deg,#3a352e,#2a2621);border-radius:10px;padding:12px 18px;font-weight:700;font-size:16px;min-height:48px}
.rs-btn.go{border-color:#e0a032;color:#ffd98f}
.rs-btn.done{border-color:#7fbf9d;color:#a8e0c0}
.rs-btn[aria-pressed="true"]{background:#2f4a3c}
.rs-nav{display:flex;gap:10px;margin-left:auto}
.rs-last{font-size:15px;color:rgba(239,230,207,.6)}
.rs-jot{display:flex;gap:8px;align-items:center;padding-top:10px}
.rs-jot input{flex:1;min-width:0;font:inherit;font-size:17px;color:#fff6e2;background:rgba(239,230,207,.08);border:1px solid rgba(239,230,207,.25);border-radius:10px;padding:11px 12px;min-height:48px}
.rs-jot input::placeholder{color:rgba(239,230,207,.45)}
.rs-jots{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px;font-size:clamp(16px,2.2vw,19px)}
.rs-jots li{border-left:3px solid rgba(239,230,207,.25);padding-left:10px}
.rs-jots b{font-weight:600;color:rgba(239,230,207,.6);font-size:.85em}
`;

/**
 * Open the run sheet.
 * @param {{ label: string, cues: object[], ep: object, saveTakes: (takes: object) => void, tickReady: (item: string, on: boolean) => void, saveJots?: (jots: object[]) => void, onClose?: () => void }} o
 * Each cue: { id, kind: "ready"|"song"|"bit"|"end", title, sub?, read?, notes?, link?, items? (ready: [{ text, done }]) }.
 */
export function openRunSheet({ label, cues, ep, saveTakes, tickReady, saveJots, onClose }) {
  if (!document.getElementById("rs-css")) { const st = document.createElement("style"); st.id = "rs-css"; st.textContent = CSS; document.head.appendChild(st); }
  const takes = { ...(ep.takes || {}) };
  const jots = [...(ep.jots || [])];
  const p = progress(cues, takes);
  let at = p.next > 0 && cues[0]?.kind === "ready" && cues[0].items.every((i) => i.done) ? p.next : 0;
  let started = 0, elapsed = 0, timer = null, lock = null;
  const root = document.createElement("div");
  root.className = "rs"; root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", "Run sheet");
  document.body.appendChild(root);
  const prevOverflow = document.body.style.overflow; document.body.style.overflow = "hidden";
  navigator.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => {});

  const now = () => elapsed + (started ? Date.now() - started : 0);
  function draw() {
    const c = cues[at], tk = takes[c.id];
    const dots = cues.map((x, i) => `<i class="${i === at ? "now" : x.kind === "ready" ? (x.items.every((y) => y.done) ? "done" : "") : takes[x.id]?.done ? "done" : ""}"></i>`).join("");
    let body = "";
    if (c.kind === "ready") {
      body = `<span class="rs-kind ready">Before you start</span><h2 class="rs-title">${esc(c.title)}</h2>
        <ul class="rs-checks">${c.items.map((it, i) => `<li><label><input type="checkbox" data-ready="${i}" ${it.done ? "checked" : ""}><span>${esc(it.text)}</span></label></li>`).join("")}</ul>`;
    } else if (c.kind === "end") {
      const pr = progress(cues, takes);
      body = `<span class="rs-kind ready">That's a wrap</span><h2 class="rs-title">${esc(c.title)}</h2>
        <p class="rs-sub">${pr.done} of ${pr.total} cues have a take.${pr.next >= 0 ? " Tap a dot above to go back to one." : " Back up the raw files while you think of it."}</p>
        ${jots.length ? `<ul class="rs-jots">${jots.map((j) => `<li><b>${esc(j.cue)}${j.secs ? " · " + clock(j.secs * 1000) : ""}</b><br>${esc(j.text)}</li>`).join("")}</ul>
          <button class="rs-btn go" type="button" data-rs="copy" style="align-self:flex-start">Copy notes for the doc</button>` : ""}`;
    } else {
      body = `<span class="rs-kind ${c.kind}">${c.kind === "song" ? "Song · play it whole" : "Link"}</span>
        <h2 class="rs-title">${esc(c.title)}</h2>${c.sub ? `<div class="rs-sub">${esc(c.sub)}</div>` : ""}
        ${c.read ? `<p class="rs-read">${esc(c.read)}</p>` : ""}${c.notes ? `<p class="rs-note">${esc(c.notes)}</p>` : ""}
        ${c.link ? `<a class="rs-open" href="${esc(c.link)}" target="_blank" rel="noopener">Open the script</a>` : ""}`;
    }
    if (here.length && c.kind !== "end") body += `<ul class="rs-jots">${here.map((j) => `<li><b>${j.secs ? clock(j.secs * 1000) : "noted"}</b> ${esc(j.text)}</li>`).join("")}</ul>`;
    const timed = c.kind === "song" || c.kind === "bit";
    const here = jots.filter((j) => j.id === c.id);
    root.innerHTML = `
      <div class="rs-top"><span class="ep">${esc(label)} · ${at + 1} of ${cues.length}</span><button class="rs-x" type="button" data-rs="close">Close</button></div>
      <div class="rs-dots">${dots}</div>
      <div class="rs-body">${body}</div>
      <div class="rs-watch">
        ${timed ? `<span class="rs-time${started ? " on" : ""}" data-rs-time>${clock(now())}</span>
          <button class="rs-btn go" type="button" data-rs="go">${started ? "Stop" : elapsed ? "Carry on" : "Start take"}</button>
          ${elapsed && !started ? `<button class="rs-btn" type="button" data-rs="reset">Again</button>` : ""}
          <button class="rs-btn done" type="button" data-rs="done" aria-pressed="${!!tk?.done}">${tk?.done ? "Take done ✓" : "Take done"}</button>
          ${tk?.done && tk.secs ? `<span class="rs-last">last take ${clock(tk.secs * 1000)}</span>` : ""}` : ""}
        <div class="rs-nav"><button class="rs-btn" type="button" data-rs="prev" ${at ? "" : "disabled"}>← Back</button>
          <button class="rs-btn" type="button" data-rs="next" ${at < cues.length - 1 ? "" : "disabled"}>Next →</button></div>
      </div>
      ${saveJots ? `<form class="rs-jot" data-rs-jot><input type="text" aria-label="Jot a note on this cue" placeholder="Jot a note: retake the intro, cut 2:10…" autocomplete="off" enterkeyhint="done">
        <button class="rs-btn" type="submit">Jot</button></form>` : ""}`;
    root.querySelectorAll(".rs-dots i").forEach((d, i) => { d.dataset.go = i; d.style.cursor = "pointer"; });
  }
  function tick() { const el = root.querySelector("[data-rs-time]"); if (el) el.textContent = clock(now()); }
  function stopWatch() { if (started) { elapsed += Date.now() - started; started = 0; } clearInterval(timer); timer = null; }
  function go(i) { stopWatch(); elapsed = 0; at = Math.max(0, Math.min(cues.length - 1, i)); draw(); root.querySelector(".rs-body").scrollTop = 0; }
  function close() {
    stopWatch(); lock?.release?.().catch(() => {}); document.removeEventListener("keydown", key);
    document.body.style.overflow = prevOverflow; root.remove(); onClose?.();
  }
  function key(ev) {
    if (ev.target.closest?.("input,textarea")) return;
    if (ev.key === "ArrowRight") go(at + 1);
    else if (ev.key === "ArrowLeft") go(at - 1);
    else if (ev.key === " " && (cues[at].kind === "song" || cues[at].kind === "bit")) { ev.preventDefault(); root.querySelector('[data-rs="go"]')?.click(); }
    else if (ev.key === "Escape") close();
  }
  root.addEventListener("click", (ev) => {
    const dot = ev.target.closest("[data-go]"); if (dot) { go(Number(dot.dataset.go)); return; }
    const act = ev.target.closest("[data-rs]")?.dataset.rs;
    const c = cues[at];
    if (act === "close") close();
    if (act === "prev") go(at - 1);
    if (act === "next") go(at + 1);
    if (act === "go") {
      if (started) stopWatch(); else { started = Date.now(); timer = setInterval(tick, 250); }
      draw();
    }
    if (act === "reset") { stopWatch(); elapsed = 0; draw(); }
    if (act === "copy") {
      navigator.clipboard?.writeText(jotsText(jots, label)).then(() => { ev.target.textContent = "Copied ✓"; }, () => { ev.target.textContent = "Couldn't copy"; });
    }
    if (act === "done") {
      if (takes[c.id]?.done) delete takes[c.id];
      else { stopWatch(); takes[c.id] = { done: true, secs: Math.round(now() / 1000) || takes[c.id]?.secs || 0, at: new Date().toISOString() }; }
      saveTakes({ ...takes });
      if (takes[c.id]?.done) go(at + 1); else draw();
    }
  });
  root.addEventListener("submit", (ev) => {
    if (!ev.target.matches("[data-rs-jot]")) return;
    ev.preventDefault();
    const input = ev.target.querySelector("input"), text = input.value.trim();
    if (!text) return;
    const c = cues[at], secs = (c.kind === "song" || c.kind === "bit") && now() ? Math.round(now() / 1000) : 0;
    jots.push({ id: c.id, cue: c.kind === "ready" ? "Before recording" : c.kind === "end" ? "Wrap" : c.title, ...(secs ? { secs } : {}), text, at: new Date().toISOString() });
    saveJots([...jots]);
    draw();
    root.querySelector("[data-rs-jot] input")?.focus();
  });
  root.addEventListener("change", (ev) => {
    const i = ev.target.dataset.ready; if (i == null) return;
    const it = cues[at].items[Number(i)]; it.done = ev.target.checked; tickReady(it.text, it.done); draw();
  });
  document.addEventListener("keydown", key);
  draw();
}
