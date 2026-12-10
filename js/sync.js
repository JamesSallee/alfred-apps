// Shared sync layer for Alfred's apps.
// Every app keeps a local copy (so it opens instantly and works offline),
// queues its own changes in an outbox, and syncs with Supabase when signed in and online.

// supabase-js 2.45.4 is bundled locally (js/vendor) and loaded by each page as a classic script,
// so the apps work offline; it sets globalThis.supabase.
const { createClient } = globalThis.supabase;
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";
import { sameData } from "./ui.js";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

const TABLE = "app_data";
const read = (k, fallback) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; } };
/** The last local save that failed (the browser's offline space is full), or null. Shown in the sync sheet. */
let trouble = null;
const write = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)); if (trouble?.key === k) trouble = null; return true; }
  catch { trouble = { key: k, at: new Date().toISOString() }; return false; } // full or blocked: in memory only
};

// ---------- Big rows live in IndexedDB ----------
// localStorage holds about 5 MB for the whole Study, shared by every app. Rows that are large and rarely change (the
// imported Strava history) are kept on the device in IndexedDB instead, which has far more room. They sync as usual.
const BIG = { training: ["strava/"] };
const IDB = "alfred-rows", IDB_STORE = "rows";
const idbOk = () => typeof indexedDB !== "undefined";
function idb(mode, fn) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const d = req.result, t = d.transaction(IDB_STORE, mode), r = fn(t.objectStore(IDB_STORE));
      t.oncomplete = () => { d.close(); resolve(r?.result); };
      t.onerror = t.onabort = () => { d.close(); reject(t.error || new Error("IndexedDB")); };
    };
  });
}

// ---------- Sign-in (emailed link, or a password once one is set) ----------

export async function currentUser() {
  // Never let a slow token refresh leave the apps stuck on "Opening…".
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("auth timeout")), 8000));
  const { data } = await Promise.race([supabase.auth.getSession(), timeout]);
  return data.session?.user ?? null;
}
export async function sendCode(email) {
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.href.split("#")[0] } });
  if (error) throw error;
}
export async function verifyCode(email, token) {
  const { data, error } = await supabase.auth.verifyOtp({ email, token: token.trim(), type: "email" });
  if (error) throw error;
  return data.user;
}
export async function signInWithPassword(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(/invalid/i.test(error.message)
    ? "That email and password don't match. If you haven't set a password yet, use the emailed link first."
    : error.message);
}
export async function setPassword(password) {
  if (password.length < 8) throw new Error("Use at least 8 characters.");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}
export async function signOut() { await supabase.auth.signOut(); }
export function onAuthChange(fn) {
  // Supabase holds an internal lock while these callbacks run, and calling back into auth
  // (getSession) from inside one waits on that same lock forever. Run the handler on the next tick.
  return supabase.auth.onAuthStateChange((_event, session) => {
    setTimeout(() => fn(session?.user ?? null), 0);
  }).data.subscription;
}

// ---------- Stores ----------

const stores = new Map();

// Apps whose rows can be shared with a household member (see supabase/larder.sql; one household_members row per app):
// a member reads and writes the owner's rows; everyone else uses their own.
const SHARED_APPS = new Set(["larder", "clubhouse", "garage"]);

/** Open (or reuse) the synced store for one app. */
export function openStore(app, { shared = SHARED_APPS.has(app) } = {}) {
  if (stores.has(app)) return stores.get(app);
  const store = new Store(app, shared);
  stores.set(app, store);
  store.start();
  return store;
}

class Store {
  constructor(app, shared = false) {
    this.app = app;
    this.shared = shared;
    this.ownerId = null;             // whose rows this store syncs (shared apps only)
    this.cacheKey = `alfred:${app}:cache`;
    this.outboxKey = `alfred:${app}:outbox`;
    const cache = read(this.cacheKey, { rows: {}, since: null });
    this.rows = cache.rows;          // key -> { value, deleted, updated_at }
    this.since = cache.since;        // latest server updated_at we've seen
    this.big = idbOk() ? BIG[app] || [] : [];
    this.bigKeys = cache.bigKeys || []; // big rows kept in IndexedDB, so a lost copy can be noticed and fetched again
    this.bigSaved = new Map();       // key -> the row object last written to IndexedDB
    this.bigReady = this.big.length ? this.#loadBig() : Promise.resolve();
    this.outbox = read(this.outboxKey, {}); // key -> { value, deleted, seq }
    this.seq = 0;
    this.listeners = new Set();
    this.statusListeners = new Set();
    this.status = "starting";
    this.channel = null;
    this.flushing = null;
  }

