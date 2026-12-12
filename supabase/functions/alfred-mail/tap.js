// The morning note's push tap (kind "morning"): one quiet notification once the note is written, which opens it in
// the Study (index.html#morning?d=<date>). Pure, so the tests can check it. Sent with ../breather/push.ts.

/** The tap's words and where it goes, from the note row and its key (outbox/<YYYY-MM-DD>). */
export function morningTap(note, key) {
  const day = String(key).slice("outbox/".length);
  const rest = String(note?.subject || "").replace(/^Alfred\s*·\s*/, "").trim();
  return { title: "The morning note", body: String(note?.preheader || "").trim() || (rest ? `${rest}. It's ready when you are.` : "It's ready when you are."), open: `index.html#morning?d=${day}` };
}
