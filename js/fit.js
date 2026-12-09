// A small reader for FIT files (the binary format Garmin and most bike computers record in), enough for the Strava
// archive import: each record's time, position and heart rate. Everything else in the file is skipped.
// Format: a header, then records. A definition record says which fields a local message type carries and how big
// they are; data records then follow that layout. Only global message 20 ("record") is read.

const FIT_EPOCH = 631065600; // 1989-12-31T00:00:00Z in Unix seconds
const DEG = 180 / 2 ** 31; // semicircles -> degrees

/** FIT bytes -> [{ t (Unix ms), lat?, lon?, hr? }]. Throws on a file that isn't FIT. */
export function fitRecords(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const hsize = b[0];
  if (b.length < 12 || (hsize !== 12 && hsize !== 14) || String.fromCharCode(b[8], b[9], b[10], b[11]) !== ".FIT") throw new Error("Not a FIT file.");
  const end = Math.min(b.length, hsize + v.getUint32(4, true));
  const defs = new Map(), out = [];
  let p = hsize, last = 0;
  while (p < end) {
    const h = b[p++];
    let local, compressedOffset = null;
    if (h & 0x80) { local = (h >> 5) & 3; compressedOffset = h & 0x1f; }
    else if (h & 0x40) { // a definition
      local = h & 0x0f;
      const little = b[p + 1] === 0, global = little ? v.getUint16(p + 2, true) : v.getUint16(p + 2, false), n = b[p + 4];
      p += 5;
      const fields = [];
      for (let i = 0; i < n; i++, p += 3) fields.push({ num: b[p], size: b[p + 1] });
      let dev = 0;
      if (h & 0x20) { const dn = b[p++]; for (let i = 0; i < dn; i++, p += 3) dev += b[p + 1]; }
      defs.set(local, { little, global, fields, dev });
      continue;
    } else local = h & 0x0f;
    const d = defs.get(local);
    if (!d) throw new Error("A FIT record with no definition.");
    const r = {};
    for (const f of d.fields) {
      if (d.global === 20 || f.num === 253) {
        if (f.num === 253 && f.size === 4) { const x = v.getUint32(p, d.little); if (x !== 0xffffffff) r.ts = x; }
        else if (d.global === 20 && (f.num === 0 || f.num === 1) && f.size === 4) {
          const x = v.getInt32(p, d.little);
          if (x !== 0x7fffffff) r[f.num === 0 ? "lat" : "lon"] = x * DEG;
        } else if (d.global === 20 && f.num === 3 && f.size === 1 && b[p] !== 0xff) r.hr = b[p];
      }
      p += f.size;
    }
    p += d.dev;
    if (r.ts != null) last = r.ts;
    else if (compressedOffset != null && last) {
      let ts = (last & ~0x1f) + compressedOffset;
      if (compressedOffset < (last & 0x1f)) ts += 0x20;
      r.ts = last = ts;
    }
    if (d.global !== 20 || r.ts == null) continue;
    const rec = { t: (r.ts + FIT_EPOCH) * 1000 };
    if (r.lat != null && r.lon != null) { rec.lat = r.lat; rec.lon = r.lon; }
    if (r.hr) rec.hr = r.hr;
    out.push(rec);
  }
  return out;
}
