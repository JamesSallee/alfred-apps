// The Journal, inside the Writing Desk (desk.html#journal). Its own private app, "journal" (see DATA.md).
// Writing needs no passphrase (entries go into a "drop box" only the passphrase opens); reading does.
// The lock, the encryption and the sums are in js/journal-core.js; this file is the page.
//
// Privacy rules this file keeps:
//   • The journal key and the decrypted entries live only in this module's memory, and are dropped on lock.
//   • Only ciphertext is handed to the sync layer (and so to localStorage, the offline queue and Supabase).
//   • It locks when James leaves the Journal, when the page is hidden (phone put down, tab switched) and when idle.
//   • Nothing written here is sent anywhere else: prompts are made in the page, search runs in memory.

import { esc } from "./ui.js";
import { openStore, supabase, currentUser } from "./sync.js";
import { today } from "./dates.js";
import { activeHabits, tickJournal } from "./rooms.js";
import { JOURNAL_PROMPTS } from "./whimsy-data.js";
import {
  createJournal, unlock, changePassphrase, newRecovery, sealEntry, openEntry, newEntryId, suggestWords,
  onThisDay, search, recentPlaces, monthGrid, shiftMonth, stripEvents, stripTicks, sky, pickPrompt,
  sealPhoto, openPhoto, fitSize, newPhotoId, PHOTO_EDGE, THUMB_EDGE, backupPhotoName, backupCheckSummary, backupCheckLine,
  makeDropBox, dropKeyFor, sealDropped, openDropped, aesKey, b64, unb64, formatHtml, plainOf, applyMark, withHeadline, HEADLINE_MAX,
} from "./journal-core.js";
import { readZip, oldEntries } from "./journal-import.js";
import { writeZip, exportJson, bookHtml, yearsWritten, offerBook } from "./journal-export.js";

const store = openStore("journal");
const ledger = openStore("ledger");
const alfred = openStore("alfred");     // calendar/<date>: James's own events (never the work calendar)
const wardrobe = openStore("wardrobe"); // settings.location: the town the weather is for

// ---------- in memory only ----------
let key = null;               // CryptoKey, or null when locked
let plain = new Map();        // id -> decrypted entry
let tab = "today", month = today().slice(0, 7), picked = null, query = "";
let editing = null;           // the entry open in the editor
let reading = null;           // the entry open to read (an earlier day), formatted
let shownPrompt = null, idleTimer = null, saveTimer = null, root = null, active = false;
let note = "";               // Alfred's line above the view ("Saved. That counts.")
let aside = false;           // a one-off screen is up (the recovery code, a new passphrase): syncs mustn't redraw over it
let showingCode = false;      // the recovery code is on screen: printing it hides the page, which mustn't wipe it
let picking = false;          // the phone's photo or file picker is open: it hides the page, which mustn't lock it
let importing = false;        // an import is running
let printing = false;         // the print preview is up: it may hide the page, which mustn't lock it
let gen = 0;                  // bumped on every lock, so work started before it can tell
let screen = "front";         // while locked: "front" (writing), "lock" (asking for the passphrase) or "setup"
const photoKeys = new Map();  // photo id -> its own AES key (base64), for photos added while locked

const lockMinutes = () => Number(store.get("settings")?.lockMinutes) || 5;
const rows = () => store.list("entries/").map((x) => ({ id: x.key.slice(8), ...x.value }));
const entries = () => [...plain.values()];
const fresh = () => store.status === "saved" || store.status === "pending";
const dayLong = (d) => new Date(d + "T12:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const dayShort = (d) => new Date(d + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const timeOf = (ms) => ms ? new Date(ms).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" }) : "";

// ---------- mounting ----------

/** Show the Journal in `el` (locked: the writing page, or the passphrase). Returns nothing; call leaveJournal() to hide and lock it. */
export function enterJournal(el) {
  root = el; active = true;
  if (!root.dataset.wired) wire();
  key ? render() : renderFront();
}
export function leaveJournal() { active = false; lock(); }

function wire() {
  root.dataset.wired = "1";
  document.addEventListener("visibilitychange", () => { 
    if (document.visibilityState === "hidden") { if (!showingCode && !picking && !importing && !printing) lock(); }
    else picking = false; // back from the picker (or it was cancelled)
  });
  window.addEventListener("pagehide", () => { showingCode = false; lock(); });
  for (const ev of ["pointerdown", "keydown", "input", "scroll"]) document.addEventListener(ev, nudgeIdle, { passive: true });
  // Locked, only the setup screen waits on the store (for the keys row to arrive); the writing page and the
  // passphrase box are never redrawn under James's fingers.
  store.subscribe(() => { if (!active) return; if (key) refresh(); else if (!busy && screen === "setup") renderFront(); });
  root.addEventListener("click", onClick);
  root.addEventListener("input", onInput);
  root.addEventListener("submit", onSubmit);
  root.addEventListener("change", onChange);
}

function nudgeIdle() {
  clearTimeout(idleTimer);
  if (key || editing) idleTimer = setTimeout(() => importing ? nudgeIdle() : lock(), lockMinutes() * 60e3);
}

/** Forget the key and everything decrypted, and wipe the page. */
function lock() {
  flushSave();
  gen++;
  key = null; plain = new Map(); editing = null; reading = null; photoKeys.clear(); shownPrompt = null; query = ""; note = ""; showingCode = false; aside = false; picking = false; importing = false;
  for (const u of photoUrls.values()) URL.revokeObjectURL(u);
  photoUrls.clear();
  clearTimeout(idleTimer);
  if (root) { root.innerHTML = ""; if (active) renderFront(); }
}

// ---------- the lock screen and setup ----------

let busy = false;

/** Locked: the writing page, if the journal has its drop box; otherwise the passphrase (or setup). */
function renderFront(n = null) {
  if (!root || key) return;
  const keys = store.get("keys");
  if (!keys) return renderSetupGate();
  if (!keys.drop) return renderLock("", "Open it once with your passphrase, and from then on you can write without it.");
  if (editing) return renderEditor();
  if (n !== null) note = n;
  screen = "front"; aside = false;
  const t = today(), count = rows().filter((r) => r.date === t).length;
  root.innerHTML = `
    ${note ? `<p class="voice j-note">${esc(note)}</p>` : ""}
    <section class="card j-today">
      <span class="eyebrow">${esc(dayLong(t))}</span>
      <form class="j-oneline" data-form="oneline">
        <label class="label" for="jOne">One line for today</label>
        <div class="row"><input id="jOne" maxlength="400" placeholder="Long day. Good soup." autocomplete="off"><button class="btn solid" type="submit">Save</button></div>
      </form>
      <div class="row"><button class="btn brass" type="button" data-act="new">Write an entry</button></div>
      <p class="muted">${count ? `${count === 1 ? "One entry" : `${count} entries`} today, locked away.` : "Anything you write here is locked the moment it's saved."} Reading needs the passphrase.</p>
    </section>
    <div class="row j-readrow"><button class="btn" type="button" data-act="read">Read the journal</button></div>`;
}

