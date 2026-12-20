// The episode starter: the Google Doc the Writing Desk drops in the Newsroom's Inbox (BACKLOG "WUFR").
// Pure: index.ts sends what this builds; tests/wufr.test.js checks it. No personal values live here.

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const KINDS = { ilkwim: "ILKWIM", fiction: "Fiction", comedy: "Comedy", wufr: "WUFR", note: "Note", scrap: "Scrap" };
// Generous caps: they stop abuse, not pitches. A quick capture keeps the whole idea in its title, so a title is
// never cut to fit a heading here; the doc gets a short name (shortTitle) and the full text goes in its body.
const TITLE_MAX = 8000, NOTES_MAX = 60000, NAME_MAX = 90;

/** A heading-sized version of an idea's title: its first line, cut at a word with "…" if it runs long. */
export function shortTitle(title, max = NAME_MAX) {
  const line = String(title || "").split(/\n/)[0].trim();
  if (line.length <= max) return line;
  const cut = line.slice(0, max - 1);
  const at = cut.lastIndexOf(" ");
  return (at > max / 2 ? cut.slice(0, at) : cut).replace(/[\s,;:.\u2013\u2014-]+$/, "") + "…";
}

/** The send, checked and trimmed: { ideas: [{ id, title, notes, kind }], songs: [{ title, artist, licence, source }], ep: { id, number, title } | null }. */
export function cleanPitch(body) {
  const ideas = (Array.isArray(body?.ideas) ? body.ideas : []).slice(0, 12)
    .map((x) => ({ id: str(x?.id, 60), title: str(x?.title, TITLE_MAX), notes: str(x?.notes, NOTES_MAX), kind: KINDS[x?.kind] || "" }))
    .filter((x) => x.title);
  if (!ideas.length) throw new Error("Pick at least one idea to send.");
  const songs = (Array.isArray(body?.songs) ? body.songs : []).slice(0, 20)
    .map((s) => ({ title: str(s?.title, 200), artist: str(s?.artist, 200), licence: str(s?.licence, 60), source: str(s?.source, 500) }))
    .filter((s) => s.title);
  const e = body?.ep;
  const ep = e && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(String(e.id || ""))
    ? { id: String(e.id), number: e.number ?? null, title: str(e.title, 200) } : null;
  return { ideas, songs, ep };
}

const paras = (text) => text.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`);

/** "For Ep 7 · A kettle that won't boil" for an existing episode; "Starter · A kettle that won't boil (+1)" for a new one. */
export function starterTitle({ ideas, ep }) {
  const first = shortTitle(ideas[0].title) + (ideas.length > 1 ? ` (+${ideas.length - 1})` : "");
  return ep ? `For Ep ${ep.number ?? "?"} · ${first}` : `Starter · ${first}`;
}

/** The doc's body as HTML (Drive turns it into a Google Doc). `at` is the send time. */
export function starterHtml({ ideas, songs, ep }, at = new Date()) {
  const day = at.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "America/New_York" });
  const parts = [`<h1>${esc(starterTitle({ ideas, ep }))}</h1>`,
    `<p><i>Sent from the Writing Desk on ${esc(day)}. ${ep ? `For episode ${esc(ep.number ?? "?")}${ep.title ? ` (${esc(ep.title)})` : ""}.` : "A new episode."}</i></p>`];
  if (ep) parts.push(`<p><b>Episode ID:</b> ${esc(ep.id)}</p>`);
  for (const x of ideas) {
    const head = shortTitle(x.title);
    parts.push(`<h2>${esc(head)}</h2>`);
    if (x.kind) parts.push(`<p><i>On the Desk as ${esc(x.kind)}.</i></p>`);
    // The whole title whenever the heading had to shorten it: a long capture is the pitch itself.
    if (head !== x.title) parts.push(...paras(x.title));
    if (x.notes) parts.push(...paras(x.notes));
  }
  if (songs.length) {
    parts.push("<h2>Songs from the crate</h2><ul>");
    for (const s of songs) parts.push(`<li>"${esc(s.title)}"${s.artist ? ` by ${esc(s.artist)}` : ""}${s.licence ? `. Licence: ${esc(s.licence)}` : ". Licence: not checked yet"}${s.source ? `. <a href="${esc(s.source)}">${esc(s.source)}</a>` : ""}</li>`);
    parts.push("</ul>");
  }
  return `<!doctype html><html><head><meta charset="utf-8"></head><body>${parts.join("\n")}</body></html>`;
}