  // ----- reading -----
  get(key, fallback = undefined) {
    const r = this.rows[key];
    return r && !r.deleted ? r.value : fallback;
  }
  /** All live items whose key starts with prefix, as [{ key, value }]. */
  list(prefix = "") {
    return Object.entries(this.rows)
      .filter(([k, r]) => !r.deleted && k.startsWith(prefix))
      .map(([key, r]) => ({ key, value: r.value }));
  }
  subscribe(fn) { this.listeners.add(fn); fn(this); return () => this.listeners.delete(fn); }
  onStatus(fn) { this.statusListeners.add(fn); fn(this.status); return () => this.statusListeners.delete(fn); }

  // ----- writing -----
  set(key, value) {
    // Writing back exactly what is already there would only start another sync: skip it.
    const have = this.rows[key];
    if (have && !have.deleted && !this.outbox[key] && sameData(have.value, value)) return;
    this.#local(key, value, false);
  }
  remove(key) { this.#local(key, null, true); }

  #local(key, value, deleted) {
    this.rows[key] = { value, deleted, updated_at: this.rows[key]?.updated_at ?? null };
    this.outbox[key] = { value, deleted, seq: ++this.seq + Date.now() };
    this.#save();
    this.#emit();
    this.#scheduleFlush();
  }

  #isBig(key) { return this.big.some((p) => key.startsWith(p)); }

  async #loadBig() {
    const pre = `${this.app}\n`;
    try {
      const [keys, vals] = await Promise.all([
        idb("readonly", (st) => st.getAllKeys(IDBKeyRange.bound(pre, `${pre}\uffff`))),
        idb("readonly", (st) => st.getAll(IDBKeyRange.bound(pre, `${pre}\uffff`))),
      ]);
      keys.forEach((k, i) => {
        const key = k.slice(pre.length);
        if (this.rows[key]) return; // something newer already arrived from the server
        this.rows[key] = vals[i];
        this.bigSaved.set(key, vals[i]);
      });
    } catch (e) { console.warn(`[sync:${this.app}] big rows`, e); }
    // A big row this device had but can't find now: read everything from the server again.
    this.bigLoaded = true;
    if (this.bigKeys.some((k) => !this.rows[k])) { this.since = null; this.sync(); }
    this.#emit();
  }

  // ----- sync -----
  async start() {
    this.#emit();
    window.addEventListener("online", () => this.sync());
    window.addEventListener("offline", () => this.#setStatus("offline"));
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") this.sync(); });
    onAuthChange(() => this.sync());
    await this.sync();
  }

  async sync() {
    let user;
    try { user = await currentUser(); }
    catch { this.#setStatus(navigator.onLine ? "error" : "offline"); setTimeout(() => this.sync(), 5000); return; }
    if (!user) { this.#unsubscribe(); return this.#setStatus("signed-out"); }
    if (!navigator.onLine) return this.#setStatus("offline");
    this.#setStatus("syncing");
    try {
      await this.#resolveOwner(user);
      await this.#flush(user);
      await this.#pull();
      this.#subscribeRealtime();
      this.#setStatus(Object.keys(this.outbox).length ? "pending" : "saved");
    } catch (e) {
      console.warn(`[sync:${this.app}]`, e);
      this.#setStatus(navigator.onLine ? "error" : "offline");
    }
  }

  async #resolveOwner(user) {
    if (!this.shared) { this.ownerId = user.id; return; }
    const { data, error } = await supabase.rpc("shared_owner", { p_app: this.app });
    if (error) throw error;
    if (this.ownerId && this.ownerId !== data) { this.since = null; this.#unsubscribe(); } // household changed: re-read everything
    this.ownerId = data || user.id;
  }

  async #pull() {
    let q = supabase.from(TABLE).select("key,value,deleted,updated_at").eq("app", this.app).order("updated_at");
    if (this.shared) q = q.eq("user_id", this.ownerId);
    if (this.since) q = q.gt("updated_at", this.since);
    const { data, error } = await q;
    if (error) throw error;
    data.forEach((row) => this.#applyRemote(row));
    this.#save();
    this.#emit();
  }

  #applyRemote(row) {
    if (!this.since || row.updated_at > this.since) this.since = row.updated_at;
    if (this.outbox[row.key]) return; // our unsent edit is newer
    this.rows[row.key] = { value: row.value, deleted: row.deleted, updated_at: row.updated_at };
  }

  #scheduleFlush() {
    clearTimeout(this.flushTimer);
    this.flushTimer = setTimeout(() => this.sync(), 400); // batch rapid taps
  }

  async #flush(user) {
    if (this.flushing) return this.flushing;
    const entries = Object.entries(this.outbox);
    if (!entries.length) return;
    this.flushing = (async () => {
      const payload = entries.map(([key, o]) => ({ user_id: this.ownerId || user.id, app: this.app, key, value: o.value, deleted: o.deleted }));
      const { data, error } = await supabase.from(TABLE).upsert(payload, { onConflict: "user_id,app,key" }).select("key,updated_at");
      if (error) throw error;
      const sent = Object.fromEntries(entries.map(([k, o]) => [k, o.seq]));
      data.forEach(({ key, updated_at }) => {
        if (this.outbox[key]?.seq === sent[key]) delete this.outbox[key]; // unchanged since we sent it
        if (this.rows[key]) this.rows[key].updated_at = updated_at;
      });
      this.#save();
    })();
    try { await this.flushing; } finally { this.flushing = null; }
  }

  #subscribeRealtime() {
    if (this.channel) return;
    this.channel = supabase
      .channel(`app_data:${this.app}`)
      .on("postgres_changes", { event: "*", schema: "public", table: TABLE, filter: `app=eq.${this.app}` }, (msg) => {
        if (!msg.new?.key) return;
        if (this.shared && msg.new.user_id !== this.ownerId) return;
        this.#applyRemote(msg.new);
        this.#save();
        this.#emit();
      })
      .subscribe();
  }
  #unsubscribe() { if (this.channel) { supabase.removeChannel(this.channel); this.channel = null; } }

  // ----- helpers -----
  #save() {
    write(this.outboxKey, this.outbox); // first: unsent changes matter most
    if (!this.big.length) { write(this.cacheKey, { rows: this.rows, since: this.since }); return; }
    const small = {}, bigKeys = new Set(this.bigLoaded ? [] : this.bigKeys), puts = [];
    for (const [k, r] of Object.entries(this.rows)) {
      if (!this.#isBig(k)) { small[k] = r; continue; }
      bigKeys.add(k);
      if (this.bigSaved.get(k) !== r) puts.push([k, r]);
    }
    this.bigKeys = [...bigKeys];
    write(this.cacheKey, { rows: small, since: this.since, bigKeys: this.bigKeys });
    if (puts.length) {
      puts.forEach(([k, r]) => this.bigSaved.set(k, r));
      idb("readwrite", (st) => { puts.forEach(([k, r]) => st.put(r, `${this.app}\n${k}`)); })
        .catch((e) => { trouble = { key: "indexeddb", at: new Date().toISOString() }; puts.forEach(([k]) => this.bigSaved.delete(k)); console.warn(e); });
    }
  }
  #emit() { this.listeners.forEach((fn) => fn(this)); }
  #setStatus(s) { this.status = s; this.statusListeners.forEach((fn) => fn(s)); }

  /** Everything this app holds, for backups. */
  snapshot() { return Object.fromEntries(this.list().map(({ key, value }) => [key, value])); }
}