function renderLock(msg = "", why = "") {
  if (!root || key) return;
  const keys = store.get("keys");
  if (!keys) return renderSetupGate();
  screen = "lock";
  root.innerHTML = `
    <form class="j-lock card" data-form="unlock" autocomplete="off">
      <h2>The Journal</h2>
      <p class="voice">${esc(why || "Locked, as it should be.")}</p>
      <label class="label" for="jPass">Passphrase</label>
      <input id="jPass" type="password" autocomplete="current-password" required autofocus>
      <div class="row"><button class="btn solid" type="submit">Open</button></div>
      <p class="j-err" role="alert">${esc(msg)}</p>
      <p class="muted">Forgotten it? Type the recovery code from the printed page instead, dashes or not.</p>
      ${keys.drop ? `<div class="row"><button class="link" type="button" data-act="front">← Back to writing</button></div>` : ""}
    </form>`;
  root.querySelector("#jPass")?.focus();
}

function renderSetupGate() {
  screen = "setup";
  if (!fresh()) {
    root.innerHTML = `<div class="j-lock card"><h2>The Journal</h2>
      <p>${store.status === "signed-out" ? "Sign in first (the dot in the corner), so the Journal can check whether it already exists." : "Checking whether the Journal already exists. This needs a connection the first time."}</p></div>`;
    return;
  }
  root.innerHTML = `
    <form class="j-lock card" data-form="setup" autocomplete="off">
      <h2>Set up the Journal</h2>
      <p>Everything you write here is locked with a passphrase before it leaves this page. Supabase, the backups and Alfred only ever see scrambled text.</p>
      <p><b>Pick four or five random words you can picture</b>, like <i>kettle walrus gravel lantern plum</i>. Not a lyric, a quote, a name or a date: easy for you to remember, hard for anyone to guess.</p>
      <div class="row"><button class="btn quiet" type="button" data-act="suggest">Suggest some words</button><span class="j-sugg" id="jSugg"></span></div>
      <label class="label" for="jNew">Passphrase</label>
      <input id="jNew" type="password" autocomplete="new-password" minlength="12" required>
      <label class="label" for="jNew2">The same again</label>
      <input id="jNew2" type="password" autocomplete="new-password" required>
      <label class="tick"><input type="checkbox" id="jUnderstand" required> I understand: if I forget the passphrase and lose the recovery code, the entries are gone for good. Nobody can reset or read them, not Alfred, not Supabase.</label>
      <div class="row"><button class="btn solid" type="submit">Lock it and start</button></div>
      <p class="j-err" role="alert"></p>
    </form>`;
}

function renderRecoveryCode(code, then) {
  showingCode = true; aside = true;
  root.innerHTML = `
    <div class="j-lock card">
      <h2>Your recovery code</h2>
      <p>Print this and keep it with the house papers. If you forget the passphrase, this code opens the Journal and lets you set a new one.</p>
      <p class="j-code" id="jCode">${esc(code)}</p>
      <p class="muted">It is shown once and never stored where it can be read. You can make a new one later from the Journal's menu, which retires this one.</p>
      <div class="row"><button class="btn" type="button" data-act="print-code">Print it</button><button class="btn quiet" type="button" data-act="copy-code">Copy it</button><span class="muted" id="jCopied" aria-live="polite"></span></div>
      <label class="tick"><input type="checkbox" id="jKept"> I've printed it or written it down</label>
      <div class="row"><button class="btn solid" type="button" data-act="code-done" disabled>Carry on</button></div>
    </div>
    <div class="j-print" aria-hidden="true"><h1>The Journal: recovery code</h1><p class="j-code">${esc(code)}</p>
      <p>Made ${esc(dayLong(today()))}. Type it on the Journal's lock screen in place of the passphrase. Keep it somewhere safe.</p></div>`;
  root.querySelector("#jKept").addEventListener("change", (e) => { root.querySelector('[data-act="code-done"]').disabled = !e.target.checked; });
  root.querySelector('[data-act="code-done"]').onclick = () => { showingCode = false; code = null; then(); };
}

function renderNewPassphrase(reason) {
  editing = null; aside = true;
  root.innerHTML = `
    <form class="j-lock card" data-form="repass" autocomplete="off">
      <h2>A new passphrase</h2>
      <p>${esc(reason)}</p>
      <div class="row"><button class="btn quiet" type="button" data-act="suggest">Suggest some words</button><span class="j-sugg" id="jSugg"></span></div>
      <label class="label" for="jNew">New passphrase</label>
      <input id="jNew" type="password" autocomplete="new-password" minlength="12" required>
      <label class="label" for="jNew2">The same again</label>
      <input id="jNew2" type="password" autocomplete="new-password" required>
      <div class="row"><button class="btn solid" type="submit">Use this one</button><button class="btn quiet" type="button" data-act="home">Not now</button></div>
      <p class="j-err" role="alert"></p>
    </form>`;
}

async function onSubmit(e) {
  const form = e.target.closest("form[data-form]");
  if (!form) return;
  e.preventDefault();
  const err = form.querySelector(".j-err");
  const say = (t) => { if (err) err.textContent = t; };
  const btn = form.querySelector('[type="submit"]');
  if (form.dataset.form === "oneline") {
    // The one-line day: one sentence, saved with one tap. A full entry with the day's strip; ticks the Ledger like any other.
    const text = form.querySelector("#jOne").value.trim();
    if (!text) return;
    btn.disabled = true;
    await save(await startEntry(today(), text, true));
    key ? render("Saved. That counts.") : renderFront("Saved and locked away. That counts.");
    return;
  }
  if (form.dataset.form === "unlock") {
    const secret = form.querySelector("#jPass").value;
    busy = true; btn.disabled = true; say(""); btn.textContent = "Opening…";
    try {
      const got = await unlock(store.get("keys"), secret);
      if (!got) { btn.disabled = false; btn.textContent = "Open"; return say("That doesn't open it. Check for a typo and try again."); }
      key = got.key; screen = "front";
      const keys = store.get("keys");
      if (!keys.drop) store.set("keys", { ...keys, drop: await makeDropBox(key) }); // writing without the passphrase, from now on
      await refresh(true);
      nudgeIdle();
      tick();
      if (got.by === "code") renderNewPassphrase("You opened the Journal with the recovery code. Set a new passphrase now, so the old one stops working.");
      else render();
    } finally { busy = false; }
    return;
  }
  const a = form.querySelector("#jNew").value, b = form.querySelector("#jNew2").value;
  if (a.length < 12) return say("Make it at least 12 characters: four or five words does it.");
  if (a !== b) return say("Those two don't match.");
  btn.disabled = true; btn.textContent = "Locking…";
  if (form.dataset.form === "setup") {
    if (store.get("keys")) { lock(); return; } // another device set it up meanwhile
    const made = await createJournal(a);
    store.set("keys", made.keys);
    key = made.key;
    nudgeIdle();
    renderRecoveryCode(made.code, render);
  } else if (form.dataset.form === "repass") {
    store.set("keys", await changePassphrase(store.get("keys"), key, a));
    render("New passphrase set. Use it from now on.");
  }
}

