// Start: the card and the sheet (see js/start-core.js for what it shows and why). Mounted on the Study's front page
// (index.html, around the morning writing block) and at the top of the Writing Desk (always).
// Press Start -> "How much is in the tank?" -> the clock runs (the draft opens in its own tab or app) -> "Done for
// now" -> one line for next time. No blocking, no second prompt, nothing said about a day without it.
//
// Writes: focus log/<t> (a Writing session, with size and via "start"), focus running (while the clock runs, so
// the Breather waits), desk pieces/<id>.pickup and .jots, or desk pickup/wufr on worksheet days. Reads alfred
// calendar/<today> and desk start/<today>. The running clock is kept on the device (localStorage), so a reload or
// a trip to Docs and back finds it still going.

import { esc } from "./ui.js";
import { ymd } from "./dates.js";
import { openStore } from "./sync.js";
import { linkWritingToLedger, mirrorSoon } from "./rooms.js";
import { createAudio } from "./focus-core.js";
import { SIZES, SIZE_ORDER, setUp, showInStudy, wroteOn, sizeAsk, logEntry, withPickup, wufrWithPickup, withJot, jotsText,
  clockText, blockTimes, writable } from "./start-core.js";

const RUN_KEY = "alfred:start:run";
const STALE_MIN = 180; // a clock still "running" three hours past its end was forgotten, not a marathon
const CSS = `
.start-card{background:linear-gradient(var(--paper),var(--green-soft));border:1.5px solid var(--green);border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:8px}
.start-card[hidden]{display:none}
.start-card h2{font-size:21px;margin:0}
.start-card .st-stop{display:grid;grid-template-columns:auto 1fr;gap:10px;font-size:15px;align-items:baseline}
.start-card .st-stop span:first-child,.st-sheet .st-lab{font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.st-q{background:var(--brass-soft);border-left:3px solid var(--brass);padding:9px 12px;border-radius:8px;font-size:15.5px}
.st-q b{display:block;font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--brass-ink);margin-bottom:2px}
.st-go{width:100%;border:0;border-radius:10px;background:var(--green);color:var(--on-green);font-family:var(--display);font-weight:600;font-size:19px;padding:12px 16px;min-height:48px}
.st-go:focus-visible,.st-tank button:focus-visible,.st-btn:focus-visible{outline:2px solid var(--brass);outline-offset:2px}
.start-card .st-line,.st-sheet .st-line{font-size:14px;color:var(--muted);margin:0}
.st-jots{display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:14px}
.st-sheet{border:0;border-radius:18px;padding:0;background:var(--paper);color:var(--ink);width:min(480px,calc(100vw - 20px));max-height:calc(100dvh - 20px)}
.st-sheet::backdrop{background:rgba(0,0,0,.35)}
.st-sheet .st-in{padding:18px 18px 20px;display:flex;flex-direction:column;gap:12px}
.st-sheet h2{font-size:23px;margin:0}
.st-tank{display:flex;flex-direction:column;gap:8px}
.st-tank button{display:grid;grid-template-columns:56px 1fr;align-items:center;text-align:left;gap:10px;border:1px solid var(--line);background:var(--bg);border-radius:12px;padding:10px 12px;color:var(--ink)}
.st-tank button b{font-family:var(--display);font-size:24px;color:var(--green)}
.st-tank button strong{display:block;font-size:15.5px}
.st-tank button span{font-size:14px}
.st-tank button:hover{border-color:var(--green)}
.st-sheet select{font:inherit;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:9px;padding:6px 10px;max-width:100%}
.st-clock{font-family:var(--display);font-weight:600;font-size:64px;text-align:center;font-variant-numeric:tabular-nums;line-height:1;margin:6px 0 0}
.st-clock-sub{text-align:center;font-size:14px;color:var(--muted)}
.st-bar{height:6px;border-radius:3px;background:var(--green-soft);overflow:hidden}
.st-bar i{display:block;height:100%;background:var(--green);transform-origin:left;transition:transform 1s linear}
.st-sheet textarea{width:100%;box-sizing:border-box;border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:10px;padding:10px 12px;font:inherit;font-size:16px;min-height:76px;resize:vertical}
.st-row{display:flex;gap:8px;flex-wrap:wrap}
.st-row>*{flex:1}
.st-btn{border:1px solid var(--line);background:var(--paper);color:var(--ink);border-radius:10px;padding:10px 14px;font-weight:600;font-size:15px;min-height:44px;text-align:center;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
.st-btn.solid{background:var(--green);border-color:var(--green);color:var(--on-green)}
.st-x{position:absolute;top:8px;right:10px;border:0;background:none;font-size:22px;color:var(--muted);min-height:36px;min-width:36px}
`;

