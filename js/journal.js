// The Journal, inside the Writing Desk (desk.html#journal). Its own private app, "journal" (see DATA.md).
// The lock, the encryption and the sums are in js/journal-core.js; this file is the page.
//
// Privacy rules this file keeps:
//   • The journal key and the decrypted entries live only in this module's memory, and are dropped on lock.
//   • Only ciphertext is handed to the sync layer (and so to localStorage, the offline queue and Supabase).
//   • It locks when James leaves the Journal, when the page is hidden (phone put down, tab switched) and when idle.
//   • Nothing written here is sent anywhere else: prompts are made in the page, search runs in memory.

import { esc } from "./ui.js";
import { openStore } from "./sync.js";
import { today } from "./dates.js";
import { activeHabits, tickJournal } from "./rooms.js";
import { JOURNAL_PROMPTS } from "./whimsy-data.js";
import {
  createJournal, unlock, changePassphrase, newRecovery, sealEntry, openEntry, newEntryId, suggestWords,
  onThisDay, search, recentPlaces, monthGrid, shiftMonth, stripEvents, stripTicks, sky, pickPrompt,
} from "./journal-core.js";

const store = openStore("journal");
const ledger = openStore("ledger");
const alfred = openStore("alfred");     // calendar/<date>: James's own events (never the work calendar)
const wardrobe = openStore("wardrobe"); // settings.location: the town the weather is for

// ---------- in memory only ----------
let key = null;               // CryptoKey, or null when locked
let plain = new Map();        // id -> decrypted entry
let tab = "today", month = today().slice(0, 7), picked = null, query = "";
let editing = null;           // the entry open in the editor
let shownPrompt = null, idleTimer = null, saveTimer = null, root = null, active = false;
let showingCode = false;      // the recovery code is on screen: printing it hides the page, which mustn't wipe it

const lockMinutes = () => Number(store.get("settings")?.lockMinutes) || 5;
const rows = () => store.list("entries/").map((x) => ({ id: x.key.slice(8), ...x.value }));
const entries = () => [...plain.values()];
const fresh = () => store.status === "saved" || store.status === "pending";
const dayLong = (d) => new Date(d + "T12:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const dayShort = (d) => new Date(d + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const timeOf = (ms) => ms ? new Date(ms).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" }) : "";

// ---------- mounting ----------

/** Show the Journal in `el` (always starting at the lock). Returns nothing; call leaveJournal() to hide and lock it. */
export function enterJournal(el) {
  root = el; active = true;
  if (!root.dataset.wired) wire();
  key ? render() : renderLock();
}
export function leaveJournal() { active = false; lock(); }

function wire() {
  root.dataset.wired = "1";
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && !showingCode) lock(); });
  window.addEventListener("pagehide", () => { showingCode = false; lock(); });
  for (const ev of ["pointerdown", "keydown", "input", "scroll"]) document.addEventListener(ev, nudgeIdle, { passive: true });
  store.subscribe(() => { if (!active) return; if (key) refresh(); else if (!busy) renderLock(); });
  root.addEventListener("click", onClick);
  root.addEventListener("input", onInput);
  root.addEventListener("submit", onSubmit);
  root.addEventListener("change", onChange);
}

function nudgeIdle() {
  clearTimeout(idleTimer);
  if (key) idleTimer = setTimeout(lock, lockMinutes() * 60e3);
}

/** Forget the key and everything decrypted, and wipe the page. */
function lock() {
  flushSave();
  key = null; plain = new Map(); editing = null; shownPrompt = null; query = ""; showingCode = false;
  clearTimeout(idleTimer);
  if (root) { root.innerHTML = ""; if (active) renderLock(); }
}

// ---------- the lock screen and setup ----------

let busy = false;
function renderLock(msg = "") {
  if (!root || key) return;
  const keys = store.get("keys");
  if (!keys) return renderSetupGate();
  root.innerHTML = `
    <form class="j-lock card" data-form="unlock" autocomplete="off">
      <h2>The Journal</h2>
      <p class="voice">Locked, as it should be.</p>
      <label class="label" for="jPass">Passphrase</label>
      <input id="jPass" type="password" autocomplete="current-password" required autofocus>
      <div class="row"><button class="btn solid" type="submit">Open</button></div>
      <p class="j-err" role="alert">${esc(msg)}</p>
      <p class="muted">Forgotten it? Type the recovery code from the printed page instead, dashes or not.</p>
    </form>`;
  root.querySelector("#jPass")?.focus();
}