// ---------- decrypting ----------

/** Bring the in-memory entries in line with the store: decrypt new or changed rows, drop deleted ones. */
async function refresh(quiet = false) {
  if (!key) return;
  const k = key, seen = new Set();
  for (const r of rows()) {
    seen.add(r.id);
    const had = plain.get(r.id);
    if (had && had.updated === r.updated) continue;
    if (editing?.id === r.id) continue; // the open entry is ours
    try {
      if (r.epk) {
        // Written while locked: open it with the journal's private key, then re-seal it like any other entry.
        const { entry } = await openDropped(k, store.get("keys"), r.id, r);
        const { id, date, updated, ...body } = entry;
        if (key !== k) return;
        const row = await sealEntry(k, id, date, body, updated);
        store.set(`entries/${id}`, row);
        plain.set(id, withHeadline({ ...entry, updated: row.updated }));
      } else plain.set(r.id, withHeadline(await openEntry(k, r.id, r)));
      for (const ph of plain.get(r.id)?.photos || []) if (ph.k) photoKeys.set(ph.id, ph.k);
    } catch { /* not readable with this key: leave it out */ }
  }
  if (key !== k) return; // locked while we worked
  for (const id of plain.keys()) if (!seen.has(id) && editing?.id !== id) plain.delete(id);
  if (!quiet && !editing && !importing && !aside) render();
}

// ---------- the open Journal ----------

