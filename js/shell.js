// Shared chrome for every app: a small sync-status pill, plus a sheet for
// signing in with an emailed link, backups and signing out.

import { openStore, STATUS_TEXT, currentUser, sendCode, signInWithPassword, setPassword, signOut, onAuthChange, exportBackup, importBackup, storageReport, STORAGE_LIMIT } from "./sync.js";
import { iconSvg } from "./icons.js";
import { DATA_APPS, ROOMS } from "./registry.js";
import { startWhimsy, arriveThroughDoors, openTouches } from "./whimsy.js";
import { mountBanner } from "./fx-banner.js";


const CSS = `
.al-pill{position:fixed;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:9999;display:flex;align-items:center;gap:6px;
  font:500 12px/1 system-ui,-apple-system,sans-serif;padding:7px 11px;border-radius:999px;border:1px solid var(--al-line);
  background:var(--al-bg);color:var(--al-ink);font-family:var(--body,system-ui);box-shadow:0 2px 10px rgba(0,0,0,.12);cursor:pointer}
.al-dot{width:8px;height:8px;border-radius:50%;background:var(--al-dot)}
/* All well: shrink to a quiet dot that still opens the account sheet. Anything wrong: the full pill. */
.al-pill.quiet{padding:0;width:28px;height:28px;justify-content:center;opacity:.7;box-shadow:none}
.al-pill.quiet .al-txt{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.al-pill.quiet:hover,.al-pill.quiet:focus-visible{opacity:1}
.eyebrow[data-today]{display:block}
.al-sheet{position:fixed;inset:0;z-index:10000;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.35)}
.al-sheet[hidden]{display:none}
.al-card{width:min(420px,100%);margin:0 0 env(safe-area-inset-bottom);background:var(--al-bg);color:var(--al-ink);
  border-radius:16px 16px 0 0;padding:20px 16px 24px;font:15px/1.45 system-ui,-apple-system,sans-serif;display:flex;flex-direction:column;gap:12px}
@media (min-width:600px){.al-sheet{align-items:center}.al-card{border-radius:16px}}
.al-card h2{margin:0;font-size:17px}
.al-card p{margin:0;color:var(--al-soft)}
.al-card input{font:inherit;padding:10px 12px;border-radius:10px;border:1px solid var(--al-line);background:transparent;color:inherit}
.al-row{display:flex;gap:8px;flex-wrap:wrap}
.al-btn{font:inherit;padding:10px 14px;border-radius:10px;border:1px solid var(--al-line);background:transparent;color:inherit;cursor:pointer}
.al-btn.primary{background:var(--al-ink);color:var(--al-bg);border-color:var(--al-ink)}
.al-err{color:#b3261e}
.al-store{font-size:13px;opacity:.75;margin:10px 0 0}
.al-mark{display:inline-block;width:.95em;height:.95em;margin-right:.32em;vertical-align:-.08em;color:var(--green,currentColor)}
.al-mark svg{display:block;width:100%;height:100%}
.al-pill,.al-card{--al-bg:var(--paper,#fbf8f2);--al-ink:var(--ink,#22201c);--al-soft:var(--muted,#6b655b);--al-line:var(--line,#d9d2c5)}
`;

const DOT = { saved: "#3f8f5b", pending: "#c79a2b", syncing: "#c79a2b", offline: "#9a9385", "signed-out": "#b3261e", error: "#b3261e", starting: "#9a9385" };

