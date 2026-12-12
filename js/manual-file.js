// The manuals: one copy of each PDF in the Study's private Storage (bucket `garage`, <owner id>/manuals/<car>.pdf,
// shared with the household; supabase/garage.sql), and on each device the PDF, each page's words and the chapters in
// IndexedDB, so search and the viewer work with no signal. The `garage` row `manual-file/<car>` says one is there. pdf.js (js/vendor/pdfjs-4.10.38.*.mjs, Apache-2.0) is loaded only when a manual is added or
// opened, so the Garage stays light (sw.js keeps a copy for offline). The search over the kept words is js/manual.js.
//
// IndexedDB "alfred-garage-manuals", store "manuals", key = car id:
//   { car, name, size, added, count, file: Blob, pages: [{ page, text }], sections: [{ title, page, level }], remoteAt }
//   remoteAt: the `manual-file/<car>` `at` this copy came from, so a replaced manual is fetched again.

import { supabase } from "./sync.js";

const DB = "alfred-garage-manuals", STORE = "manuals";
const PDFJS = "./vendor/pdfjs-4.10.38.";

function db() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "car" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode), r = fn(t.objectStore(STORE));
    t.oncomplete = () => { d.close(); resolve(r?.result); };
    t.onerror = () => { d.close(); reject(t.error); };
    t.onabort = () => { d.close(); reject(t.error || new Error("Couldn't save the manual: the device may be out of room.")); };
  });
}

export const supported = () => typeof indexedDB !== "undefined";
/** The kept manual for a car, or undefined. */
export const get = (carId) => tx("readonly", (s) => s.get(carId)).catch(() => undefined);
/** A short note on what's kept, without the file: { name, size, added, count } per car id. */
export async function summary(carIds) {
  const out = {};
  for (const c of carIds) { const m = await get(c); if (m) out[c] = { name: m.name, size: m.size, added: m.added, count: m.count, remoteAt: m.remoteAt || null }; }
  return out;
}
export async function remove(carId) { closeDoc(carId); await tx("readwrite", (s) => s.delete(carId)); }

let lib = null;
async function pdfjs() {
  if (!lib) {
    lib = await import(PDFJS + "min.mjs");
    lib.GlobalWorkerOptions.workerSrc = new URL(PDFJS + "worker.min.mjs", import.meta.url).href;
  }
  return lib;
}
const open = async (blob) => (await pdfjs()).getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false }).promise;

/** Chapters from the PDF's bookmarks, two levels deep. */
async function outline(doc) {
  const out = [];
  async function walk(items, level) {
    for (const it of items || []) {
      try {
        const dest = typeof it.dest === "string" ? await doc.getDestination(it.dest) : it.dest;
        const ref = Array.isArray(dest) ? dest[0] : null;
        const page = ref == null ? null : typeof ref === "number" ? ref + 1 : (await doc.getPageIndex(ref)) + 1;
        const title = String(it.title || "").replace(/\s+/g, " ").trim();
        if (page && title) out.push({ title, page, level });
      } catch { /* a broken bookmark: skip it */ }
      if (level < 1) await walk(it.items, level + 1);
    }
  }
  try { await walk(await doc.getOutline(), 0); } catch { /* no bookmarks */ }
  return out;
}

/**
 * Reads a PDF's words page by page and keeps it on this device. onProgress(done, total).
 * Returns { count, empty }: empty is how many pages had no words (scanned pages can't be searched).
 */