function render(n = null) {
  if (!root || !key) return;
  aside = false;
  if (n !== null) note = n; // a note stays until the next tap, so a sync arriving just after doesn't wipe it
  if (editing) return renderEditor();
  if (reading) return renderReading();
  const t = today();
  root.innerHTML = `
    <div class="j-bar">
      <div class="chips" role="tablist" aria-label="The Journal">
        ${[["today", "Today"], ["month", "Calendar"], ["search", "Search"]].map(([id, lab]) =>
          `<button class="chip" type="button" role="tab" aria-selected="${tab === id}" aria-pressed="${tab === id}" data-tab="${id}">${lab}</button>`).join("")}
      </div>
      <div class="row"><button class="btn quiet" type="button" data-act="menu" aria-expanded="false">Settings</button><button class="btn" type="button" data-act="lock">Lock</button></div>
    </div>
    <div class="j-menu card" hidden>${menuHtml()}</div>
    ${note ? `<p class="voice j-note">${esc(note)}</p>` : ""}
    <div class="j-view">${tab === "month" ? monthHtml() : tab === "search" ? searchHtml() : todayHtml(t)}</div>`;
  if (tab === "search") { const s = root.querySelector("#jSearch"); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
}

function menuHtml() {
  const m = lockMinutes();
  return `<h3>Settings</h3>
    <label class="f"><span class="label">Lock after this long untouched</span>
      <select id="jLockMin">${[2, 5, 10, 15].map((n) => `<option value="${n}"${n === m ? " selected" : ""}>${n} minutes</option>`).join("")}</select></label>
    <div class="row"><button class="btn quiet" type="button" data-act="repass">Change the passphrase</button>
    <button class="btn quiet" type="button" data-act="recode">Make a new recovery code</button></div>
    <p class="muted">A new recovery code retires the old one. The passphrase still works either way.</p>
    <h3>Bring in the old journal</h3>
    <p class="muted">Pick the JSON export (a .zip). It's read and locked here on the phone, then saved like any entry. Entries already brought in are skipped, so it's safe to run twice. Videos and audio stay behind.</p>
    <div class="row"><button class="btn quiet" type="button" data-act="import">Choose the export…</button></div>
    <input type="file" id="jZip" accept=".zip,application/zip" hidden>
    <h3>Take it with you</h3>
    <p class="muted">Both are made here on the phone from the unlocked pages. Nothing is uploaded or kept.</p>
    <div class="row"><button class="btn quiet" type="button" data-act="download">Download my journal</button></div>
    ${yearsWritten(entries()).length ? `<div class="row"><select id="jBookYear" aria-label="Which year">${yearsWritten(entries()).map((y) => `<option>${y}</option>`).join("")}</select>
      <button class="btn quiet" type="button" data-act="book">Print a year</button></div>
    <p class="muted">Opens the print page: choose "Save as PDF" for a book-ready file (6 × 9 inch pages).</p>` : ""}
    <h3>Check a backup</h3>
    <p class="muted">The NAS keeps a weekly copy of your photos, still locked. Pick the files in its journal folder (on a computer, open the folder and select them all) and each is opened here with your key, to prove the copy would bring them back. Nothing is uploaded, saved or changed.</p>
    <div class="row"><button class="btn quiet" type="button" data-act="check">Choose the copies…</button></div>
    <input type="file" id="jCheck" multiple hidden>`;
}

function card(e, { showDate = true } = {}) {
  const first = plainOf(String(e.text || "").trim()).split("\n")[0] || (e.title ? "" : "(nothing written yet)");
  const n = (e.photos || []).length;
  const meta = [showDate ? dayShort(e.date) : timeOf(e.created), e.place, n ? `${n} photo${n > 1 ? "s" : ""}` : "", e.shared ? "Shared with Alfred" : ""].filter(Boolean).join(" · ");
  return `<button class="j-entry" type="button" data-open="${esc(e.id)}">
    <span class="j-meta">${esc(meta)}</span>${e.title ? `<span class="j-headline">${esc(e.title)}</span>` : ""}${first ? `<span class="j-first">${esc(first.length > 160 ? first.slice(0, 157) + "…" : first)}</span>` : ""}</button>`;
}

function todayHtml(t) {
  const mine = entries().filter((e) => e.date === t).sort((a, b) => (a.created || 0) - (b.created || 0));
  const back = onThisDay(entries(), t);
  const years = [...new Set(back.map((e) => e.date.slice(0, 4)))];
  return `
    <section class="card j-today">
      <span class="eyebrow">${esc(dayLong(t))}</span>
      <form class="j-oneline" data-form="oneline">
        <label class="label" for="jOne">One line for today</label>
        <div class="row"><input id="jOne" maxlength="400" placeholder="Long day. Good soup." autocomplete="off"><button class="btn solid" type="submit">Save</button></div>
      </form>
      ${mine.length ? `<div class="j-list">${mine.map((e) => card(e, { showDate: false })).join("")}</div>` : ""}
      <div class="row"><button class="btn brass" type="button" data-act="new">Write an entry</button></div>
    </section>
    ${offerBook(t, store.get("settings")?.bookOffered) && entries().some((e) => e.date.startsWith(t.slice(0, 4))) ? `<section class="card j-offer">
      <p class="voice">December. Shall we set ${t.slice(0, 4)} in print?</p>
      <div class="row"><button class="btn brass" type="button" data-act="book" data-year="${t.slice(0, 4)}">Print this year</button>
      <button class="btn quiet" type="button" data-act="book-later">Not this year</button></div></section>` : ""}
    ${back.length ? `<section class="card"><h2>On this day</h2>
      ${years.map((y) => `<div class="j-year"><span class="eyebrow">${y}</span>${back.filter((e) => e.date.startsWith(y)).map((e) => card(e, { showDate: false })).join("")}</div>`).join("")}</section>` : ""}`;
}

function monthHtml() {
  const written = new Set(entries().map((e) => e.date)), t = today();
  const label = new Date(month + "-15T12:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const list = picked ? entries().filter((e) => e.date === picked).sort((a, b) => (a.created || 0) - (b.created || 0)) : [];
  return `<section class="card j-calcard">
    <div class="head"><button class="btn quiet" type="button" data-month="-1" aria-label="Previous month">‹</button><h2>${esc(label)}</h2>
      <button class="btn quiet" type="button" data-month="1" aria-label="Next month">›</button></div>
    <table class="j-cal"><thead><tr>${["M", "T", "W", "T", "F", "S", "S"].map((d) => `<th scope="col">${d}</th>`).join("")}</tr></thead>
    <tbody>${monthGrid(month).map((w) => `<tr>${w.map((d) => d
      ? `<td><button type="button" data-day="${d}" class="${d === t ? "is-today" : ""}${d === picked ? " is-picked" : ""}" aria-label="${esc(dayLong(d))}${written.has(d) ? ", written" : ""}">${+d.slice(8)}${written.has(d) ? '<i aria-hidden="true"></i>' : ""}</button></td>`
      : "<td></td>").join("")}</tr>`).join("")}</tbody></table>
    ${picked ? `<div class="j-picked"><span class="eyebrow">${esc(dayLong(picked))}</span>
      ${list.length ? `<div class="j-list">${list.map((e) => card(e, { showDate: false })).join("")}</div>` : ""}
      <div class="row"><button class="btn quiet" type="button" data-act="new" data-date="${picked}">${list.length ? "Add another" : "Write for this day"}</button></div></div>` : ""}
  </section>`;
}

function searchHtml() {
  const hits = search(entries(), query);
  return `<section class="card">
    <label class="label" for="jSearch">Search every entry</label>
    <input type="search" id="jSearch" value="${esc(query)}" placeholder="A word, a tag or a place" autocomplete="off">
    <p class="muted">Searched here on the phone, in the unlocked pages only. Nothing is kept once it locks.</p>
    <div class="j-list" id="jHits">${hitsHtml(hits)}</div></section>`;
}
const hitsHtml = (hits) => !query.trim() ? "" : hits.length ? hits.slice(0, 60).map((e) => card(e)).join("") : `<p class="muted">Nothing with that in it.</p>`;

// ---------- the editor ----------

async function startEntry(date = today(), text = "", oneLine = false) {
  const id = newEntryId();
  const e = { id, date, created: Date.now(), title: "", text, tags: [], place: "", prompt: "", oneLine, shared: false, weather: null, day: { events: [], ticks: [] } };
  fillContext(e);
  if (!key) Object.defineProperty(e, "drop", { value: await dropKeyFor(store.get("keys").drop.pub), enumerable: false, writable: true });
  if (date === today()) { const w = await weatherNow(); if (w) e.weather = w; }
  return e;
}
/** The day's strip: James's own events and what the Ledger ticked, as they stand now. Editable afterwards. */
function fillContext(e) {
  e.day = { events: stripEvents(alfred.get(`calendar/${e.date}`)), ticks: stripTicks(ledger.get(`days/${e.date}`), activeHabits(ledger)) };
}

function renderEditor() {
  editing.day ||= { events: [], ticks: [] }; editing.day.events ||= []; editing.day.ticks ||= []; // older or imported entries may have none
  const e = editing, places = recentPlaces(entries()).filter((p) => p.toLowerCase() !== String(e.place).toLowerCase());
  const w = e.weather;
  root.innerHTML = `
    <div class="j-bar"><button class="btn quiet" type="button" data-act="done">← Done</button>
      <span class="j-saved muted" id="jSaved" aria-live="polite">${plain.has(e.id) || (!key && store.get(`entries/${e.id}`)) ? "Saved, locked" : ""}</span>
      ${key ? `<button class="btn" type="button" data-act="lock">Lock</button>` : `<span></span>`}</div>
    <article class="card j-page">
      <div class="j-head"><input type="date" id="jDate" value="${esc(e.date)}" max="${today()}" aria-label="The day"><span class="eyebrow">${esc(dayLong(e.date))}</span></div>
      <div class="j-strip" aria-label="The day's context">
        <span class="j-wx">${w ? `${esc(w.temp)}°F, ${esc(w.sky)}` : ""}${w ? ` <button class="j-x" type="button" data-drop="wx" aria-label="Remove the weather">×</button>` : ""}</span>
        <label class="j-place"><span class="sr">Place</span><input id="jPlace" value="${esc(e.place)}" placeholder="Where were you?" autocomplete="off"></label>
        ${places.length ? `<span class="chips j-chips">${places.map((p) => `<button class="chip" type="button" data-place="${esc(p)}">${esc(p)}</button>`).join("")}</span>` : ""}
        ${e.day.events.map((ev, i) => `<span class="j-pill">${esc([ev.time, ev.title].filter(Boolean).join(" "))}<button class="j-x" type="button" data-drop="ev${i}" aria-label="Remove ${esc(ev.title)}">×</button></span>`).join("")}
        ${e.day.ticks.length ? `<span class="j-pill">Ticked: ${esc(e.day.ticks.join(", "))}<button class="j-x" type="button" data-drop="ticks" aria-label="Remove the ticks">×</button></span>` : ""}
      </div>
      ${e.prompt ? `<p class="j-prompt voice">${esc(e.prompt)} <button class="j-x" type="button" data-drop="prompt" aria-label="Remove the prompt">×</button></p>` : ""}
      <label class="sr" for="jTitle">Headline</label>
      <input id="jTitle" class="j-title-in" value="${esc(e.title || "")}" maxlength="${HEADLINE_MAX}" placeholder="A headline, if you like" autocomplete="off" enterkeyhint="next">
      <div class="j-photos" id="jPhotos">${(e.photos || []).map((ph) => `<button type="button" class="j-thumb" data-photo="${esc(ph.id)}" aria-label="Open the photo"><img alt="" data-src="${esc(ph.id)}"></button>`).join("")}
        <button type="button" class="j-addphoto" data-act="add-photo">+ Photo</button>
        <input type="file" id="jPhotoIn" accept="image/*" multiple hidden></div>
      <div class="j-fmt" role="toolbar" aria-label="Formatting">
        <button type="button" data-fmt="b" aria-label="Bold"><b>B</b></button><button type="button" data-fmt="i" aria-label="Italic"><i>I</i></button>
        <button type="button" data-fmt="ul" aria-label="List">• List</button><button type="button" data-fmt="q" aria-label="Quote">“ Quote</button></div>
      <label class="sr" for="jText">The entry</label>
      <textarea id="jText" class="j-text" placeholder="${e.oneLine ? "" : "Dear diary, or not."}">${esc(e.text)}</textarea>
      <div class="row"><button class="btn quiet" type="button" data-act="prompt">Give me a prompt</button></div>
      <label class="f"><span class="label">Tags</span><input id="jTags" value="${esc((e.tags || []).join(", "))}" placeholder="holiday, Mara, piano" autocomplete="off"></label>
      ${key ? "" : `<p class="muted">You can't read this back once you press Done, until you open the journal with the passphrase.</p>`}
      <label class="tick"${key ? "" : " hidden"}><input type="checkbox" id="jShare"${e.shared ? " checked" : ""}> Share this entry with Alfred (he sees the words and the date, nothing else)</label>
      <div class="foot"><span id="jDel"><button class="link" type="button" data-act="delete">Delete this entry</button></span></div>
    </article>`;
  const ta = root.querySelector("#jText");
  if (!e.text && !(e.photos || []).length) ta.focus();
  root.querySelector("#jTitle").addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); ta.focus(); } });
  hydratePhotos(root);
}

function readEditor() {
  const e = editing; if (!e || !root.querySelector("#jText")) return;
  e.text = root.querySelector("#jText").value;
  e.title = root.querySelector("#jTitle").value.trim();
  e.place = root.querySelector("#jPlace").value.trim();
  e.tags = root.querySelector("#jTags").value.split(",").map((s) => s.trim()).filter(Boolean);
  if (e.oneLine && (e.text.includes("\n") || e.text.length > 400)) e.oneLine = false; // grown into a full entry
}

function scheduleSave() {
  const s = root.querySelector("#jSaved"); if (s) s.textContent = "…";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 700);
}
function flushSave() { if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; if (editing) save(); } }

/** Encrypt the open entry and hand the ciphertext to the store. An empty new entry is never saved. */
async function save(e = editing) {
  saveTimer = null;
  if (!e || (!key && !e.drop)) return;
  if (e === editing) readEditor();
  if (!String(e.text).trim() && !e.title && !(e.photos || []).length && !plain.has(e.id) && !store.get(`entries/${e.id}`)) return;
  const { id, date, updated, ...body } = e;
  const row = e.drop ? await sealDropped(e.drop, id, date, body) : await sealEntry(key, id, date, body);
  store.set(`entries/${id}`, row);
  if (e.drop) { const s = root?.querySelector("#jSaved"); if (s && e === editing) s.textContent = "Saved, locked away"; tick(); return; }
  if (!key) return; // locked while it was being sealed: saved, but nothing more is kept in memory
  e.updated = row.updated;
  plain.set(id, { ...e });
  if (e.shared) store.set(`shared/${id}`, { date, ...(e.title ? { title: e.title } : {}), text: e.text, sharedAt: e.sharedAt || Date.now() });
  else if (store.get(`shared/${id}`)) store.remove(`shared/${id}`);
  const s = root?.querySelector("#jSaved"); if (s && e === editing) s.textContent = "Saved, locked";
  tick();
}

/** The Ledger's journal habit for any day with a new entry (js/rooms.js). */
function tick() { try { tickJournal(ledger, store); } catch (err) { console.warn("[journal] ledger tick", err); } }

// ---------- weather (Open-Meteo, the Wardrobe's town; cached half an hour) ----------

async function weatherNow() {
  const loc = wardrobe.get("settings")?.location;
  if (!loc) return null;
  const K = "alfred:journal:wx", k = `${loc.lat},${loc.lon}`;
  try { const c = JSON.parse(localStorage.getItem(K)); if (c && c.k === k && Date.now() - c.at < 30 * 60e3) return c.w; } catch { /* none */ }
  if (!navigator.onLine) return null;
  try {
    const ctl = new AbortController(); setTimeout(() => ctl.abort(), 4000);
    const j = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,weather_code&temperature_unit=fahrenheit&timezone=auto`, { signal: ctl.signal })).json();
    const w = { temp: Math.round(j.current.temperature_2m), sky: sky(j.current.weather_code) };
    try { localStorage.setItem(K, JSON.stringify({ k, at: Date.now(), w })); } catch { /* fine */ }
    return w;
  } catch { return null; }
}