let cssDone = false;
function addCss() { if (cssDone) return; cssDone = true; const s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s); }

const readRun = () => { try { return JSON.parse(localStorage.getItem(RUN_KEY) || "null"); } catch { return null; } };
const writeRun = (r) => { try { r ? localStorage.setItem(RUN_KEY, JSON.stringify(r)) : localStorage.removeItem(RUN_KEY); } catch {} };

/**
 * Draw the Start card into `host`. mode "study": only around today's writing block, and not once James has written
 * today (a running clock always shows). mode "desk": always, falling back to the piece last stopped on or the next post.
 */
export function mountStart(host, { mode = "study" } = {}) {
  addCss();
  const alfred = openStore("alfred"), desk = openStore("desk"), focus = openStore("focus");
  linkWritingToLedger(() => {});
  let pickId = null, tickT = null, chimeH = null, AU = null, view = "tank", lastDone = null;

  const pieces = () => desk.list("pieces/").map((x) => ({ id: x.key.slice(7), ...x.value }));
  const now = () => new Date();
  const current = () => {
    const t = ymd(now()), cal = alfred.get("calendar/" + t);
    return setUp({ events: cal?.events || [], pieces: pieces(), startRow: desk.get("start/" + t) || null,
      wufrPickup: desk.get("pickup/wufr") || null, now: now(), pickId });
  };

  // ---------- the card ----------
  host.classList.add("start-card");
  host.setAttribute("aria-label", "Start writing");
  function paint() {
    const s = current(), run = readRun(), t = ymd(now());
    const logs = focus.list("log/").map((x) => x.value);
    if (mode === "study" && !run && !showInStudy(s.block, now(), wroteOn(logs, t))) { host.hidden = true; return; }
    if (mode === "desk" && !run && s.kind === "free" && !s.step) { host.hidden = true; return; }
    host.hidden = false;
    if (run && Date.now() > run.t0 + (run.minutes + STALE_MIN) * 60e3) {
      // A clock that was never stopped: James says whether he wrote. Nothing is logged on a guess.
      const at = new Date(run.t0).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase();
      host.innerHTML = `<span class="eyebrow">Writing</span><h2>${esc(run.title)}</h2>
        <p class="st-line">The clock from ${esc(at)} was never stopped. Did you write?</p>
        <div class="st-row"><button class="st-go" type="button" data-st-stale="yes">Yes, log ${run.minutes} min</button>
        <button class="st-btn" type="button" data-st-stale="no">Let it go</button></div>`;
      return;
    }
    if (run) {
      host.innerHTML = `<span class="eyebrow">Writing · ${esc(SIZES[run.size].name)}</span><h2>${esc(run.title)}</h2>
        <p class="st-line num" data-st-left></p><button class="st-go" type="button" data-st-open>Back to it</button>`;
      tick();
      return;
    }
    const when = s.block ? `Writing · ${blockTimes(s.block)}` : "Start writing";
    const head = s.kind === "piece" && s.step && s.step.toLowerCase() !== s.title.toLowerCase() ? s.step : s.title;
    host.innerHTML = `<span class="eyebrow">${esc(when)}</span><h2>${esc(head)}</h2>
      ${s.stopped ? `<div class="st-stop"><span>Stopped at</span><span>“${esc(s.stopped)}”</span></div>` : ""}
      ${s.question ? `<div class="st-q"><b>Answer this first</b>${esc(s.question)}</div>` : ""}
      ${mode === "desk" && s.jots.length ? `<div class="st-jots"><span>${s.jots.length} ${s.jots.length === 1 ? "sentence" : "sentences"} from Fumes, waiting to go in the draft.</span>
        <button class="link" type="button" data-st-copy>Copy</button><button class="link" type="button" data-st-clear>They're in</button></div>` : ""}
      <button class="st-go" type="button" data-st-open>Start</button>
      <p class="st-line voice">${s.stopped ? "The page will keep. So will the tea." : "Kettle's on. The page will keep."}</p>`;
  }

  host.addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if ("stOpen" in b.dataset) openSheet();
    else if (b.dataset.stStale) {
      const run = readRun(); if (!run) return;
      if (b.dataset.stStale === "yes") { const e2 = logEntry({ startedAt: run.t0, endedAt: run.t0 + run.minutes * 60e3, size: run.size, piece: run.piece }); focus.set("log/" + e2.t, e2); }
      if (focus.get("running")) focus.remove("running");
      writeRun(null); paint();
    }
    else if ("stCopy" in b.dataset) { const s = current(); try { await navigator.clipboard.writeText(jotsText(s.jots)); b.textContent = "Copied"; } catch { b.textContent = "Copy failed"; } }
    else if ("stClear" in b.dataset) { const s = current(); saveRow(s, { jots: [] }); }
  });

  // ---------- writing to the Desk ----------
  function saveRow(s, patch) {
    if (s.kind === "wufr") desk.set("pickup/wufr", { ...(desk.get("pickup/wufr") || {}), ...patch });
    else if (s.piece) { const { id, ...v } = s.piece; desk.set("pieces/" + id, { ...desk.get("pieces/" + id, v), ...patch }); mirrorSoon("desk"); }
  }

  // ---------- the sheet ----------
  const dlg = document.createElement("dialog");
  dlg.className = "st-sheet";
  dlg.setAttribute("aria-label", "Start writing");
  document.body.appendChild(dlg);
  dlg.addEventListener("close", () => { if (!readRun()) pickId = null; clearInterval(tickT); tickT = null; paint(); });

  function openSheet() {
    view = readRun() ? "run" : "tank";
    drawSheet();
    if (!dlg.open) dlg.showModal();
    if (view === "run") startTicking();
  }

  function drawSheet() {
    const s = current(), run = readRun();
    let h = `<button class="st-x" type="button" data-st-close aria-label="Close">×</button><div class="st-in">`;
    if (view === "tank") {
      const choices = writable(pieces()).sort((a, b) => a.title.localeCompare(b.title));
      h += `<span class="st-lab">${esc(s.title)}</span><h2>How much is in the tank?</h2>
        <div class="st-tank">${SIZE_ORDER.map((k) => `<button type="button" data-st-size="${k}"><b class="num">${SIZES[k].minutes}</b>
          <span><strong>${SIZES[k].name}</strong>${esc(sizeAsk(k, s))}</span></button>`).join("")}</div>
        <label class="st-line">Writing on <select data-st-pick aria-label="Which piece">
          ${s.kind === "wufr" ? `<option value="" selected>Today's WUFR worksheet</option>` : ""}
          ${choices.map((p) => `<option value="${esc(p.id)}"${s.piece?.id === p.id ? " selected" : ""}>${esc(p.title)}</option>`).join("")}
        </select></label>
        <p class="st-line voice">Two minutes is a start, not a failure.</p>`;
    } else if (view === "run" && run) {
      const fumes = run.size === "fumes";
      h += `<span class="st-lab">${esc(SIZES[run.size].name)} · ${SIZES[run.size].minutes} min · ${esc(run.title)}</span>
        <div class="st-clock" data-st-left aria-live="off"></div><div class="st-clock-sub" data-st-sub></div>
        <div class="st-bar" aria-hidden="true"><i data-st-bar></i></div>
        ${run.question ? `<div class="st-q"><b>Answer this first</b>${esc(run.question)}</div>` : ""}
        ${fumes ? `<textarea data-st-jot placeholder="One sentence. Any sentence." aria-label="Your sentence">${esc(run.jot || "")}</textarea>` : ""}
        ${run.link ? `<a class="st-btn${fumes ? "" : " solid"}" href="${esc(run.link)}" target="_blank" rel="noopener">${run.kind === "wufr" ? "Open the worksheet ↗" : "Open the draft ↗"}</a>` : ""}
        <button class="st-btn${fumes || !run.link ? " solid" : ""}" type="button" data-st-done>Done for now</button>
        <p class="st-line voice" style="text-align:center">If it's flowing, ignore the clock.</p>`;
    } else {
      const d = lastDone || {};
      h += `<span class="st-lab">${d.m || 0} ${d.m === 1 ? "minute" : "minutes"} on ${esc(d.title || "the page")}</span>
        <h2>What comes next?</h2>
        <textarea data-st-next placeholder="One line for next time" aria-label="What comes next"></textarea>
        <button class="st-btn solid" type="button" data-st-leave>Leave it for next time</button>
        <button class="st-btn" type="button" data-st-close>Skip, I know where I am</button>
        <p class="st-line voice">${esc(doneLine(d.m || 0))}</p>`;
    }
    dlg.innerHTML = h + "</div>";
    if (view === "stop") dlg.querySelector("[data-st-next]")?.focus();
  }

  const doneLine = (m) => m <= 3 ? "A sentence more than the blank page had." : m < 20 ? `${m} minutes more than the blank page had.` : "A proper sitting. Writing's in the Ledger.";

  dlg.addEventListener("change", (e) => {
    if (e.target.matches("[data-st-pick]")) { pickId = e.target.value || null; drawSheet(); }
  });
  dlg.addEventListener("input", (e) => {
    if (e.target.matches("[data-st-jot]")) { const r = readRun(); if (r) writeRun({ ...r, jot: e.target.value }); }
  });
  dlg.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if ("stClose" in b.dataset) dlg.close();
    else if (b.dataset.stSize) begin(b.dataset.stSize);
    else if ("stDone" in b.dataset) finish();
    else if ("stLeave" in b.dataset) leave();
  });

  function begin(size) {
    const s = current(), mins = SIZES[size].minutes, t0 = Date.now();
    const run = { t0, size, minutes: mins, kind: s.kind, title: s.title, question: s.question, link: s.link,
      piece: s.piece ? { id: s.piece.id, title: s.piece.title } : null };
    writeRun(run);
    focus.set("running", { start: new Date(t0).toISOString(), minutes: mins }); // the Breather waits while it's on
    try { // a soft bell at the end, in the Focus Room's own alert; the tap on Start is what lets it sound
      AU = AU || createAudio({ vol: 0.7, duck: false, levels: {}, alertFocus: "bell", alertBreak: "marimba", alertVol: 0.75, alertFade: false, alertRepeat: false, ...(focus.get("settings") || {}), alertRepeat: false });
      const ctx = AU.ac(); chimeH = AU.ring(ctx.currentTime + mins * 60, "focus");
    } catch { chimeH = null; }
    if (run.link && size !== "fumes") window.open(run.link, "_blank", "noopener");
    view = "run"; drawSheet(); startTicking(); paint();
  }

  function finish() {
    const run = readRun(); if (!run) { dlg.close(); return; }
    const endedAt = Date.now();
    const entry = logEntry({ startedAt: run.t0, endedAt, size: run.size, piece: run.piece });
    focus.set("log/" + entry.t, entry);
    if (focus.get("running")) focus.remove("running");
    try { chimeH?.cancel(); } catch {} chimeH = null;
    const s = runSetUp(run);
    const jot = dlg.querySelector("[data-st-jot]")?.value ?? run.jot;
    if (jot && jot.trim()) {
      const row = s.kind === "wufr" ? desk.get("pickup/wufr") : desk.get("pieces/" + s.piece?.id);
      const next = withJot(row, jot);
      if (next) { saveRow(s, { jots: next.jots }); navigator.clipboard?.writeText(jot.trim()).catch(() => {}); }
    }
    writeRun(null); clearInterval(tickT); tickT = null;
    lastDone = { m: entry.m, title: run.title, run };
    view = "stop"; drawSheet(); paint();
  }

  // The set-up a finished run writes back to: its own piece, or the worksheet.
  const runSetUp = (run) => run.kind === "wufr" ? { kind: "wufr" } : { kind: "piece", piece: run.piece ? { id: run.piece.id, ...(desk.get("pieces/" + run.piece.id) || {}) } : null };

  function leave() {
    const line = dlg.querySelector("[data-st-next]")?.value || "";
    const run = lastDone?.run;
    if (run) {
      const s = runSetUp(run), at = new Date().toISOString();
      if (s.kind === "wufr") { const r = wufrWithPickup(desk.get("pickup/wufr"), line, at); if (r) desk.set("pickup/wufr", r); }
      else if (s.piece) { const r = withPickup(desk.get("pieces/" + s.piece.id), line, at); if (r) { desk.set("pieces/" + s.piece.id, r); mirrorSoon("desk"); } }
    }
    dlg.close();
  }

  // ---------- the clock ----------
  function tick() {
    const run = readRun(); if (!run) return;
    const left = run.t0 + run.minutes * 60e3 - Date.now();
    dlg.querySelectorAll("[data-st-left]").forEach((el) => { el.textContent = clockText(left); });
    host.querySelectorAll("[data-st-left]").forEach((el) => { el.textContent = left > 0 ? `${clockText(left)} left` : `Time's up. Stop or keep going: both count.`; });
    const sub = dlg.querySelector("[data-st-sub]");
    if (sub) sub.textContent = left > 0 ? `of ${run.minutes} minutes` : "Time's up. Stop here or keep going; both count.";
    const bar = dlg.querySelector("[data-st-bar]");
    if (bar) bar.style.transform = `scaleX(${Math.min(1, Math.max(0, 1 - left / (run.minutes * 60e3)))})`;
  }
  function startTicking() { clearInterval(tickT); tick(); tickT = setInterval(tick, 1000); }
  // The card's own "left" line keeps time even with the sheet closed.
  setInterval(() => { if (readRun() && !dlg.open) tick(); }, 15e3);

  alfred.subscribe(paint); desk.subscribe(paint); focus.subscribe(paint);
  setInterval(paint, 5 * 60e3); // the card comes and goes with the block
  paint();
  return { paint, open: openSheet };
}
