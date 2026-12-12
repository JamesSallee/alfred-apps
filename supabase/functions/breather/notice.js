// The notification a push carries (sw.js shows it as is): quiet, one at a time per kind, and where a tap goes.
// Pure, so the tests and any function can use it. Shared wiring: see js/push.js and ./push.ts.

/** The notification for a push payload: quiet, one at a time per kind, and where a tap goes. */
export function payloadToNotice(p) {
  const breather = p.kind === "breather";
  return {
    title: p.title || "Alfred's Study",
    options: {
      body: p.body || "", tag: p.kind || "study", renotify: false, icon: "icon-192.png", badge: "icon-192.png",
      actions: breather ? [{ action: "not-today", title: "Not today" }] : [],
      data: { open: breather ? `index.html#breather?m=${Number(p.minutes) || 10}` : (p.open || "index.html"),
        notToday: breather ? "index.html#breather-not-today" : null },
    },
  };
}

const ONES = ["", "-one", "-two", "-three", "-four", "-five", "-six", "-seven", "-eight", "-nine"];
const TEENS = ["Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const inWords = (n) => n < 20 ? TEENS[n - 10] : n < 30 ? "Twenty" + ONES[n - 20] : String(n);

/** The words on a Breather tap, from the free minutes the gap rule found (30 means "at least half an hour"). */
export const tapBody = (minutes) => minutes >= 30
  ? "Half an hour before anything else. Want ten minutes of it?"
  : `${inWords(Math.max(10, Math.round(minutes)))} minutes before your next thing. Want them?`;
