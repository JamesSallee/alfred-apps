// Taps on the phone (and the Pixel Watch, which mirrors the phone's notifications): Web Push for the Study.
// Shared by any kind of tap (James, 11 Dec 2026: build the wiring so other rooms can use it); each kind has its own
// switch in the device's row, `study` push/<device>. Only the Breather sends taps so far. The server side is
// supabase/functions/_shared/push.ts; the VAPID public key comes from the `breather` function (?a=key), which keeps
// the pair in the vault, so no key is typed in anywhere.

export const KEY_URL = (base) => `${base}/functions/v1/breather?a=key`;

/** A base64url string (a VAPID public key) as bytes, for pushManager.subscribe. */
export function b64urlToBytes(s) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

/** What the server needs to reach this device, from PushSubscription.toJSON(). */
export const subscriptionRow = (sub, { ua, at, kinds }) => ({ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }, ua, at, kinds });

/** This device's id, made once and kept in localStorage. */
export function deviceId(storage = localStorage) {
  let id = storage.getItem("alfred:device");
  if (!id) { id = (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)).toLowerCase(); storage.setItem("alfred:device", id); }
  return id;
}

/** The device's kinds with one switched on or off; `empty` once nothing is left on. */
export function withKind(row, kind, on) {
  const kinds = { ...(row?.kinds || {}) };
  if (on) kinds[kind] = true; else delete kinds[kind];
  return { kinds, empty: !Object.keys(kinds).length };
}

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