// ---------- taps and typing ----------

async function onClick(ev) {
  const b = ev.target.closest("button"); if (!b || !root.contains(b)) return;
  if (!b.closest(".j-menu")) note = "";
  const d = b.dataset;
  if (d.act === "suggest") { root.querySelector("#jSugg").textContent = suggestWords(5).join(" "); return; }
  if (d.act === "print-code") { window.print(); return; }
  if (d.act === "copy-code") {
    navigator.clipboard?.writeText(root.querySelector("#jCode").textContent)
      .then(() => { root.querySelector("#jCopied").textContent = "Copied. Paste it somewhere safe, then clear it."; })
      .catch(() => { root.querySelector("#jCopied").textContent = "Couldn't copy. Write it down instead."; });
    return;
  }
  if (d.act === "lock") { lock(); return; }
  if (d.act === "read") { flushSave(); editing = null; renderLock(); return; }
  if (d.act === "front") { renderFront(); return; }
  if (!key && !editing && d.act !== "new") return;
  if (d.tab) { tab = d.tab; picked = null; render(); return; }
  if (d.month) { month = shiftMonth(month, +d.month); picked = null; render(); return; }
  if (d.day) { picked = picked === d.day ? null : d.day; render(); return; }
  if (d.open) {
    // Today's entries open ready to write in; an earlier day's opens to read, formatted, with Edit to change it.
    const e = plain.get(d.open); if (!e) return;
    if (e.date === today()) { editing = { ...e }; shownPrompt = editing.prompt || null; renderEditor(); }
    else { reading = e; renderReading(); }
    return;
  }
  if (d.act === "edit" && reading) { editing = { ...reading }; reading = null; shownPrompt = editing.prompt || null; renderEditor(); return; }
  if (d.act === "close-read") { reading = null; render(); return; }
  if (d.photo && reading) { showPhoto(d.photo); return; }
  if (d.fmt && editing) {
    const ta = root.querySelector("#jText");
    const r = applyMark(ta.value, ta.selectionStart, ta.selectionEnd, d.fmt);
    ta.value = r.text; ta.focus(); ta.setSelectionRange(r.start, r.end);
    scheduleSave(); return;
  }
  if (d.act === "new") { editing = await startEntry(d.date || today()); shownPrompt = null; renderEditor(); return; }
  if (d.act === "done" || d.act === "home") {
    const was = editing; flushSave(); editing = null;
    if (key) render(); else renderFront(was && store.get(`entries/${was.id}`) ? "Saved and locked away." : "");
    return;
  }
  if (d.act === "menu") { const m = root.querySelector(".j-menu"); m.hidden = !m.hidden; b.setAttribute("aria-expanded", String(!m.hidden)); return; }
  if (d.act === "repass") { renderNewPassphrase("The old passphrase stops working once you save this. Entries stay as they are."); return; }
  if (d.act === "download") { downloadAll(b); return; }
  if (d.act === "book") { printYear(d.year || root.querySelector("#jBookYear")?.value); return; }
  if (d.act === "book-later") { markOffered(); render(); return; }
  if (d.act === "import") { picking = true; root.querySelector("#jZip").click(); return; }
  if (d.act === "check") { picking = true; root.querySelector("#jCheck").click(); return; }
  if (d.act === "recode") { const r = await newRecovery(store.get("keys"), key); store.set("keys", r.keys); renderRecoveryCode(r.code, () => render("The old recovery code no longer works.")); return; }
  if (!editing) return;
  if (d.act === "prompt") {
    readEditor();
    editing.prompt = shownPrompt = pickPrompt(JOURNAL_PROMPTS, { events: editing.day.events, place: editing.place }, shownPrompt);
    renderEditor(); if (editing.text.trim()) scheduleSave(); return;
  }
  if (d.place) { readEditor(); editing.place = d.place; renderEditor(); scheduleSave(); return; }
  if (d.drop) {
    readEditor();
    if (d.drop === "wx") editing.weather = null;
    else if (d.drop === "ticks") editing.day.ticks = [];
    else if (d.drop === "prompt") editing.prompt = shownPrompt = "";
    else editing.day.events.splice(+d.drop.slice(2), 1);
    renderEditor(); scheduleSave(); return;
  }
  if (d.act === "delete") {
    root.querySelector("#jDel").innerHTML = `Delete it for good? <button class="link" type="button" data-act="delete-yes">Delete</button> <button class="link" type="button" data-act="delete-no">Keep it</button>`;
    return;
  }
  if (d.act === "delete-no") { renderEditor(); return; }
  if (d.act === "add-photo") { picking = true; root.querySelector("#jPhotoIn").click(); return; }
  if (d.photo) { showPhoto(d.photo); return; }
  if (d.act === "delete-yes") {
    clearTimeout(saveTimer); saveTimer = null;
    const id = editing.id;
    dropPhotos((editing.photos || []).map((x) => x.id));
    if (store.get(`entries/${id}`)) store.remove(`entries/${id}`);
    if (store.get(`shared/${id}`)) store.remove(`shared/${id}`);
    plain.delete(id); editing = null; key ? render("Deleted.") : renderFront("Deleted."); return;
  }
}

