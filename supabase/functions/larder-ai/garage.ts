// The Garage's receipt reader (shared with the household, like the Larder; see garage.html). Nothing is stored here:
// the Log sheet fills its fields from the answer and a person checks them before saving.
//
//   g_receipt { images: [{ image, media_type }], car, jobs: [{ id, name }] }
//     -> { shop, date, odometer, total, jobs: [jobId], other, parts }
//     shop: the garage or shop's name ("" for a parts store receipt when the work was DIY is fine too).
//     date: YYYY-MM-DD or "". odometer: the mileage printed on a service invoice, or null.
//     total: what was paid in dollars, after tax, or null.
//     jobs: which of the car's jobs (ids from the list sent) the receipt shows were done.
//     other: work on the receipt that isn't one of those jobs, in a few plain words ("Wheel bearing, front left"), or "".
//     parts: the main parts or fluids, short ("0W-20 synthetic 5 qt, Subaru filter"), or "".

type Usage = { input: number; output: number; searches: number };
type Result = { result: Record<string, unknown>; usage?: Usage };
type Handler = (b: Record<string, unknown>, guard: () => void) => Promise<Result>;
type Tools = {
  // deno-lint-ignore no-explicit-any
  ask: (p: { content: any; schema?: Record<string, unknown>; system?: string }) => Promise<{ text: string; usage: Usage }>;
  // deno-lint-ignore no-explicit-any
  parseJson: (t: string) => any;
  photoOf: (b: Record<string, unknown>) => { data: string; media: "image/jpeg" | "image/png" | "image/webp" | "image/gif" };
  fail: (status: number, msg: string) => Error;
};

const str = { type: "string" };
const obj = (properties: Record<string, unknown>) =>
  ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const numOrNull = { anyOf: [{ type: "number" }, { type: "null" }] };

const SYSTEM = `You read car service invoices and auto-parts receipts for a household's garage log. Be exact with numbers:
copy dates, mileage and totals as printed, and leave a field empty rather than guess it.`;

export function garageHandlers({ ask, parseJson, photoOf, fail }: Tools): Record<string, Handler> {
  return {
    async g_receipt(b, guard) {
      const shots = (Array.isArray(b.images) ? b.images : [b]).slice(0, 3).map((x) => photoOf(x as Record<string, unknown>));
      const jobs = (Array.isArray(b.jobs) ? b.jobs.slice(0, 60) : [])
        .map((j: { id?: unknown; name?: unknown }) => ({ id: String(j.id || "").slice(0, 40), name: String(j.name || "").slice(0, 60) }))
        .filter((j) => j.id);
      if (!jobs.length) throw fail(400, "No job list was sent.");
      guard();
      const { text, usage } = await ask({
        system: SYSTEM,
        content: [
          ...shots.map(({ data, media }) => ({ type: "image" as const, source: { type: "base64" as const, media_type: media, data } })),
          { type: "text", text: `${shots.length > 1 ? "These photos are pages of one receipt or invoice, in order." : "This is a receipt or invoice for work on a car, or for parts."}
The car: ${String(b.car || "").slice(0, 60)}.
- "shop": the business name, or "".
- "date": the date of the work or sale as YYYY-MM-DD, or "".
- "odometer": the mileage in (or out) printed on the invoice as a whole number, or null if none is printed.
- "total": the total paid in dollars, after tax, or null.
- "jobs": the ids of the jobs below that this receipt shows were done (an oil change with a new filter is both oil jobs if both are listed; a "multi-point inspection" alone is not a brake inspection unless brakes are measured):
${jobs.map((j) => `  ${j.id}: ${j.name}`).join("\n")}
- "other": any other work done that isn't one of those jobs, in a few plain words, or "".
- "parts": the main parts or fluids, briefly, or "".` },
        ],
        schema: obj({ shop: str, date: str, odometer: numOrNull, total: numOrNull, jobs: { type: "array", items: str }, other: str, parts: str }),
      });
      const out = parseJson(text);
      const ids = new Set(jobs.map((j) => j.id));
      out.jobs = [...new Set((out.jobs || []).filter((j: string) => ids.has(j)))];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(out.date || "")) out.date = "";
      if (out.odometer != null) out.odometer = Number.isFinite(+out.odometer) && +out.odometer > 0 ? Math.round(+out.odometer) : null;
      return { result: out, usage };
    },
  };
}
