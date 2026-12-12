// The Recording Booth's soundboard (James, 12 Dec 2026): the house pads (js/booth-sounds.js, made in the page) and
// James's own clips, recorded here or uploaded. Tap a pad to play it, tap again to stop. Pads can overlap; "Stop
// all" silences everything, and the volume is kept per device. Meant for fun at the dips and as live stingers
// while recording the show.
//
// Data (store "podcast"):
//   pads/<id>  { name, colour, secs, start, type, size, created }  one of James's clips. start is where the sound
//              begins (leading silence skipped, seconds); the audio itself is in the private Storage bucket "booth"
//              at <user id>/<id> (supabase/booth.sql), never in a row.
//   board      { hide: [house pad ids] }                            house pads he's put away.
// Each device keeps every clip in Cache Storage ("alfred-booth-clips"), so the board works offline, and queues
// uploads of clips recorded offline (localStorage "alfred:booth:outbox"), the way the Journal keeps its photos.

import { esc } from "./ui.js";
import { supabase, currentUser } from "./sync.js";
import { HOUSE } from "./booth-sounds.js";

/** Pad colours: [id, name, hex]. Mixed with the paper, so they work in light and dark. */
export const COLOURS = [
  ["rust", "Rust", "#b4532f"], ["brass", "Brass", "#b08422"], ["green", "Green", "#2f7a57"], ["teal", "Teal", "#1d7f86"],
  ["navy", "Navy", "#3b4f99"], ["plum", "Plum", "#7d4a86"], ["rose", "Rose", "#b5476f"], ["slate", "Slate", "#5d6b78"],
];
const HEX = Object.fromEntries(COLOURS.map(([id, , hex]) => [id, hex]));
export const MAX_SECS = 60;
export const MAX_BYTES = 10 * 1024 * 1024;
const CLIPS = "alfred-booth-clips";
const OUTBOX = "alfred:booth:outbox";
const VOLUME = "alfred:booth:volume";
const OPEN = "alfred:booth:open";

/** Every pad to show, house pads first (unless put away), then James's clips, oldest first. */
export function padList(store) {
  const hide = new Set(store.get("board")?.hide || []);
  const house = HOUSE.filter((p) => !hide.has(p.id)).map((p) => ({ id: "h:" + p.id, kind: "house", name: p.name, colour: p.colour, sound: p }));
  const own = store.list("pads/").map(({ key, value }) => ({ id: key.slice(5), kind: "clip", ...value }))
    .sort((a, b) => (a.created || "").localeCompare(b.created || "") || a.id.localeCompare(b.id));
  return [...house, ...own];
}

/** Where a clip's sound begins: the first sample above the threshold, less a short run-up. In seconds. */
export function firstSound(samples, rate, threshold = 0.03, runUp = 0.03) {
  for (let i = 0; i < samples.length; i++) if (Math.abs(samples[i]) >= threshold) return Math.max(0, i / rate - runUp);
  return 0;
}

/** Why a file can't be a pad, or "" if it can. */
export function fileTrouble(file) {
  if (!file) return "No file.";
  if (file.type && !file.type.startsWith("audio/")) return "That isn't a sound file.";
  if (file.size > MAX_BYTES) return "That file is over 10 MB. Trim it first.";
  return "";
}

/** Where the VU needle points, in degrees (-48 at rest to +48 hard right), for a short-window RMS level.
 *  Like a real VU it's linear in voltage, not decibels; 0 VU (about +20 degrees) is an RMS of 0.2. */
export function vuAngle(rms) {
  const frac = Math.min(1.04, Math.max(0, rms / 0.2 / 1.413));
  return -48 + 96 * frac;
}