/** Add the status pill and account sheet to the page. `app` is this page's store name, or null for the hub. */
export function mountShell(app) {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  startWhimsy();          // the touches' switches (js/whimsy.js)
  arriveThroughDoors();   // if we came from the Study through its doors, open them

  // The room's icon beside each header title, matching its door in the Study.
  const icon = iconSvg(app);
  if (icon) for (const h1 of document.querySelectorAll("header h1")) {
    if (h1.querySelector(".al-mark")) continue;
    const mark = document.createElement("span");
    mark.className = "al-mark";
    mark.style.viewTransitionName = "mark-" + app; // travels from its door in the Study
    mark.innerHTML = icon;
    h1.prepend(mark);
  }

  // The room's colour, its banner and the slim bar (whimsy "room-colours"; shows only while that switch is on).
  if (app) mountBanner(app, { icon });

  // Any element marked data-today shows the long date, the same way in every room.
  const longDate = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  for (const el of document.querySelectorAll("[data-today]")) if (!el.textContent) el.textContent = longDate;

  const spacer = document.createElement("div"); // keeps the pill clear of the page's last line
  spacer.style.height = "56px";
  document.body.appendChild(spacer);

  const pill = document.createElement("button");
  pill.className = "al-pill";
  pill.type = "button";
  pill.innerHTML = '<span class="al-dot"></span><span class="al-txt"></span>';
  document.body.appendChild(pill);

  const sheet = document.createElement("div");
  sheet.className = "al-sheet";
  sheet.hidden = true;
  sheet.innerHTML = '<div class="al-card" role="dialog" aria-modal="true" aria-label="Account and sync"></div>';
  document.body.appendChild(sheet);
  const card = sheet.firstElementChild;
  sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.hidden = true; });

  const show = (status) => {
    pill.querySelector(".al-txt").textContent = STATUS_TEXT[status] || status;
    pill.classList.toggle("quiet", status === "saved");
    pill.title = STATUS_TEXT[status] || status;
    pill.style.setProperty("--al-dot", DOT[status] || "#9a9385");
  };
  openStore(app || "study").onStatus(show);

  pill.onclick = async () => { flash = ""; await renderSheet(); sheet.hidden = false; };
  onAuthChange(() => { if (!sheet.hidden) renderSheet(); });
  // The emailed link signs in wherever it opens, usually a new tab. When you come back to this one,
  // check again so the "check your email" card turns into "Signed in" by itself.
  const recheck = () => { if (!sheet.hidden && document.visibilityState === "visible") renderSheet(); };
  document.addEventListener("visibilitychange", recheck);
  window.addEventListener("focus", recheck);

  let email = "";
  let flash = ""; // a short confirmation that survives re-renders until the sheet changes step or closes
  async function renderSheet(step = null, err = "") {
    const user = await currentUser();
    const errHtml = (err ? `<p class="al-err">${escapeHtml(err)}</p>` : "") + (flash ? `<p>${escapeHtml(flash)}</p>` : "");
    if (user && step === "password") {
      card.innerHTML = `<h2>Set a password</h2><p>Then you can sign in on any device with ${escapeHtml(user.email || "your email")} and this password, no email needed.</p>
        <input type="password" autocomplete="new-password" placeholder="New password (8+ characters)" data-f="newpw">${errHtml}
        <div class="al-row"><button class="al-btn" data-a="back">Cancel</button><button class="al-btn primary" data-a="setpw">Save password</button></div>`;
    } else if (user) {
      card.innerHTML = `<h2>Signed in</h2><p>${escapeHtml(user.email || "")}. Everything saves automatically and syncs to your other devices.</p>
        <div class="al-row"><button class="al-btn" data-a="export">Export backup</button>
        <label class="al-btn">Restore backup<input type="file" accept="application/json" hidden data-a="import"></label></div>
        ${storageHtml()}
        <div class="al-row"><button class="al-btn" data-a="password">Set or change password</button><button class="al-btn" data-a="touches">Touches</button></div>
        ${errHtml}<div class="al-row"><button class="al-btn" data-a="signout">Sign out</button><button class="al-btn primary" data-a="close">Done</button></div>`;
    } else if (step === "sent") {
      card.innerHTML = `<h2>Check your email</h2><p>We've sent a sign-in link to ${escapeHtml(email)}. Open it on this device and you'll be signed in. You can close this.</p>
        ${errHtml}<div class="al-row"><button class="al-btn" data-a="back">Use a different email</button><button class="al-btn primary" data-a="close">Done</button></div>`;
    } else {
      card.innerHTML = `<h2>Sign in to sync</h2><p>Until you sign in, entries are kept on this device only.</p>
        <input type="email" autocomplete="email" placeholder="Email" data-f="email" value="${escapeHtml(email)}">
        <input type="password" autocomplete="current-password" placeholder="Password (leave blank for an emailed link)" data-f="pw">${errHtml}
        ${storageHtml()}
        <div class="al-row"><button class="al-btn" data-a="close">Not now</button><button class="al-btn primary" data-a="send">Sign in</button></div>`;
    }
    card.querySelector("input")?.focus();
  }

  card.addEventListener("click", async (e) => {
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (!a || a === "import") return;
    flash = "";
    try {
      if (a === "close") sheet.hidden = true;
      if (a === "back") renderSheet();
      if (a === "send") {
        email = card.querySelector('[data-f="email"]').value.trim();
        const pw = card.querySelector('[data-f="pw"]').value;
        if (pw) { await signInWithPassword(email, pw); sheet.hidden = true; }
        else { await sendCode(email); renderSheet("sent"); }
      }
      if (a === "password") renderSheet("password");
      if (a === "touches") { sheet.hidden = true; openTouches(); }
      if (a === "setpw") { await setPassword(card.querySelector('[data-f="newpw"]').value); flash = "Password saved."; await renderSheet(); }
      if (a === "signout") { await signOut(); renderSheet(); }
      if (a === "export") exportBackup(DATA_APPS);
    } catch (err) {
      renderSheet(a === "setpw" ? "password" : null, err.message || "Something went wrong. Try again.");
    }
  });
  // Enter in any box presses the card's main button.
  card.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches("input")) { e.preventDefault(); card.querySelector(".al-btn.primary")?.click(); }
  });
  card.addEventListener("change", async (e) => {
    if (e.target.dataset.a !== "import" || !e.target.files[0]) return;
    try { await importBackup(e.target.files[0]); flash = "Backup restored."; await renderSheet(null, ""); }
    catch { renderSheet(null, "That file isn't an Alfred backup."); }
  });
}

/** One line on this device's offline copy: how full, the biggest room, and anything not yet sent. */
function storageHtml() {
  let r;
  try { r = storageReport(); } catch { return ""; }
  const mb = (b) => (b / 1048576 < 0.1 ? "under 0.1" : (b / 1048576).toFixed(1));
  const pct = Math.round((r.bytes / STORAGE_LIMIT) * 100);
  const top = r.byApp[0];
  const name = top ? (ROOMS.find((x) => x.store === top.app)?.short || top.app) : "";
  const parts = [`Offline copy on this device: ${mb(r.bytes)} MB of about 5 MB (${pct}%)${top ? `, the most in ${escapeHtml(name)} (${mb(top.bytes)} MB)` : ""}.`];
  parts.push(r.waiting ? `${r.waiting} change${r.waiting === 1 ? "" : "s"} waiting to send.` : "Nothing waiting to send.");
  const warn = r.trouble ? `<p class="al-store">The last save on this device didn't fit (${escapeHtml(new Date(r.trouble.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }))}). Everything still syncs while you're online, but this device's offline copy may be behind.</p>`
    : pct >= 80 ? `<p class="al-store">Getting full. Online, nothing is lost; offline, new changes may not be kept.</p>` : "";
  return `<p class="al-store">${parts.join(" ")}</p>${warn}`;
}

function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