function onInput(ev) {
  if (ev.target.id === "jSearch") { query = ev.target.value; root.querySelector("#jHits").innerHTML = hitsHtml(search(entries(), query)); return; }
  if (editing && ["jTitle", "jText", "jPlace", "jTags"].includes(ev.target.id)) scheduleSave();
}

async function onChange(ev) {
  if (ev.target.id === "jLockMin") { store.set("settings", { ...(store.get("settings") || {}), lockMinutes: +ev.target.value }); nudgeIdle(); return; }
  if (ev.target.id === "jZip") { picking = false; const f = ev.target.files[0]; if (f) runImport(f); return; }
  if (ev.target.id === "jCheck") { picking = false; const fs = [...ev.target.files]; if (fs.length) checkBackup(fs); return; }
  if (!editing) return;
  if (ev.target.id === "jPhotoIn") {
    picking = false;
    const files = [...ev.target.files]; if (!files.length) return;
    readEditor();
    const e = editing, s = root.querySelector("#jSaved"); if (s) s.textContent = "Adding the photo…";
    for (const f of files) {
      try { (e.photos ||= []).push(await addPhoto(f)); }
      catch (err) { console.warn("[journal] photo", err); if (s) s.textContent = "Couldn't read that photo."; }
    }
    if (editing === e) renderEditor();
    save(e);
    return;
  }
  if (ev.target.id === "jShare") { readEditor(); editing.shared = ev.target.checked; editing.sharedAt = ev.target.checked ? Date.now() : null; save(); return; }
  if (ev.target.id === "jDate" && ev.target.value) {
    // A new day: the old row goes, a new one (bound to the new date) takes its place, with that day's strip.
    readEditor();
    const old = editing.id, had = store.get(`entries/${old}`);
    editing.date = ev.target.value; editing.weather = editing.date === today() ? editing.weather : null; fillContext(editing);
    if (had) { editing.id = newEntryId(); store.remove(`entries/${old}`); if (store.get(`shared/${old}`)) store.remove(`shared/${old}`); plain.delete(old); }
    renderEditor(); if (had) save();
  }
}


// ---------- photos ----------
// Shrunk and re-drawn in the page (so the location and camera details are gone), sealed, then kept in this
// device's cache as ciphertext and uploaded to the private "journal" bucket when there's a connection.
// Decrypted copies exist only as object URLs, and every one is revoked when the Journal locks.

const PHOTO_CACHE = "alfred-journal-photos";
const OUTBOX = "alfred:journal:photo-outbox";
const photoUrls = new Map(); // `${id}-${kind}` -> object URL
const cacheKey = (id, kind) => `/__journal-photo/${id}-${kind}`;
const outbox = () => { try { return JSON.parse(localStorage.getItem(OUTBOX)) || []; } catch { return []; } };
const setOutbox = (ids) => { try { localStorage.setItem(OUTBOX, JSON.stringify(ids)); } catch { /* full: the next add retries */ } };

async function drawJpeg(bitmap, edge, quality) {
  const { w, h } = fitSize(bitmap.width, bitmap.height, edge);
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  c.getContext("2d").drawImage(bitmap, 0, 0, w, h);
  const blob = await new Promise((res, rej) => c.toBlob((b) => b ? res(b) : rej(new Error("no jpeg")), "image/jpeg", quality));
  c.width = c.height = 0;
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h };
}