/** The meter's face: its scale and the red-zone arc, as SVG, 120 x 64 with the pivot below the bottom edge. */
export function vuFace() {
  const cx = 60, cy = 74, at = (deg, r) => [cx + r * Math.sin(deg * Math.PI / 180), cy - r * Math.cos(deg * Math.PI / 180)].map((n) => n.toFixed(1));
  const marks = [[-20, "20"], [-10, "10"], [-7, ""], [-5, "5"], [-3, ""], [-2, ""], [-1, ""], [0, "0"], [1, ""], [2, ""], [3, "+3"]];
  const ang = (db) => vuAngle(0.2 * 10 ** (db / 20));
  const ticks = marks.map(([db, txt]) => {
    const a = ang(db), [x1, y1] = at(a, txt ? 52 : 55), [x2, y2] = at(a, 59), [tx, ty] = at(a, 44);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${db > 0 ? "hot" : ""}"/>${txt ? `<text x="${tx}" y="${ty}" class="${db >= 0 ? "hot" : ""}">${txt}</text>` : ""}`;
  }).join("");
  const [ax, ay] = at(ang(0), 59), [bx, by] = at(ang(3), 59);
  return `<svg viewBox="0 0 120 64" aria-hidden="true"><path d="M${ax} ${ay} A59 59 0 0 1 ${bx} ${by}" class="zone"/>${ticks}<text x="60" y="49" class="vu">VU</text></svg>`;
}

/** "0.9 s" under ten seconds, "1:05" above. */
export function fmtSecs(s) {
  if (!(s > 0)) return "";
  if (s < 10) return `${s.toFixed(1)} s`;
  const t = Math.round(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const cacheKey = (id) => `/__booth-clip/${id}`;
const outbox = () => { try { return JSON.parse(localStorage.getItem(OUTBOX)) || []; } catch { return []; } };
const setOutbox = (ids) => { try { localStorage.setItem(OUTBOX, JSON.stringify(ids)); } catch { /* full: the next save retries */ } };
const baseType = (t) => (t || "audio/webm").split(";")[0];

// ---------- sound engine ----------

let ac = null, master = null, meter = null;
const buffers = new Map(); // clip id -> AudioBuffer
const playing = new Map(); // pad id -> { bus, timer }

function engine() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -10; comp.ratio.value = 4;
    master = ac.createGain();
    master.gain.value = volume();
    master.connect(comp).connect(ac.destination);
    meter = ac.createAnalyser(); meter.fftSize = 1024;
    comp.connect(meter); // the VU meter listens to what goes out
  }
  if (ac.state === "suspended") ac.resume();
  return ac;
}
function volume() {
  try { const v = localStorage.getItem(VOLUME); return v !== null && Number.isFinite(Number(v)) ? Number(v) : 0.8; } catch { return 0.8; }
}

/** The clip's audio from memory, this device's cache, or the bucket (then cached). null if it can't be had. */
async function clipBlob(id) {
  const c = await caches.open(CLIPS);
  const hit = await c.match(cacheKey(id));
  if (hit) return hit.blob();
  if (!navigator.onLine) return null;
  const user = await currentUser().catch(() => null); if (!user) return null;
  const { data } = await supabase.storage.from("booth").download(`${user.id}/${id}`).catch(() => ({ data: null }));
  if (!data) return null;
  await c.put(cacheKey(id), new Response(data, { headers: { "Content-Type": data.type || "audio/webm" } })).catch(() => {});
  return data;
}
async function clipBuffer(id) {
  if (buffers.has(id)) return buffers.get(id);
  const blob = await clipBlob(id); if (!blob) return null;
  const buf = await engine().decodeAudioData(await blob.arrayBuffer());
  buffers.set(id, buf);
  return buf;
}

// ---------- uploads (as the Journal does its photos) ----------

let uploading = false;
async function upload() {
  if (uploading || !navigator.onLine || !outbox().length) return;
  uploading = true;
  try {
    const user = await currentUser().catch(() => null); if (!user) return;
    const c = await caches.open(CLIPS);
    for (const id of outbox()) {
      const hit = await c.match(cacheKey(id));
      if (hit) {
        const blob = await hit.blob();
        const { error } = await supabase.storage.from("booth").upload(`${user.id}/${id}`, blob, { upsert: true, contentType: baseType(blob.type) });
        if (error) { console.warn("[booth] clip upload", error); return; }
      }
      setOutbox(outbox().filter((x) => x !== id));
    }
  } finally { uploading = false; }
}

async function forget(id) {
  setOutbox(outbox().filter((x) => x !== id));
  buffers.delete(id);
  (await caches.open(CLIPS).catch(() => null))?.delete(cacheKey(id));
  const user = await currentUser().catch(() => null);
  if (user) supabase.storage.from("booth").remove([`${user.id}/${id}`]).catch(() => {});
}

