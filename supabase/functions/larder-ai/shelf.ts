// The Reading Room Library's shelf photo: the books whose spines Alfred can read in one photo of a bookshelf.
// Private to the owner, like r_feed (index.ts refuses r_* calls from household members). Nothing is stored here:
// the Library shows the list, James ticks what's right, and only then are books added (looked up at Open Library).
//
//   r_shelf { image, media_type } -> { books: [{ title, author, sure }], unread }
//     sure: false when a spine was only partly legible and the title is a best guess (the room leaves those unticked).
//     unread: roughly how many spines couldn't be read at all.

type Usage = { input: number; output: number; searches: number };
type Result = { result: Record<string, unknown>; usage?: Usage };
type Handler = (b: Record<string, unknown>, guard: () => void) => Promise<Result>;
type Tools = {
  // deno-lint-ignore no-explicit-any
  ask: (p: { content: any; schema?: Record<string, unknown>; effort?: "low" | "medium" | "high"; system?: string; maxTokens?: number }) =>
    Promise<{ text: string; usage: Usage }>;
  // deno-lint-ignore no-explicit-any
  parseJson: (t: string) => any;
  photoOf: (b: Record<string, unknown>) => { data: string; media: "image/jpeg" | "image/png" | "image/webp" | "image/gif" };
  fail: (status: number, msg: string) => Error;
};

const str = { type: "string" };
const obj = (properties: Record<string, unknown>) =>
  ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });

const SYSTEM = `You read book spines in photos of a home bookshelf, to help someone catalogue the books they own.
Read every spine you can, left to right, shelf by shelf. Spines are often printed sideways: read them either way up.
Give the title as printed (no series numbers or publisher), and the author's name as printed (surname alone is fine).
If a spine is only partly legible and you can recognise the book with reasonable confidence, give your best reading
with sure=false. Never invent a book you can't see; skip spines you can't read and count them in "unread".`;

export function shelfHandlers({ ask, parseJson, photoOf }: Tools): Record<string, Handler> {
  return {
    async r_shelf(b, guard) {
      const { data, media } = photoOf(b);
      guard();
      const { text, usage } = await ask({
        system: SYSTEM,
        effort: "medium",
        content: [
          { type: "image", source: { type: "base64", media_type: media, data } },
          { type: "text", text: "List the books on these shelves." },
        ],
        schema: obj({ books: { type: "array", items: obj({ title: str, author: str, sure: { type: "boolean" } }) }, unread: { type: "integer" } }),
      });
      const out = parseJson(text);
      const seen = new Set<string>();
      const books = (Array.isArray(out.books) ? out.books : [])
        .map((x: { title?: unknown; author?: unknown; sure?: unknown }) => ({
          title: String(x.title || "").replace(/\s+/g, " ").trim().slice(0, 200),
          author: String(x.author || "").replace(/\s+/g, " ").trim().slice(0, 120),
          sure: x.sure !== false,
        }))
        .filter((x: { title: string }) => x.title && !seen.has(x.title.toLowerCase()) && seen.add(x.title.toLowerCase()))
        .slice(0, 150);
      return { result: { books, unread: Math.max(0, Number(out.unread) || 0) }, usage };
    },
  };
}