function renderSetupGate() {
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
  showingCode = true;
  root.innerHTML = `
    <div class="j-lock card">
      <h2>Your recovery code</h2>
      <p>Print this and keep it with the house papers. If you forget the passphrase, this code opens the Journal and lets you set a new one.</p>
      <p class="j-code" id="jCode">${esc(code)}</p>
      <p class="muted">It is shown once and never stored where it can be read. You can make a new one later from the Journal's menu, which retires this one.</p>
      <div class="row"><button class="btn" type="button" data-act="print-code">Print it</button></div>
      <label class="tick"><input type="checkbox" id="jKept"> I've printed it or written it down</label>
      <div class="row"><button class="btn solid" type="button" data-act="code-done" disabled>Carry on</button></div>
    </div>
    <div class="j-print" aria-hidden="true"><h1>The Journal: recovery code</h1><p class="j-code">${esc(code)}</p>
      <p>Made ${esc(dayLong(today()))}. Type it on the Journal's lock screen in place of the passphrase. Keep it somewhere safe.</p></div>`;
  root.querySelector("#jKept").addEventListener("change", (e) => { root.querySelector('[data-act="code-done"]').disabled = !e.target.checked; });
  root.querySelector('[data-act="code-done"]').onclick = () => { showingCode = false; code = null; then(); };
}

function renderNewPassphrase(reason) {
  editing = null;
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
    if (!text || !key) return;
    btn.disabled = true;
    await save(await startEntry(today(), text, true));
    render("Saved. That counts.");
    return;
  }
  if (form.dataset.form === "unlock") {
    const secret = form.querySelector("#jPass").value;
    busy = true; btn.disabled = true; say(""); btn.textContent = "Opening…";
    try {
      const got = await unlock(store.get("keys"), secret);
      if (!got) { btn.disabled = false; btn.textContent = "Open"; return say("That doesn't open it. Check for a typo and try again."); }
      key = got.key;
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
    try { plain.set(r.id, await openEntry(k, r.id, r)); } catch { /* not readable with this key: leave it out */ }
  }
  if (key !== k) return; // locked while we worked
  for (const id of plain.keys()) if (!seen.has(id) && editing?.id !== id) plain.delete(id);
  if (!quiet && !editing) render();
}

// ---------- the open Journal ----------

