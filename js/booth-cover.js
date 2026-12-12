// Episode covers for the Recording Booth (James, 12 Dec 2026). The Booth writes a picture prompt from the episode;
// James pastes it into the ChatGPT app (his subscription, no API), saves the picture and adds it here. The Booth then
// lays the show name, episode number and title over it on a strip of tape, so every cover reads as the same show and
// the lettering is never mangled. Download gives a 1400 px square PNG for Substack.
//
// The picture is shrunk to 1400 px and kept in the private Storage bucket "booth" at <user id>/covers/<episode id>
// (supabase/booth.sql); the episode row only records that it has one: cover { at, w, h } (DATA.md). Each device keeps
// a copy in Cache Storage ("alfred-booth-covers").

import { esc } from "./ui.js";
import { supabase, currentUser } from "./sync.js";

const CACHE = "alfred-booth-covers";
const EDGE = 1400;
const cacheKey = (id) => `/__booth-cover/${id}`;
const SEASON = ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"];

/** The prompt to paste into ChatGPT. Only the episode's own words go in; the style line is fixed so covers match. */
export function coverPrompt(ep, { songs = [], date = new Date() } = {}) {
  const when = ep.publish ? new Date(ep.publish + "T12:00") : date;
  const month = when.toLocaleDateString("en-GB", { month: "long" });
  const summary = String(ep.summary || "").replace(/\s+/g, " ").trim().slice(0, 400);
  const lines = [
    "Make a square illustration for the cover of one episode of a monthly radio show.",
    "Style: a warm mid-century screen-print poster. Flat shapes, a limited palette of four or five colours, gentle paper grain, soft evening light. Leave calm, simple space in the lower-right corner, where a title label will go.",
    "Don't include any words, letters, numbers, logos, or recognisable people.",
    `The episode is called "${ep.title || "Untitled"}".${summary ? ` What it's about: ${summary}` : ""}`,
    `It comes out in ${month}, so let it feel like ${SEASON[when.getMonth()]}.`,
  ];
  if (songs.length) lines.push(`For mood only (don't draw the musicians or any album art), the songs are: ${songs.slice(0, 4).map((s) => `"${s}"`).join(", ")}.`);
  lines.push("One image, 1:1.");
  return lines.join("\n");
}

/** Lines of text that fit `width` at the context's current font, at most `max` lines (the last one shortened). */
export function wrap(ctx, text, width, max = 2) {
  const words = String(text).split(/\s+/).filter(Boolean), lines = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width <= width || !line) line = next;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  if (lines.length > max) {
    const kept = lines.slice(0, max);
    let last = kept[max - 1];
    while (last.length > 1 && ctx.measureText(last + "…").width > width) last = last.slice(0, -1);
    kept[max - 1] = last.replace(/\s+$/, "") + "…";
    return kept;
  }
  return lines;
}

/** Draw the finished cover: the picture, filling the square, and the tape label in the lower right. */
export async function drawCover(canvas, img, { show, number, title }) {
  await Promise.all(["italic 400 80px Literata", "700 30px Figtree"].map((f) => document.fonts?.load(f).catch(() => null)));
  canvas.width = canvas.height = EDGE;
  const ctx = canvas.getContext("2d");
  const s = Math.max(EDGE / img.width, EDGE / img.height);
  ctx.drawImage(img, (EDGE - img.width * s) / 2, (EDGE - img.height * s) / 2, img.width * s, img.height * s);

  const w = 640, x = EDGE - w - 70, pad = 40;
  ctx.font = "italic 400 76px Literata, Georgia, serif";
  let size = 76, lines = wrap(ctx, title || "Untitled", w - pad * 2);
  while (lines.length > 1 && size > 56) { size -= 4; ctx.font = `italic 400 ${size}px Literata, Georgia, serif`; lines = wrap(ctx, title || "Untitled", w - pad * 2); }
  const h = 64 + lines.length * size * 1.08 + (show ? 78 : 30);
  const y = EDGE - h - 80;

  ctx.save();
  ctx.translate(x + w / 2, y + h / 2); ctx.rotate(-0.03); ctx.translate(-(x + w / 2), -(y + h / 2));
  ctx.shadowColor = "rgba(0,0,0,.28)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  ctx.fillStyle = "#f3e9cf"; ctx.fillRect(x, y, w, h);
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "rgba(160,130,80,.10)"; // a little tooth on the tape
  for (let i = 0; i < 160; i++) ctx.fillRect(x + ((i * 97) % w), y + ((i * 53) % h), 2, 2);
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#9a4414"; ctx.font = "700 28px Figtree, Helvetica, Arial, sans-serif";
  if ("letterSpacing" in ctx) ctx.letterSpacing = "6px";
  ctx.fillText(number != null && number !== "" ? `EPISODE ${String(number).padStart(2, "0")}` : "NEW EPISODE", x + pad, y + 58);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
  ctx.fillStyle = "#2a2520"; ctx.font = `italic 400 ${size}px Literata, Georgia, serif`;
  lines.forEach((l, i) => ctx.fillText(l, x + pad, y + 58 + (i + 1) * size * 1.08));
  if (show) { ctx.fillStyle = "#665e52"; ctx.font = "600 28px Figtree, Helvetica, Arial, sans-serif"; ctx.fillText(show, x + pad, y + h - 32); }
  ctx.restore();
}

