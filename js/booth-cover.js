// Episode covers for the Recording Booth (James, 12 Dec 2026). The Booth writes a picture prompt from the episode;
// James pastes it into the ChatGPT app (his subscription, no API), saves the picture and adds it here. The Booth then
// lays the show name, episode number and title over it in the show's chosen frame (settings.coverFrame: tape, polaroid,
// record, dial or stamp), so every cover reads as the same show and the lettering is never mangled. Download gives a 1400 px square PNG for Substack.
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

/** The frames James can choose between for the whole show (settings.coverFrame): [id, name]. */
export const FRAMES = [["tape", "Tape"], ["polaroid", "Polaroid"], ["record", "Record"], ["dial", "Dial"], ["stamp", "Stamp"]];

const SERIF = (size, it = true) => `${it ? "italic " : ""}400 ${size}px Literata, Georgia, serif`;
const SANS = (size, w = 700) => `${w} ${size}px Figtree, Helvetica, Arial, sans-serif`;
const MARKER = (size) => `400 ${size}px "Permanent Marker", "Marker Felt", "Comic Sans MS", cursive`;
const epNo = (n) => (n != null && n !== "" ? String(n).padStart(2, "0") : "");

/** Draw `img` to fill the box, cropping the overflow (like CSS object-fit: cover). */
function fill(ctx, img, x, y, w, h) {
  const s = Math.max(w / img.width, h / img.height), sw = w / s, sh = h / s;
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}
/** The largest font size (from big down to small) at which `text` fits `width` in at most `max` lines. */
function fit(ctx, text, width, font, big, small, max = 2) {
  let size = big, lines;
  for (; size >= small; size -= 4) { ctx.font = font(size); lines = wrap(ctx, text, width, max); if (lines.length < max || size === small) break; }
  ctx.font = font(size); lines = wrap(ctx, text, width, max);
  return { size, lines };
}
function spaced(ctx, px) { if ("letterSpacing" in ctx) ctx.letterSpacing = `${px}px`; }
function grain(ctx, x, y, w, h, colour, n = 400) {
  ctx.fillStyle = colour;
  for (let i = 0; i < n; i++) ctx.fillRect(x + ((i * 9973) % w), y + ((i * 7919) % h), 2, 2);
}