/** A picture (File or Blob) -> { id, w, h }, sealed and cached, queued for upload. */
async function addPhoto(file, e = editing) {
  // Unlocked, photos are sealed with the journal key. Written while locked, with the entry's own key, which then
  // travels inside the (encrypted) entry as `k`, so the passphrase opens the photo later.
  const own = !key && e?.drop ? e.drop.raw : null;
  const k = own ? await aesKey(own) : key; if (!k) throw new Error("locked");
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const full = await drawJpeg(bmp, PHOTO_EDGE, 0.82), thumb = await drawJpeg(bmp, THUMB_EDGE, 0.75);
  bmp.close?.();
  const id = newPhotoId();
  const c = await caches.open(PHOTO_CACHE);
  await c.put(cacheKey(id, "f"), new Response(await sealPhoto(k, id, "f", full.bytes)));
  await c.put(cacheKey(id, "t"), new Response(await sealPhoto(k, id, "t", thumb.bytes)));
  setOutbox([...outbox(), id]);
  uploadPhotos();
  if (own) { photoKeys.set(id, b64(own)); return { id, w: full.w, h: full.h, k: b64(own) }; }
  return { id, w: full.w, h: full.h };
}

let uploading = false;
async function uploadPhotos() {
  if (uploading || !navigator.onLine) return;
  uploading = true;
  try {
    const user = await currentUser().catch(() => null); if (!user) return;
    const c = await caches.open(PHOTO_CACHE);
    for (const id of outbox()) {
      for (const kind of ["f", "t"]) {
        const hit = await c.match(cacheKey(id, kind)); if (!hit) continue;
        const { error } = await supabase.storage.from("journal").upload(`${user.id}/${id}-${kind}`, await hit.blob(), { upsert: true, contentType: "application/octet-stream" });
        if (error) { console.warn("[journal] photo upload", error); return; }
      }
      setOutbox(outbox().filter((x) => x !== id));
    }
  } finally { uploading = false; }
}
window.addEventListener("online", uploadPhotos);
setTimeout(uploadPhotos, 3000);

/** The decrypted photo as an object URL (until the Journal locks), from this device's cache or the bucket. */
async function photoUrl(id, kind) {
  const g = gen, u = photoUrls.get(`${id}-${kind}`); if (u) return u;
  const own = photoKeys.get(id), k = own ? await aesKey(unb64(own)) : key;
  const c = await caches.open(PHOTO_CACHE);
  let sealed = null;
  const hit = await c.match(cacheKey(id, kind));
  if (hit) sealed = await hit.arrayBuffer();
  else if (navigator.onLine) {
    const user = await currentUser().catch(() => null);
    const { data } = user ? await supabase.storage.from("journal").download(`${user.id}/${id}-${kind}`).catch(() => ({ data: null })) : { data: null };
    if (data) { sealed = await data.arrayBuffer(); c.put(cacheKey(id, kind), new Response(sealed.slice(0))).catch(() => {}); }
  }
  if (!sealed || !k || gen !== g) return null;
  const url = URL.createObjectURL(new Blob([await openPhoto(k, id, kind, sealed)], { type: "image/jpeg" }));
  if (gen !== g) { URL.revokeObjectURL(url); return null; }
  photoUrls.set(`${id}-${kind}`, url);
  return url;
}
function hydratePhotos(el) {
  for (const img of el.querySelectorAll("img[data-src]")) {
    const id = img.dataset.src; img.removeAttribute("data-src");
    photoUrl(id, "t").then((u) => { if (u) img.src = u; }).catch(() => {});
  }
}

function showPhoto(id) {
  const box = document.createElement("div");
  box.className = "j-viewer"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Photo");
  box.innerHTML = `<img alt=""><div class="row"><button class="btn" type="button" data-v="close">Close</button>${editing ? `<button class="btn quiet" type="button" data-v="remove">Take it out of this entry</button>` : ""}</div>`;
  root.appendChild(box);
  photoUrl(id, "f").then((u) => { if (u) box.querySelector("img").src = u; });
  box.addEventListener("click", (ev) => {
    const v = ev.target.closest("[data-v]")?.dataset.v;
    if (v === "remove" && editing) {
      readEditor();
      editing.photos = (editing.photos || []).filter((x) => x.id !== id);
      dropPhotos([id]); renderEditor(); save(); return;
    }
    if (v === "close" || ev.target === box) box.remove();
  });
}

/** Photos taken out of an entry: off this device and out of the bucket (best effort; a leftover is only ciphertext). */
async function dropPhotos(ids) {
  if (!ids.length) return;
  setOutbox(outbox().filter((x) => !ids.includes(x)));
  const c = await caches.open(PHOTO_CACHE).catch(() => null);
  for (const id of ids) for (const kind of ["f", "t"]) {
    c?.delete(cacheKey(id, kind));
    const u = photoUrls.get(`${id}-${kind}`); if (u) { URL.revokeObjectURL(u); photoUrls.delete(`${id}-${kind}`); }
  }
  const user = await currentUser().catch(() => null);
  if (user) supabase.storage.from("journal").remove(ids.flatMap((id) => [`${user.id}/${id}-f`, `${user.id}/${id}-t`])).catch(() => {});
}

// ---------- bringing in the old journal ----------

