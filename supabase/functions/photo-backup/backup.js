// The sums behind photo-backup (index.ts), kept apart so node --test can check them. No Supabase calls here.

/** The private buckets whose files have no other copy. Only the owner's own folder in each is ever listed. */
export const BUCKETS = ["journal", "wardrobe", "booth", "garage"];

/** Storage's eTag as a plain MD5 (32 hex), or "" when it isn't one (a multipart upload's eTag isn't). */
export function md5Of(etag) {
  const m = /^"?([0-9a-f]{32})"?$/i.exec(String(etag || ""));
  return m ? m[1].toLowerCase() : "";
}

/** A path inside the owner's folder, as the NAS names it (no owner id), or null if it could reach anywhere else. */
export function cleanPath(path) {
  const p = String(path || "");
  if (!p || p.length > 300 || p.startsWith("/") || p.endsWith("/")) return null;
  if (!/^[A-Za-z0-9._\-/]+$/.test(p)) return null;
  if (p.split("/").some((s) => !s || s === "." || s === "..")) return null;
  return p;
}

/** One of Storage's list entries -> { bucket, path, size, md5, updated }, or null for a folder. `dir` is the folder
 *  inside the owner's (no owner id, no trailing slash; "" for the top). */
export function fileRow(bucket, dir, obj) {
  if (!obj || !obj.id || !obj.name) return null; // Storage lists folders with no id
  const path = dir ? `${dir}/${obj.name}` : obj.name;
  if (!cleanPath(path)) return null;
  const meta = obj.metadata || {};
  return { bucket, path, size: Number(meta.size) || 0, md5: md5Of(meta.eTag), updated: obj.updated_at || obj.created_at || "" };
}

/** The files the NAS asked for, checked: known buckets and clean paths only, at most 100 a call. */
export function cleanAsk(files) {
  if (!Array.isArray(files)) throw new Error("files should be a list.");
  if (files.length > 100) throw new Error("At most 100 files a call.");
  return files.map((f) => {
    if (!BUCKETS.includes(f?.bucket)) throw new Error(`Unknown bucket: ${f?.bucket}`);
    const path = cleanPath(f.path);
    if (!path) throw new Error("A path that isn't a plain file name.");
    return { bucket: f.bucket, path };
  });
}

const count = (n) => (Number.isFinite(+n) && +n >= 0 ? Math.floor(+n) : 0);
/** The NAS's report of a run -> the row kept in alfred photos/backup. Numbers only. */
export function cleanReport(body, at = new Date().toISOString()) {
  return {
    at,
    files: count(body?.files), bytes: count(body?.bytes), copied: count(body?.copied),
    kept: count(body?.kept), problems: count(body?.problems),
  };
}