function render(note = "") {
  if (!root || !key) return;
  if (editing) return renderEditor();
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
    <p class="muted">A new recovery code retires the old one. The passphrase still works either way.</p>`;
}

function card(e, { showDate = true } = {}) {
  const first = String(e.text || "").trim().split("\n")[0] || "(nothing written yet)";
  const meta = [showDate ? dayShort(e.date) : timeOf(e.created), e.place, e.shared ? "Shared with Alfred" : ""].filter(Boolean).join(" · ");
  return `<button class="j-entry" type="button" data-open="${esc(e.id)}">
    <span class="j-meta">${esc(meta)}</span><span class="j-first">${esc(first.length > 160 ? first.slice(0, 157) + "…" : first)}</span></button>`;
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
  const e = { id, date, created: Date.now(), text, tags: [], place: "", prompt: "", oneLine, shared: false, weather: null, day: { events: [], ticks: [] } };
  fillContext(e);
  if (date === today()) { const w = await weatherNow(); if (w) e.weather = w; }
  return e;
}
/** The day's strip: James's own events and what the Ledger ticked, as they stand now. Editable afterwards. */
function fillContext(e) {
  e.day = { events: stripEvents(alfred.get(`calendar/${e.date}`)), ticks: stripTicks(ledger.get(`days/${e.date}`), activeHabits(ledger)) };
}

function renderEditor() {
  const e = editing, places = recentPlaces(entries()).filter((p) => p.toLowerCase() !== String(e.place).toLowerCase());
  const w = e.weather;
  root.innerHTML = `
    <div class="j-bar"><button class="btn quiet" type="button" data-act="done">← Done</button>
      <span class="j-saved muted" id="jSaved" aria-live="polite">${plain.has(e.id) ? "Saved, locked" : ""}</span>
      <button class="btn" type="button" data-act="lock">Lock</button></div>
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
      <label class="sr" for="jText">The entry</label>
      <textarea id="jText" class="j-text" placeholder="${e.oneLine ? "" : "Dear diary, or not."}">${esc(e.text)}</textarea>
      <div class="row"><button class="btn quiet" type="button" data-act="prompt">Give me a prompt</button></div>
      <label class="f"><span class="label">Tags</span><input id="jTags" value="${esc((e.tags || []).join(", "))}" placeholder="holiday, Mara, piano" autocomplete="off"></label>
      <label class="tick"><input type="checkbox" id="jShare"${e.shared ? " checked" : ""}> Share this entry with Alfred (he sees the words and the date, nothing else)</label>
      <div class="foot"><span id="jDel"><button class="link" type="button" data-act="delete">Delete this entry</button></span></div>
    </article>`;
  const ta = root.querySelector("#jText");
  if (!e.text) ta.focus();
}

function readEditor() {
  const e = editing; if (!e || !root.querySelector("#jText")) return;
  e.text = root.querySelector("#jText").value;
  e.place = root.querySelector("#jPlace").value.trim();
  e.tags = root.querySelector("#jTags").value.split(",").map((s) => s.trim()).filter(Boolean);
  if (e.oneLine && (e.text.includes("\n") || e.text.length > 400)) e.oneLine = false; // grown into a full entry
}

function scheduleSave() {
  const s = root.querySelector("#jSaved"); if (s) s.textContent = "…";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 700);
}
function flushSave() { if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; if (key && editing) save(); } }

/** Encrypt the open entry and hand the ciphertext to the store. An empty new entry is never saved. */
async function save(e = editing) {
  saveTimer = null;
  if (!key || !e) return;
  if (e === editing) readEditor();
  if (!String(e.text).trim() && !plain.has(e.id)) return;
  const { id, date, updated, ...body } = e;
  const row = await sealEntry(key, id, date, body);
  store.set(`entries/${id}`, row);
  if (!key) return; // locked while it was being sealed: saved, but nothing more is kept in memory
  e.updated = row.updated;
  plain.set(id, { ...e });
  if (e.shared) store.set(`shared/${id}`, { date, text: e.text, sharedAt: e.sharedAt || Date.now() });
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
  const d = b.dataset;
  if (d.act === "suggest") { root.querySelector("#jSugg").textContent = suggestWords(5).join(" "); return; }
  if (d.act === "print-code") { window.print(); return; }
  if (d.act === "lock") { lock(); return; }
  if (!key) return;
  if (d.tab) { tab = d.tab; picked = null; render(); return; }
  if (d.month) { month = shiftMonth(month, +d.month); picked = null; render(); return; }
  if (d.day) { picked = picked === d.day ? null : d.day; render(); return; }
  if (d.open) { editing = { ...plain.get(d.open) }; shownPrompt = editing.prompt || null; renderEditor(); return; }
  if (d.act === "new") { editing = await startEntry(d.date || today()); shownPrompt = null; renderEditor(); return; }
  if (d.act === "done" || d.act === "home") { flushSave(); editing = null; render(); return; }
  if (d.act === "menu") { const m = root.querySelector(".j-menu"); m.hidden = !m.hidden; b.setAttribute("aria-expanded", String(!m.hidden)); return; }
  if (d.act === "repass") { renderNewPassphrase("The old passphrase stops working once you save this. Entries stay as they are."); return; }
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
  if (d.act === "delete-yes") {
    clearTimeout(saveTimer); saveTimer = null;
    const id = editing.id;
    if (store.get(`entries/${id}`)) store.remove(`entries/${id}`);
    if (store.get(`shared/${id}`)) store.remove(`shared/${id}`);
    plain.delete(id); editing = null; render("Deleted."); return;
  }
}

function onInput(ev) {
  if (ev.target.id === "jSearch") { query = ev.target.value; root.querySelector("#jHits").innerHTML = hitsHtml(search(entries(), query)); return; }
  if (editing && ["jText", "jPlace", "jTags"].includes(ev.target.id)) scheduleSave();
}

async function onChange(ev) {
  if (ev.target.id === "jLockMin") { store.set("settings", { ...(store.get("settings") || {}), lockMinutes: +ev.target.value }); nudgeIdle(); return; }
  if (!editing) return;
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