// ---------- the board ----------

/**
 * Draw the soundboard into `root` and keep it current.
 * @param {HTMLElement} root  the card's pad area
 * @param {{ store: object, toast: (msg: string, undo?: () => void) => void }} opts
 */
export function mountBoard(root, { store, toast }) {
  let editing = false;          // "Edit pads": a tap opens the pad's sheet instead of playing it
  let rec = null;               // { mr, chunks, started, timer, stream } while recording
  let draft = null;             // the clip in the sheet: { id?, blob?, name, colour, secs, start, type, size }
  const pending = new Map();    // clip id -> timer: deleted, waiting out the undo

  // Dressed as a broadcast cart machine: a meter bridge (on-air lamp, VU meter, two keys), the carts, a master fader.
  root.innerHTML = `
    <div class="sb-deck">
      <div class="sb-bridge">
        <span class="sb-lamp" aria-hidden="true"><b>On air</b></span>
        <div class="sb-vu" aria-hidden="true">${vuFace()}<i class="needle"></i><i class="pivot"></i></div>
        <div class="sb-keys">
          <button class="sb-key" type="button" data-sb="stop" disabled>Stop all</button>
          <button class="sb-key" type="button" data-sb="edit" aria-pressed="false">Edit</button>
        </div>
      </div>
      <div class="sb-grid" role="group" aria-label="Pads"></div>
      <label class="sb-fader"><span>Master</span><input type="range" min="0" max="1" step="0.05" data-sb="vol" aria-label="Soundboard volume"></label>
    </div>
    <p class="muted sb-note" hidden></p>
    <input type="file" accept="audio/*" data-sb="file" hidden>`;
  const needle = root.querySelector(".needle");
  const grid = root.querySelector(".sb-grid");
  const vol = root.querySelector('[data-sb="vol"]');
  vol.value = String(volume());

  const sheet = document.createElement("dialog");
  sheet.setAttribute("aria-labelledby", "sbh");
  sheet.innerHTML = `
    <form class="sheet" method="dialog">
      <h2 id="sbh">Pad</h2>
      <div class="f" data-for="clip"><label class="label" for="sbName">Name</label><input id="sbName" maxlength="40" placeholder="Cold open"></div>
      <div class="f" data-for="clip"><span class="label">Colour</span><div class="sb-swatches" role="radiogroup" aria-label="Colour"></div></div>
      <p class="muted" id="sbMeta"></p>
      <div class="foot">
        <button class="btn danger" type="button" data-sb="del">Delete</button>
        <div class="row"><button class="btn quiet" type="button" data-sb="hear">Hear it</button>
          <button class="btn quiet" type="button" data-sb="cancel">Cancel</button><button class="btn solid" type="submit" data-sb="save">Save</button></div>
      </div>
    </form>`;
  document.body.appendChild(sheet);

  // ----- drawing -----
  function render() {
    const pads = padList(store).filter((p) => !pending.has(p.id));
    const cells = pads.map((p, i) => {
      const on = playing.has(p.id);
      const len = p.kind === "clip" ? fmtSecs((p.secs || 0) - (p.start || 0)) : "";
      return `<button type="button" class="sb-pad${on ? " on" : ""}${p.kind === "house" ? " house" : ""}" data-pad="${esc(p.id)}"
        style="--pc:${HEX[p.colour] || HEX.slate}" aria-pressed="${on}"><i class="led" aria-hidden="true"></i><span class="no" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>
        <span class="tape"><span class="nm">${esc(p.name || "Untitled")}</span>${len ? `<span class="ln">${len}</span>` : ""}<i class="pr" aria-hidden="true"></i></span></button>`;
    });
    const recLabel = rec ? `<span class="nm">Recording</span><span class="ln" data-sb="clock">${fmtSecs(Math.max(0.1, (Date.now() - rec.started) / 1000))}</span><span class="ln">Tap to stop</span>`
      : `<span class="nm">Record</span><span class="ln">Up to a minute</span>`;
    cells.push(`<button type="button" class="sb-pad add${rec ? " rec" : ""}" data-sb="rec"><i class="led" aria-hidden="true"></i>${recLabel}</button>`);
    if (!rec) cells.push(`<button type="button" class="sb-pad add" data-sb="up"><span class="nm">Upload</span><span class="ln">A sound file</span></button>`);
    grid.innerHTML = cells.join("");
    const hidden = (store.get("board")?.hide || []).length;
    const note = root.querySelector(".sb-note");
    note.hidden = !editing;
    note.innerHTML = editing ? `Tap a pad to rename, recolour or delete it.${hidden ? ` <button class="linkish" type="button" data-sb="unhide">Bring back the ${hidden} put away</button>` : ""}` : "";
    root.querySelector('[data-sb="stop"]').disabled = !playing.size;
    root.classList.toggle("editing", editing);
    root.classList.toggle("live", playing.size > 0);
    if (playing.size) swing();
  }

  // ----- the VU meter: follows the output while anything plays, then falls back to rest -----
  let swinging = false, level = 0;
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  function swing() {
    if (swinging || !meter || still()) return;
    swinging = true;
    const data = new Float32Array(meter.fftSize);
    const step = () => {
      if (document.hidden) { swinging = false; level = 0; needle.style.transform = ""; return; }
      meter.getFloatTimeDomainData(data);
      let sum = 0; for (const v of data) sum += v * v;
      const rms = Math.sqrt(sum / data.length);
      level += (rms - level) * (rms > level ? 0.25 : 0.12); // quick up, slower down, as a needle does
      needle.style.transform = `rotate(${vuAngle(level).toFixed(1)}deg)`;
      if (playing.size || level > 0.002) requestAnimationFrame(step);
      else { swinging = false; level = 0; needle.style.transform = ""; }
    };
    requestAnimationFrame(step);
  }

  // ----- playing -----
  function stop(id) {
    const p = playing.get(id); if (!p) return;
    clearTimeout(p.timer);
    const now = ac.currentTime;
    p.bus.gain.cancelScheduledValues(now);
    p.bus.gain.setValueAtTime(p.bus.gain.value, now);
    p.bus.gain.linearRampToValueAtTime(0, now + 0.04);
    setTimeout(() => p.bus.disconnect(), 80);
    playing.delete(id);
    render();
  }
  function started(id, bus, secs) {
    playing.set(id, { bus, timer: setTimeout(() => { playing.delete(id); bus.disconnect(); render(); }, secs * 1000 + 60) });
    render();
    const el = grid.querySelector(`[data-pad="${CSS.escape(id)}"] .pr`);
    if (el) el.style.animationDuration = `${secs}s`;
  }
  async function play(pad) {
    if (playing.has(pad.id)) { stop(pad.id); return; }
    const a = engine();
    const bus = a.createGain(); bus.connect(master);
    if (pad.kind === "house") {
      const secs = pad.sound.play(a, bus, a.currentTime + 0.01);
      started(pad.id, bus, secs);
      return;
    }
    const buf = await clipBuffer(pad.id).catch(() => null);
    if (!buf) { bus.disconnect(); toast(navigator.onLine ? "That clip wouldn't load." : "That clip hasn't reached this device yet."); return; }
    const src = a.createBufferSource(); src.buffer = buf; src.connect(bus);
    const from = Math.min(pad.start || 0, Math.max(0, buf.duration - 0.05));
    src.start(a.currentTime + 0.005, from);
    started(pad.id, bus, buf.duration - from);
  }
  function stopAll() { for (const id of [...playing.keys()]) stop(id); }

  // ----- recording -----
  async function startRec() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { toast("This browser can't record. Upload a file instead."); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } }); }
    catch { toast("The microphone wasn't allowed. Check the site's permissions."); return; }
    const mr = new MediaRecorder(stream);
    rec = { mr, chunks: [], started: Date.now(), stream };
    mr.ondataavailable = (e) => { if (e.data.size) rec?.chunks.push(e.data); };
    mr.onstop = () => {
      const r = rec; rec = null; clearInterval(r.timer);
      r.stream.getTracks().forEach((t) => t.stop());
      render();
      const blob = new Blob(r.chunks, { type: mr.mimeType || "audio/webm" });
      if (blob.size) openNew(blob, "");
    };
    mr.start();
    rec.timer = setInterval(() => {
      if (!rec) return;
      const s = (Date.now() - rec.started) / 1000;
      const el = grid.querySelector('[data-sb="clock"]'); if (el) el.textContent = fmtSecs(s);
      if (s >= MAX_SECS) rec.mr.stop();
    }, 200);
    render();
  }

  // ----- the sheet -----
  async function openNew(blob, name) {
    let secs = 0, start = 0;
    try {
      const buf = await engine().decodeAudioData(await blob.arrayBuffer());
      secs = buf.duration; start = firstSound(buf.getChannelData(0), buf.sampleRate);
    } catch { toast("That sound wouldn't play here. Try another file."); return; }
    if (secs > MAX_SECS + 1) { toast("That's over a minute. Trim it to a minute or less first."); return; }
    const used = new Set(padList(store).filter((p) => p.kind === "clip").map((p) => p.colour));
    const colour = (COLOURS.find(([c]) => !used.has(c)) || COLOURS[0])[0];
    draft = { blob, name, colour, secs, start, type: baseType(blob.type), size: blob.size };
    showSheet();
  }
  function openPad(pad) {
    draft = pad.kind === "house" ? { house: pad.sound.id, name: pad.name, colour: pad.colour } : { ...pad };
    showSheet();
  }
  function showSheet() {
    const house = !!draft.house, isNew = !draft.id && !house;
    sheet.querySelector("#sbh").textContent = house ? draft.name : isNew ? "A new pad" : "Pad";
    sheet.querySelectorAll('[data-for="clip"]').forEach((el) => { el.hidden = house; });
    sheet.querySelector("#sbName").value = draft.name || "";
    sheet.querySelector(".sb-swatches").innerHTML = COLOURS.map(([id, nm, hex]) =>
      `<button type="button" class="sb-sw" role="radio" aria-checked="${draft.colour === id}" aria-label="${nm}" data-colour="${id}" style="--pc:${hex}"></button>`).join("");
    sheet.querySelector("#sbMeta").textContent = house ? "A house pad, made in the page. Put it away if you never use it; it can come back."
      : `${fmtSecs((draft.secs || 0) - (draft.start || 0))}${draft.start > 0.1 ? `, starting ${draft.start.toFixed(1)} s in (the quiet before it is skipped)` : ""}.`;
    sheet.querySelector('[data-sb="del"]').textContent = house ? "Put it away" : isNew ? "Discard" : "Delete";
    sheet.querySelector('[data-sb="save"]').hidden = house;
    sheet.showModal();
    if (isNew) sheet.querySelector("#sbName").focus();
  }
  async function hear() {
    if (draft.house) { play(padList(store).find((p) => p.id === "h:" + draft.house) || { id: "h:" + draft.house, kind: "house", sound: HOUSE.find((h) => h.id === draft.house) }); return; }
    const a = engine();
    let buf = draft.id ? await clipBuffer(draft.id).catch(() => null) : null;
    if (!buf && draft.blob) buf = await a.decodeAudioData(await draft.blob.arrayBuffer()).catch(() => null);
    if (!buf) return;
    const bus = a.createGain(); bus.connect(master);
    const src = a.createBufferSource(); src.buffer = buf; src.connect(bus); src.start(a.currentTime + 0.005, draft.start || 0);
    src.onended = () => bus.disconnect();
  }
  async function save() {
    const name = sheet.querySelector("#sbName").value.trim() || "Untitled";
    if (draft.id) { store.set("pads/" + draft.id, { ...store.get("pads/" + draft.id), name, colour: draft.colour }); draft = null; return; }
    const id = newId();
    const c = await caches.open(CLIPS);
    await c.put(cacheKey(id), new Response(draft.blob, { headers: { "Content-Type": draft.type } }));
    setOutbox([...outbox(), id]);
    const { secs, start, type, size, colour } = draft;
    store.set("pads/" + id, { name, colour, secs: Math.round(secs * 100) / 100, start: Math.round(start * 100) / 100, type, size, created: new Date().toISOString() });
    draft = null;
    upload();
  }
  function remove() {
    if (draft.house) {
      const b = store.get("board") || {};
      store.set("board", { ...b, hide: [...new Set([...(b.hide || []), draft.house])] });
      const id = draft.house;
      toast(`${draft.name} put away.`, () => { const x = store.get("board") || {}; store.set("board", { ...x, hide: (x.hide || []).filter((h) => h !== id) }); });
      return;
    }
    if (!draft.id) { draft = null; return; } // a new recording, discarded
    const { id, name } = draft;
    stop(id);
    pending.set(id, setTimeout(() => { pending.delete(id); store.remove("pads/" + id); forget(id); }, 6000));
    render();
    toast(`${name || "The pad"} deleted.`, () => { clearTimeout(pending.get(id)); pending.delete(id); render(); });
  }

  // ----- events -----
  sheet.addEventListener("click", (ev) => {
    const sw = ev.target.closest("[data-colour]");
    if (sw) {
      draft.colour = sw.dataset.colour;
      sheet.querySelectorAll("[data-colour]").forEach((b) => b.setAttribute("aria-checked", String(b === sw)));
      if (draft.id) store.set("pads/" + draft.id, { ...store.get("pads/" + draft.id), colour: draft.colour });
      return;
    }
    const act = ev.target.closest("[data-sb]")?.dataset.sb;
    if (act === "hear") hear();
    if (act === "cancel") { draft = null; sheet.close(); }
    if (act === "del") { remove(); sheet.close(); }
  });
  sheet.querySelector("form").addEventListener("submit", () => { if (draft && !draft.house) save(); });

  let pressTimer = null, pressed = null, longDone = false;
  grid.addEventListener("pointerdown", (ev) => {
    const el = ev.target.closest("[data-pad]"); if (!el) return;
    pressed = el.dataset.pad; longDone = false;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => { longDone = true; const p = padList(store).find((x) => x.id === pressed); if (p) openPad(p); }, 550);
  });
  const cancelPress = () => clearTimeout(pressTimer);
  grid.addEventListener("pointerup", cancelPress);
  grid.addEventListener("pointerleave", cancelPress);
  grid.addEventListener("pointercancel", cancelPress);
  grid.addEventListener("contextmenu", (ev) => { if (ev.target.closest("[data-pad]")) ev.preventDefault(); });

  root.addEventListener("click", (ev) => {
    const padEl = ev.target.closest("[data-pad]");
    if (padEl) {
      if (longDone) { longDone = false; return; }
      const p = padList(store).find((x) => x.id === padEl.dataset.pad); if (!p) return;
      if (editing) openPad(p); else play(p);
      return;
    }
    const act = ev.target.closest("[data-sb]")?.dataset.sb;
    if (act === "stop") stopAll();
    if (act === "edit") { editing = !editing; ev.target.setAttribute("aria-pressed", String(editing)); render(); }
    if (act === "rec") { if (rec) rec.mr.stop(); else { stopAll(); startRec(); } }
    if (act === "up") root.querySelector('[data-sb="file"]').click();
    if (act === "unhide") { store.set("board", { ...(store.get("board") || {}), hide: [] }); }
  });
  root.querySelector('[data-sb="file"]').addEventListener("change", (ev) => {
    const f = ev.target.files?.[0]; ev.target.value = "";
    const why = fileTrouble(f); if (why) { toast(why); return; }
    openNew(f, f.name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").slice(0, 40));
  });
  vol.addEventListener("input", () => {
    try { localStorage.setItem(VOLUME, vol.value); } catch { /* fine */ }
    if (master) master.gain.setTargetAtTime(Number(vol.value), ac.currentTime, 0.02);
  });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && playing.size && !sheet.open) stopAll(); });

  /** Fetch every clip this device hasn't got yet, so the board is ready to play live and offline. */
  async function warm() {
    if (!navigator.onLine) return;
    const c = await caches.open(CLIPS).catch(() => null); if (!c) return;
    for (const p of padList(store).filter((x) => x.kind === "clip")) if (!(await c.match(cacheKey(p.id)))) await clipBlob(p.id).catch(() => null);
  }

  store.subscribe(() => render());
  window.addEventListener("online", () => { upload(); warm(); });
  setTimeout(() => { upload(); warm(); }, 2500);
}

/** Whether the soundboard card is open on this device (it folds away; the choice is kept per device). */
export const boardOpen = () => { try { return localStorage.getItem(OPEN) !== "0"; } catch { return true; } };
export const setBoardOpen = (on) => { try { localStorage.setItem(OPEN, on ? "1" : "0"); } catch { /* fine */ } };