/** How much of this device's offline space the Study uses: { bytes, byApp: [{ app, bytes }], waiting, trouble }.
 *  bytes counts localStorage (about 5 MB is the browser's limit); `waiting` is changes not yet sent. */
export function storageReport() {
  const byApp = {};
  let bytes = 0, waiting = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i), v = localStorage.getItem(k) || "";
    const b = (k.length + v.length) * 2; // the browser keeps text as UTF-16
    bytes += b;
    const m = /^alfred:([^:]+):(cache|outbox)$/.exec(k);
    if (m) byApp[m[1]] = (byApp[m[1]] || 0) + b;
    if (m?.[2] === "outbox") { try { waiting += Object.keys(JSON.parse(v)).length; } catch { /* unreadable */ } }
  }
  return { bytes, byApp: Object.entries(byApp).map(([app, b]) => ({ app, bytes: b })).sort((a, b) => b.bytes - a.bytes), waiting, trouble };
}
export const STORAGE_LIMIT = 5 * 1024 * 1024;

export const STATUS_TEXT = {
  starting: "Opening…",
  "signed-out": "Not signed in: saved on this device only",
  offline: "Offline: will sync when you're back",
  syncing: "Syncing…",
  pending: "Saving…",
  saved: "Saved",
  error: "Couldn't reach the database: will keep trying",
};

// ---------- Backups ----------

/** Download a JSON backup of the given apps' data. */
export function exportBackup(apps) {
  const data = { exported_at: new Date().toISOString(), apps: {} };
  apps.forEach((app) => { data.apps[app] = openStore(app).snapshot(); });
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(blob),
    download: `alfred-backup-${data.exported_at.slice(0, 10)}.json`,
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Restore a backup file made by exportBackup. Existing items with the same key are overwritten. */
export async function importBackup(file) {
  const data = JSON.parse(await file.text());
  Object.entries(data.apps || {}).forEach(([app, items]) => {
    const store = openStore(app);
    Object.entries(items).forEach(([key, value]) => store.set(key, value));
  });
}
