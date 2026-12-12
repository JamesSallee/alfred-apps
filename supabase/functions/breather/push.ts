// Sending taps (Web Push) to the owner's devices: any function may import sendPush from here.
// Reads `study` push/<device> rows (js/push.js writes them) and the VAPID pair from the vault
// (alfred_breather_vapid, made here on first use, so nobody types a key in). Deletes a device's row when its push
// service says the subscription has gone.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import * as webpush from "jsr:@negrel/webpush@0.5";
import { payloadToNotice } from "./notice.js";

const VAULT = "alfred_breather_vapid";
const CONTACT = "mailto:noreply@example.com"; // push services want a contact; nothing personal goes in the repo

/** The VAPID key pair: from the vault, or made now and kept there. */
export async function vapidKeys(db: SupabaseClient) {
  const { data } = await db.rpc("alfred_secret_get", { secret_name: VAULT });
  if (data) return await webpush.importVapidKeys(JSON.parse(data), { extractable: false });
  const keys = await webpush.generateVapidKeys({ extractable: true });
  const { error } = await db.rpc("alfred_secret_set", { secret_name: VAULT, secret_value: JSON.stringify(await webpush.exportVapidKeys(keys)) });
  if (error) throw error;
  // Two first requests at once could each make a pair; whatever the vault kept is the one to use.
  const { data: kept } = await db.rpc("alfred_secret_get", { secret_name: VAULT });
  return kept ? await webpush.importVapidKeys(JSON.parse(kept), { extractable: false }) : keys;
}

/** The public half, for pushManager.subscribe on the page. */
export async function publicKey(db: SupabaseClient) {
  return await webpush.exportApplicationServerKey(await vapidKeys(db));
}

/** Send one tap of `kind` to every device of `owner` that takes that kind. */
export async function sendPush(db: SupabaseClient, owner: string, kind: string, payload: Record<string, unknown>) {
  const { data: rows, error } = await db.from("app_data").select("key, value")
    .eq("user_id", owner).eq("app", "study").like("key", "push/%").eq("deleted", false);
  if (error) throw error;
  const targets = (rows || []).filter((r) => r.value?.kinds?.[kind] && r.value?.endpoint);
  if (!targets.length) return { sent: 0, removed: 0 };
  const server = await webpush.ApplicationServer.new({ contactInformation: CONTACT, vapidKeys: await vapidKeys(db) });
  const notice = JSON.stringify(payloadToNotice({ ...payload, kind }));
  let sent = 0, removed = 0;
  for (const r of targets) {
    try {
      await server.subscribe({ endpoint: r.value.endpoint, keys: r.value.keys }).pushTextMessage(notice, { ttl: 15 * 60 });
      sent++;
    } catch (e) {
      if (e instanceof webpush.PushMessageError && (e.isGone() || e.response.status === 403)) { // gone, or made with an old key
        await db.from("app_data").update({ deleted: true, value: null }).eq("user_id", owner).eq("app", "study").eq("key", r.key);
        removed++;
      } else console.error("push failed", r.key, String(e));
    }
  }
  return { sent, removed };
}