export async function add(carId, picked, onProgress = () => {}, remoteAt = null) {
  if (!picked) throw new Error("No file came through. Try picking it again.");
  // A copy in memory: a file picked from a cloud drive can stop being readable once the picker lets go of it.
  let bytes;
  try { bytes = new Uint8Array(await picked.arrayBuffer()); }
  catch { throw new Error("The phone wouldn't let the Garage read that file. If it's in a cloud drive, download it to the phone first."); }
  // Judge by what's inside, not the type: some pickers call every file "application/octet-stream".
  if (!new TextDecoder("latin1").decode(bytes.subarray(0, 1024)).includes("%PDF")) throw new Error("That file isn't a PDF.");
  const file = new File([bytes], picked.name || `${carId}.pdf`, { type: "application/pdf" });
  let doc;
  try { await pdfjs(); }
  catch (e) { throw new Error(`The PDF reader didn't load (${e?.message || e}). Reload the page with a signal and try again.`); }
  try { doc = await open(file); }
  catch (e) { throw new Error(e?.name === "PasswordException" ? "That PDF is password-protected." : `The PDF reader couldn't open it (${e?.message || e}).`); }
  const pages = [];
  let empty = 0;
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      const text = tc.items.map((x) => (x.str || "") + (x.hasEOL ? "\n" : " ")).join("").replace(/[ \t]+/g, " ").trim();
      if (text.length < 25) empty++; else pages.push({ page: i, text });
      page.cleanup();
      if (i % 5 === 0 || i === doc.numPages) { onProgress(i, doc.numPages); await new Promise((r) => setTimeout(r)); }
    }
    const sections = await outline(doc);
    try { await navigator.storage?.persist?.(); } catch { /* the browser decides */ }
    try { await tx("readwrite", (s) => s.put({ car: carId, name: file.name, size: file.size, added: new Date().toISOString(), count: doc.numPages, file, pages, sections, remoteAt })); }
    catch (e) { throw new Error(`Couldn't keep it on this device (${e?.message || e}). It may be short of space.`); }
    closeDoc(carId);
    return { count: doc.numPages, empty };
  } finally { doc.destroy(); }
}

// ---------- The shared copy in Storage ----------
const path = (ownerId, carId) => `${ownerId}/manuals/${carId}.pdf`;
/** Puts the PDF in the Study's Storage for every signed-in device in the household. */
export async function upload(ownerId, carId, file) {
  const { error } = await supabase.storage.from("garage").upload(path(ownerId, carId), file, { upsert: true, contentType: "application/pdf" });
  if (error) throw new Error(/exceed|size|large/i.test(error.message) ? "That PDF is over the 50 MB upload limit." : `The upload didn't go through: ${error.message}`);
}
/** Fetches the shared PDF and keeps it on this device, read and ready to search. */
export async function fetchShared(ownerId, carId, name, remoteAt, onProgress) {
  const { data, error } = await supabase.storage.from("garage").download(path(ownerId, carId));
  if (error || !data) throw new Error("Couldn't fetch the manual from the Study. Try again with a signal.");
  const file = new File([data], name || `${carId}.pdf`, { type: "application/pdf" });
  return add(carId, file, onProgress, remoteAt);
}
export async function removeShared(ownerId, carId) {
  const { error } = await supabase.storage.from("garage").remove([path(ownerId, carId)]);
  if (error) throw error;
}

// One open document per car for the page viewer.
const docs = new Map();
function closeDoc(carId) { const d = docs.get(carId); if (d) { docs.delete(carId); d.then((x) => x?.destroy()).catch(() => {}); } }
async function docFor(carId) {
  if (!docs.has(carId)) docs.set(carId, get(carId).then((m) => (m ? open(m.file) : null)));
  return docs.get(carId);
}

/** Draws one page (1-based) into a canvas `width` CSS pixels wide, sharp on the screen it's on. Returns the page count. */
export async function draw(carId, pageNo, canvas, width) {
  const doc = await docFor(carId);
  if (!doc) throw new Error("This manual isn't on this device.");
  const n = Math.min(Math.max(1, pageNo), doc.numPages);
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1 }), dpr = Math.min(window.devicePixelRatio || 1, 3);
  const vp = page.getViewport({ scale: (width / base.width) * dpr });
  canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height);
  canvas.style.width = width + "px"; canvas.style.height = Math.floor(vp.height / dpr) + "px";
  if (canvas._task) { try { canvas._task.cancel(); } catch { /* finished */ } }
  canvas._task = page.render({ canvasContext: canvas.getContext("2d"), viewport: vp });
  try { await canvas._task.promise; } catch (e) { if (e?.name !== "RenderingCancelledException") throw e; }
  return doc.numPages;
}

/** Where the search words sit on a page, as fractions of its width and height, for highlighting. */
export async function boxes(carId, pageNo, words) {
  const doc = await docFor(carId);
  if (!doc || !words.length) return [];
  const page = await doc.getPage(pageNo), vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent(), out = [];
  for (const it of tc.items) {
    const s = (it.str || "").toLowerCase();
    if (!s || !words.some((w) => new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(s))) continue;
    const [x, y] = vp.convertToViewportPoint(it.transform[4], it.transform[5]);
    const h = Math.hypot(it.transform[2], it.transform[3]) || 10;
    out.push({ left: x / vp.width, top: (y - h) / vp.height, width: (it.width || 0) / vp.width, height: (h * 1.25) / vp.height });
  }
  return out;
}