const DRAW = {
  // A strip of masking tape in the lower right: number, title, show.
  tape(ctx, img, { show, number, title }) {
    fill(ctx, img, 0, 0, EDGE, EDGE);
    const w = 640, x = EDGE - w - 70, pad = 40;
    const { size, lines } = fit(ctx, title, w - pad * 2, SERIF, 76, 56);
    const h = 64 + lines.length * size * 1.08 + (show ? 78 : 30), y = EDGE - h - 80;
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2); ctx.rotate(-0.03); ctx.translate(-(x + w / 2), -(y + h / 2));
    ctx.shadowColor = "rgba(0,0,0,.28)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
    ctx.fillStyle = "#f3e9cf"; ctx.fillRect(x, y, w, h);
    ctx.shadowColor = "transparent";
    grain(ctx, x, y, w, h, "rgba(160,130,80,.10)", 160);
    ctx.fillStyle = "#9a4414"; ctx.font = SANS(28); spaced(ctx, 6);
    ctx.fillText(epNo(number) ? `EPISODE ${epNo(number)}` : "NEW EPISODE", x + pad, y + 58);
    spaced(ctx, 0);
    ctx.fillStyle = "#2a2520"; ctx.font = SERIF(size);
    lines.forEach((l, i) => ctx.fillText(l, x + pad, y + 58 + (i + 1) * size * 1.08));
    if (show) { ctx.fillStyle = "#665e52"; ctx.font = SANS(28, 600); ctx.fillText(show, x + pad, y + h - 32); }
    ctx.restore();
  },

  // An instant photo: a cream border, the title written in marker on the wide strip below.
  polaroid(ctx, img, { show, number, title }) {
    ctx.fillStyle = "#f5f0e4"; ctx.fillRect(0, 0, EDGE, EDGE);
    grain(ctx, 0, 0, EDGE, EDGE, "rgba(120,100,70,.07)", 900);
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 6; ctx.fillStyle = "#222"; ctx.fillRect(90, 90, 1220, 1000); ctx.restore();
    fill(ctx, img, 90, 90, 1220, 1000);
    ctx.fillStyle = "rgba(0,0,0,.08)"; ctx.fillRect(90, 90, 1220, 3);
    ctx.textAlign = "center"; ctx.fillStyle = "#24201b";
    const { size, lines } = fit(ctx, title, 1100, MARKER, 104, 64);
    const top = lines.length > 1 ? 1180 : 1222;
    lines.forEach((l, i) => ctx.fillText(l, EDGE / 2, top + i * size * 1.02));
    ctx.font = SANS(30, 600); ctx.fillStyle = "#7a6f60"; spaced(ctx, 4);
    ctx.fillText([show, epNo(number) && `No. ${epNo(number)}`].filter(Boolean).join("  ·  ").toUpperCase(), EDGE / 2, 1352);
    spaced(ctx, 0); ctx.textAlign = "left";
  },

  // A record in the lower right, its label carrying the show (round the top), the title and the number.
  record(ctx, img, { show, number, title }) {
    fill(ctx, img, 0, 0, EDGE, EDGE);
    const cx = 1050, cy = 1050, R = 320, r = 160;
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 30;
    ctx.fillStyle = "#151311"; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,.07)"; ctx.lineWidth = 1.5;
    for (let g = r + 14; g < R - 8; g += 7) { ctx.beginPath(); ctx.arc(cx, cy, g, 0, Math.PI * 2); ctx.stroke(); }
    const sheen = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    sheen.addColorStop(0.35, "rgba(255,255,255,0)"); sheen.addColorStop(0.5, "rgba(255,255,255,.10)"); sheen.addColorStop(0.65, "rgba(255,255,255,0)");
    ctx.fillStyle = sheen; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#b5532a"; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(255,240,210,.45)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, r - 12, 0, Math.PI * 2); ctx.stroke();
    // the show's name round the top of the label
    if (show) {
      ctx.font = SANS(24, 800); ctx.fillStyle = "#fbefd6"; ctx.textAlign = "center";
      const text = show.toUpperCase().split(""), step = Math.min(0.13, 2.2 / text.length), start = -Math.PI / 2 - ((text.length - 1) * step) / 2;
      text.forEach((ch, i) => { const a = start + i * step; ctx.save(); ctx.translate(cx + Math.cos(a) * (r - 32), cy + Math.sin(a) * (r - 32)); ctx.rotate(a + Math.PI / 2); ctx.fillText(ch, 0, 0); ctx.restore(); });
    }
    ctx.textAlign = "center"; ctx.fillStyle = "#fff6e2";
    const { size, lines } = fit(ctx, title, 230, SERIF, 44, 26);
    const top = cy - 26 - (lines.length - 1) * size * 1.02; // the title sits above the spindle hole
    lines.forEach((l, i) => ctx.fillText(l, cx, top + i * size * 1.02));
    ctx.font = SANS(18, 700); spaced(ctx, 3); ctx.fillStyle = "#fbefd6";
    ctx.fillText(epNo(number) ? `EP ${epNo(number)}  ·  SIDE A` : "SIDE A", cx, cy + 96);
    spaced(ctx, 0);
    ctx.fillStyle = "#151311"; ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = "left";
  },

  // A wireless set's tuning dial along the bottom: the needle sits on the episode's number.
  dial(ctx, img, { show, number, title }) {
    fill(ctx, img, 0, 0, EDGE, 1060);
    const y0 = 1060, band = ctx.createLinearGradient(0, y0, 0, EDGE);
    band.addColorStop(0, "#2c2621"); band.addColorStop(1, "#191613");
    ctx.fillStyle = band; ctx.fillRect(0, y0, EDGE, EDGE - y0);
    ctx.fillStyle = "#c99a3c"; ctx.fillRect(0, y0, EDGE, 6);
    // the glass
    const gx = 90, gy = y0 + 46, gw = EDGE - 180, gh = 100;
    const glow = ctx.createLinearGradient(0, gy, 0, gy + gh); glow.addColorStop(0, "#f6dc9c"); glow.addColorStop(1, "#e9bd62");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.roundRect(gx, gy, gw, gh, 12); ctx.fill();
    ctx.strokeStyle = "#0e0c0a"; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = "#3a2a10"; ctx.strokeStyle = "#3a2a10"; ctx.lineWidth = 2; ctx.textAlign = "center"; ctx.font = SANS(22, 700);
    for (let f = 88; f <= 108; f++) {
      const x = gx + 40 + ((f - 88) / 20) * (gw - 80);
      ctx.beginPath(); ctx.moveTo(x, gy + 14); ctx.lineTo(x, gy + (f % 2 ? 30 : 42)); ctx.stroke();
      if (f % 4 === 0) ctx.fillText(String(f), x, gy + 76);
    }
    const n = Number(number) || 1, at = 88 + ((n * 7.3) % 20);
    const nx = gx + 40 + ((at - 88) / 20) * (gw - 80);
    ctx.fillStyle = "#b4322a"; ctx.fillRect(nx - 2.5, gy + 6, 5, gh - 12);
    // the words
    ctx.textAlign = "left"; ctx.fillStyle = "#f3e7c8";
    const { size, lines } = fit(ctx, title.toUpperCase(), 820, (s) => SANS(s, 800), 58, 34);
    lines.forEach((l, i) => ctx.fillText(l, gx, y0 + 200 + i * size * 1.05 + (lines.length > 1 ? -18 : 0)));
    ctx.textAlign = "right"; ctx.fillStyle = "#c99a3c"; ctx.font = SANS(26, 700); spaced(ctx, 4);
    if (show) ctx.fillText(show.toUpperCase(), gx + gw, y0 + 190);
    if (epNo(number)) ctx.fillText(`EPISODE ${epNo(number)}`, gx + gw, y0 + 236);
    spaced(ctx, 0); ctx.textAlign = "left";
  },

  // A postage stamp: perforated edge, the number as its value, the show along the foot.
  stamp(ctx, img, { show, number, title }) {
    ctx.fillStyle = "#2a2622"; ctx.fillRect(0, 0, EDGE, EDGE);
    const m = 40, step = 44, hole = 15;
    ctx.fillStyle = "#f4ecd8"; ctx.fillRect(m, m, EDGE - m * 2, EDGE - m * 2);
    ctx.fillStyle = "#2a2622";
    for (let x = m; x <= EDGE - m; x += step) { for (const y of [m, EDGE - m]) { ctx.beginPath(); ctx.arc(x, y, hole, 0, Math.PI * 2); ctx.fill(); } }
    for (let y = m; y <= EDGE - m; y += step) { for (const x of [m, EDGE - m]) { ctx.beginPath(); ctx.arc(x, y, hole, 0, Math.PI * 2); ctx.fill(); } }
    fill(ctx, img, 110, 110, EDGE - 220, 1000);
    ctx.strokeStyle = "rgba(0,0,0,.25)"; ctx.lineWidth = 2; ctx.strokeRect(110, 110, EDGE - 220, 1000);
    if (epNo(number)) {
      ctx.font = SERIF(150, false); ctx.textAlign = "right"; ctx.fillStyle = "#fff8e6";
      ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 12; ctx.fillText(epNo(number), EDGE - 140, 260); ctx.shadowColor = "transparent";
    }
    ctx.textAlign = "left"; ctx.fillStyle = "#2a2520";
    const { size, lines } = fit(ctx, title, 840, SERIF, 70, 44);
    lines.forEach((l, i) => ctx.fillText(l, 116, 1180 + i * size * 1.02 + (lines.length > 1 ? -14 : 14)));
    if (show) { ctx.textAlign = "right"; ctx.fillStyle = "#9a4414"; ctx.font = SANS(28, 800); spaced(ctx, 6); ctx.fillText(show.toUpperCase(), EDGE - 116, 1250); spaced(ctx, 0); }
    ctx.textAlign = "left";
  },
};