/** A picture file, shrunk so its long edge is at most 1400 px, as a JPEG blob. */
async function shrink(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const s = Math.min(1, EDGE / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
  const blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("no jpeg"))), "image/jpeg", 0.9));
  return { blob, w: c.width, h: c.height };
}

async function pictureBlob(epId) {
  const c = await caches.open(CACHE);
  const hit = await c.match(cacheKey(epId)); if (hit) return hit.blob();
  if (!navigator.onLine) return null;
  const user = await currentUser().catch(() => null); if (!user) return null;
  const { data } = await supabase.storage.from("booth").download(`${user.id}/covers/${epId}`).catch(() => ({ data: null }));
  if (data) await c.put(cacheKey(epId), new Response(data, { headers: { "Content-Type": "image/jpeg" } })).catch(() => {});
  return data || null;
}
async function upload(epId) {
  const user = await currentUser().catch(() => null); if (!user || !navigator.onLine) return false;
  const hit = await (await caches.open(CACHE)).match(cacheKey(epId)); if (!hit) return false;
  const { error } = await supabase.storage.from("booth").upload(`${user.id}/covers/${epId}`, await hit.blob(), { upsert: true, contentType: "image/jpeg" });
  if (error) console.warn("[booth] cover upload", error);
  return !error;
}

const previews = new Map(); // episode id, picture time, title, number and show -> data URL of the finished cover

/**
 * Fill an episode's Cover section. Called on every render, so the finished cover is remembered between renders.
 * @param {HTMLElement} el
 * @param {{ ep: object, show: string, songs: string[], save: (cover: object|null) => void, toast: (msg: string) => void }} o
 */
export function fillCover(el, { ep, show, songs, save, toast }) {
  const key = ep.cover ? [ep.id, ep.cover.at, ep.title, ep.number, show].join("|") : "";
  const url = key && previews.get(key);
  el.innerHTML = `
    ${ep.cover ? `<div class="cv-frame">${url ? `<img src="${url}" alt="Cover for ${esc(ep.title || "this episode")}">` : `<span class="muted">Fetching the cover…</span>`}</div>` : ""}
    <div class="row">
      <button class="btn sm${ep.cover ? " quiet" : ""}" type="button" data-cv="prompt">Copy prompt for ChatGPT</button>
      <button class="btn sm${ep.cover ? " quiet" : " solid"}" type="button" data-cv="add">${ep.cover ? "Replace the picture" : "Add the picture"}</button>
      ${ep.cover && url ? `<a class="btn sm solid" download="cover-${esc(String(ep.number ?? ep.id))}.png" href="${url}">Download</a>` : ""}
    </div>
    <details class="cv-how"><summary>How it works</summary>
      <p class="muted">Copy the prompt, paste it into the ChatGPT app and save the picture it paints. Add it here and the Booth puts the show name, number and title on it. Change the title and the cover follows. Not keen? Ask ChatGPT for another and replace it.</p>
      <pre class="out">${esc(coverPrompt(ep, { songs }))}</pre></details>
    <input type="file" accept="image/*" data-cv="file" hidden>`;

  el.onclick = async (ev) => {
    const act = ev.target.closest("[data-cv]")?.dataset.cv;
    if (act === "prompt") {
      try { await navigator.clipboard.writeText(coverPrompt(ep, { songs })); toast("Prompt copied. Paste it into ChatGPT."); }
      catch { el.querySelector(".cv-how").open = true; toast("Copy it from \"How it works\"."); }
    }
    if (act === "add") el.querySelector('[data-cv="file"]').click();
  };
  el.querySelector('[data-cv="file"]').onchange = async (ev) => {
    const f = ev.target.files?.[0]; ev.target.value = "";
    if (!f) return;
    if (f.type && !f.type.startsWith("image/")) { toast("That isn't a picture."); return; }
    try {
      const { blob, w, h } = await shrink(f);
      await (await caches.open(CACHE)).put(cacheKey(ep.id), new Response(blob, { headers: { "Content-Type": "image/jpeg" } }));
      save({ at: new Date().toISOString(), w, h });
      if (!(await upload(ep.id))) toast("Kept on this device. It will copy to your others when it can.");
    } catch { toast("That picture wouldn't open. Try a PNG or JPEG."); }
  };

  if (ep.cover && !url) {
    pictureBlob(ep.id).then(async (blob) => {
      if (!blob) { el.querySelector(".cv-frame").innerHTML = `<span class="muted">The picture hasn't reached this device yet.</span>`; return; }
      const img = await createImageBitmap(blob);
      const c = document.createElement("canvas");
      await drawCover(c, img, { show, number: ep.number, title: ep.title });
      previews.set(key, c.toDataURL("image/png"));
      fillCover(el, { ep, show, songs, save, toast });
      upload(ep.id); // in case it was added offline
    }).catch(() => {});
  }
}