async function runImport(file) {
  const k = key; if (!k) return;
  importing = true; editing = null;
  const say = (html) => { if (key === k) root.innerHTML = `<section class="card j-import" aria-live="polite"><h2>Bringing in the old journal</h2>${html}</section>`; };
  try {
    say(`<p>Reading the export…</p>`);
    const files = readZip(await file.arrayBuffer());
    const already = new Set(entries().map((e) => e.importedFrom).filter(Boolean));
    const list = await oldEntries(files, already);
    if (!list.length) { importing = false; render(already.size ? "Everything in that export is already here." : "No entries found in that file. Is it the JSON export?"); return; }
    const first = list[0].date.slice(0, 4), last = list.at(-1).date.slice(0, 4);
    const nPhotos = list.reduce((a, e) => a + e.photoFiles.length, 0);
    let done = 0, missed = 0;
    for (const body of list) {
      if (key !== k) return; // locked part-way: what's saved stays, the rest comes in on the next run
      say(`<p>${done} of ${list.length} entries (${first === last ? first : `${first} to ${last}`}), with ${nPhotos} photos.</p><p class="muted">Keep this page open. It's all happening on the phone.</p>`);
      const { photoFiles, date, ...rest } = body;
      const photos = [];
      for (const pf of photoFiles) {
        const f = files.get(pf.file);
        if (!f) { missed++; continue; }
        try { photos.push(await addPhoto(new Blob([await f.read()]))); } catch { missed++; }
      }
      const e = { id: newEntryId(rest.created), date, ...rest, photos };
      await save(e);
      done++;
    }
    importing = false;
    render(`Brought in ${done} ${done === 1 ? "entry" : "entries"}${nPhotos - missed ? ` and ${nPhotos - missed} photo${nPhotos - missed === 1 ? "" : "s"}` : ""}.${missed ? ` ${missed} photos couldn't be read (often HEIC files); the entries are here without them.` : ""}`);
  } catch (err) {
    importing = false;
    console.warn("[journal] import", err);
    render(`The import stopped: ${err.message || "something went wrong"}. Anything already brought in is saved; run it again to carry on.`);
  }
}

// ---------- taking it with you (js/journal-export.js) ----------

/** The full photo's bytes, decrypted, for the download. */
async function photoBytes(id) {
  const u = await photoUrl(id, "f"); if (!u) return null;
  return new Uint8Array(await (await fetch(u)).arrayBuffer());
}

async function downloadAll(btn) {
  const g = gen, all = entries(); btn.disabled = true;
  const files = [], photos = all.flatMap((e) => e.photos || []);
  let n = 0, missed = 0;
  for (const p of photos) {
    if (gen !== g) return;
    btn.textContent = `Gathering photos: ${++n} of ${photos.length}`;
    const bytes = await photoBytes(p.id).catch(() => null);
    if (bytes) files.push({ name: `photos/${p.id}.jpg`, bytes }); else missed++;
  }
  if (gen !== g) return;
  files.unshift({ name: "journal.json", bytes: new TextEncoder().encode(JSON.stringify(exportJson(all), null, 2)) });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([writeZip(files)], { type: "application/zip" })), download: `journal-${today()}.zip` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  render(`Downloaded ${all.length} ${all.length === 1 ? "entry" : "entries"}${photos.length - missed ? ` and ${photos.length - missed} photo${photos.length - missed === 1 ? "" : "s"}` : ""}.${missed ? ` ${missed} photos weren't reachable offline.` : ""}`);
}

// ---------- checking a backup (agreed 21 Dec 2026) ----------
// The NAS copy (nas/photo-backup.sh) holds the bucket's sealed files. Each picked file is opened with the key, here,
// as a trial restore: nothing is uploaded, cached or saved. A few thumbnails are shown as proof, then let go.

async function checkBackup(files) {
  const g = gen;
  const known = new Set(entries().flatMap((e) => (e.photos || []).map((p) => p.id)));
  const outcomes = [], shown = [];
  let others = 0, n = 0;
  const btn = root.querySelector('[data-act="check"]');
  if (btn) btn.disabled = true;
  for (const f of files) {
    if (gen !== g) return;
    if (btn) btn.textContent = `Opening ${++n} of ${files.length}`;
    const name = backupPhotoName(f.webkitRelativePath || f.name);
    if (!name) { others++; continue; }
    if (!known.has(name.id)) { outcomes.push({ ...name, ok: null }); continue; }
    try {
      const own = photoKeys.get(name.id), k = own ? await aesKey(unb64(own)) : key;
      const bytes = await openPhoto(k, name.id, name.kind, await f.arrayBuffer());
      outcomes.push({ ...name, ok: true });
      if (name.kind === "t" && shown.length < 6) shown.push(bytes);
    } catch { outcomes.push({ ...name, ok: false }); }
  }
  if (gen !== g) return;
  render();
  const box = document.createElement("div");
  box.className = "j-viewer j-checked"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Backup check");
  const urls = shown.map((b, i) => { const u = URL.createObjectURL(new Blob([b], { type: "image/jpeg" })); photoUrls.set(`check-${i}`, u); return u; });
  box.innerHTML = `<p class="voice">${esc(backupCheckLine(backupCheckSummary(outcomes, known, others)))}</p>
    ${urls.length ? `<div class="j-check-grid">${urls.map(() => `<img alt="">`).join("")}</div>` : ""}
    <div class="row"><button class="btn" type="button">Close</button></div>`;
  box.querySelectorAll("img").forEach((img, i) => { img.src = urls[i]; });
  box.querySelector("button").addEventListener("click", () => {
    box.remove();
    urls.forEach((u, i) => { URL.revokeObjectURL(u); photoUrls.delete(`check-${i}`); });
  });
  root.appendChild(box);
}

function markOffered() { store.set("settings", { ...(store.get("settings") || {}), bookOffered: today().slice(0, 4) }); }

/** Lay the year out as a book and open the print page. The book is taken down as soon as printing ends. */
async function printYear(year) {
  if (!year) return;
  const g = gen;
  if (year === today().slice(0, 4)) markOffered();
  const list = entries().filter((e) => e.date.startsWith(year));
  const urls = new Map();
  for (const p of list.flatMap((e) => e.photos || [])) { const u = await photoUrl(p.id, "f").catch(() => null); if (u) urls.set(p.id, u); }
  if (gen !== g) return;
  const book = document.createElement("div");
  book.className = "j-book"; book.innerHTML = bookHtml(year, list, (id) => urls.get(id) || "");
  root.appendChild(book);
  await Promise.all([...book.querySelectorAll("img")].map((i) => i.decode().catch(() => {})));
  if (gen !== g) { book.remove(); return; }
  const done = () => { printing = false; document.body.classList.remove("print-book"); book.remove(); window.removeEventListener("afterprint", done); };
  window.addEventListener("afterprint", done);
  printing = true; document.body.classList.add("print-book");
  window.print();
}

// ---------- reading an earlier day's entry ----------

function renderReading() {
  const e = reading, n = (e.photos || []).length;
  const meta = [timeOf(e.created), e.place, e.weather ? `${e.weather.temp}°F, ${e.weather.sky}` : "", ...(e.day?.events || []).map((v) => [v.time, v.title].filter(Boolean).join(" ")),
    e.day?.ticks?.length ? "Ticked: " + e.day.ticks.join(", ") : ""].filter(Boolean).join(" · ");
  root.innerHTML = `
    <div class="j-bar"><button class="btn quiet" type="button" data-act="close-read">← Back</button>
      <div class="row"><button class="btn" type="button" data-act="edit">Edit</button><button class="btn" type="button" data-act="lock">Lock</button></div></div>
    <article class="card j-page j-read">
      <span class="eyebrow">${esc(dayLong(e.date))}</span>
      ${e.title ? `<h2 class="j-headline">${esc(e.title)}</h2>` : ""}
      ${meta ? `<p class="j-meta">${esc(meta)}</p>` : ""}
      ${e.prompt ? `<p class="j-prompt voice">${esc(e.prompt)}</p>` : ""}
      ${n ? `<div class="j-photos">${e.photos.map((ph) => `<button type="button" class="j-thumb" data-photo="${esc(ph.id)}" aria-label="Open the photo"><img alt="" data-src="${esc(ph.id)}"></button>`).join("")}</div>` : ""}
      <div class="j-body">${formatHtml(e.text) || `<p class="muted">Nothing written.</p>`}</div>
      ${(e.tags || []).length ? `<p class="j-meta">Tags: ${esc(e.tags.join(", "))}</p>` : ""}
    </article>`;
  hydratePhotos(root);
}