/** Draw the finished cover: the picture and the show's chosen frame (tape unless set). */
export async function drawCover(canvas, img, { show, number, title, frame = "tape" }) {
  await Promise.all(["italic 400 80px Literata", "400 80px Literata", "700 30px Figtree", "800 30px Figtree", '400 80px "Permanent Marker"']
    .map((f) => document.fonts?.load(f).catch(() => null)));
  canvas.width = canvas.height = EDGE;
  const ctx = canvas.getContext("2d");
  ctx.textBaseline = "alphabetic";
  (DRAW[frame] || DRAW.tape)(ctx, img, { show, number, title: title || "Untitled" });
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
export function fillCover(el, { ep, show, songs, save, toast, frame = "tape", setFrame }) {
  const key = ep.cover ? [ep.id, ep.cover.at, ep.title, ep.number, show, frame].join("|") : "";
  const url = key && previews.get(key);
  el.innerHTML = `
    ${ep.cover ? `<div class="cv-frame">${url ? `<img src="${url}" alt="Cover for ${esc(ep.title || "this episode")}">` : `<span class="muted">Fetching the cover…</span>`}</div>` : ""}
    <div class="row">
      <button class="btn sm${ep.cover ? " quiet" : ""}" type="button" data-cv="prompt">Copy prompt for ChatGPT</button>
      <button class="btn sm${ep.cover ? " quiet" : " solid"}" type="button" data-cv="add">${ep.cover ? "Replace the picture" : "Add the picture"}</button>
      ${ep.cover && url ? `<a class="btn sm solid" download="cover-${esc(String(ep.number ?? ep.id))}.png" href="${url}">Download</a>` : ""}
    </div>
    ${ep.cover ? `<div class="tabs" role="group" aria-label="Frame for every cover"><span class="label" style="align-self:center">Frame</span>${FRAMES.map(([id, nm]) =>
      `<button class="chip" type="button" data-frame="${id}" aria-pressed="${frame === id}">${nm}</button>`).join("")}</div>` : ""}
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
    const fr = ev.target.closest("[data-frame]")?.dataset.frame;
    if (fr && fr !== frame) setFrame?.(fr);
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
      await drawCover(c, img, { show, number: ep.number, title: ep.title, frame });
      previews.set(key, c.toDataURL("image/png"));
      fillCover(el, { ep, show, songs, save, toast, frame, setFrame });
      upload(ep.id); // in case it was added offline
    }).catch(() => {});
  }
}
