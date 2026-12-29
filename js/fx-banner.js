// Room colours and banners (whimsy "room-colours"; James, 10 Dec 2026): each room's header becomes a banner in the
// room's own colour (css/base.css, [data-room]) with the room's drawing on the right, and once the banner has scrolled
// away a slim bar in the same colour keeps the room's name at the top. The colours are in css/base.css; the drawings
// and the bar are here (WHIMSY.md rule 5). With the switch off, nothing here shows and every room keeps its own header.
//
//   import { mountBanner } from "./js/fx-banner.js";
//   mountBanner("larder");     // js/shell.js calls this for every room
//
// One standard for every drawing: a 170×110 box, cream line at 2.2, a pale wash for solid shapes, and a single brass
// accent. Nothing moves (rule 1: a banner marks nothing happening).

const LINE = 'stroke="#fbf3e3" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"';
const WASH = 'fill="rgba(255,255,255,.13)"';
const BRASS = "#e2b45c";

/** Each room's drawing: the inside of an <svg viewBox="0 0 170 110">. */
export const ART = {
  // An open ledger with a pen across it, and two coins.
  ledger: `<g ${LINE}><path d="M18 34q26-9 52 0v54q-26-9-52 0z" ${WASH}/><path d="M70 34q26-9 52 0v54q-26-9-52 0z" ${WASH}/>
    <path d="M27 48h34M27 58h34M27 68h24M79 48h34M79 58h34M79 68h20"/><path d="M98 82l30-42"/></g>
    <circle cx="140" cy="86" r="8" fill="${BRASS}"/><circle cx="152" cy="80" r="8" fill="none" stroke="${BRASS}" stroke-width="2.2"/>`,
  // A desk clock on its feet, and a lit candle.
  focus: `<g ${LINE}><circle cx="74" cy="56" r="32" ${WASH}/><path d="M74 36v20l14 9M56 86l-7 10M92 86l7 10"/>
    <path d="M124 60h14v36h-14z" ${WASH}/><path d="M118 96h26"/></g>
    ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => { const a = i * Math.PI / 6, r = i % 3 ? 1.3 : 2.1; return `<circle cx="${(74 + 25 * Math.sin(a)).toFixed(1)}" cy="${(56 - 25 * Math.cos(a)).toFixed(1)}" r="${r}" fill="#fbf3e3"/>`; }).join("")}
    <path d="M131 40c5 7 5 12 0 16-5-4-5-9 0-16z" fill="${BRASS}"/>`,
  // Jars and a loaf on a shelf; the middle jar holds honey.
  larder: `<g ${LINE}><path d="M8 92h154M8 24h154"/><path d="M22 54h26v38H22zM19 47h32v7H19z" ${WASH}/>
    <path d="M62 40h30v52H62zM59 33h36v7H59z" ${WASH}/><path d="M104 92V70q0-16 24-16t24 16v22z" ${WASH}/><path d="M118 62v8M128 59v10M138 62v8"/>
    <path d="M27 66h16"/></g><path d="M66 60h22v28H66z" fill="${BRASS}" opacity=".95"/>`,
  // A ruled sheet with a margin, an inkwell and a quill.
  desk: `<g ${LINE}><path d="M18 20h62v74H18z" ${WASH}/><path d="M36 36h34M36 46h34M36 56h34M36 66h22M28 20v74"/>
    <path d="M100 74h36l-4 20h-28z" ${WASH}/><path d="M106 74v-6h24v6"/><path d="M118 70q12-36 36-58q-4 32-32 60" ${WASH}/></g>
    <circle cx="118" cy="84" r="4.5" fill="${BRASS}"/>`,
  // A kettlebell and a barbell on the floor.
  training: `<g ${LINE}><path d="M56 48a18 18 0 1 1 36 0"/><circle cx="74" cy="70" r="24" ${WASH}/>
    <path d="M100 90h62M112 78v24M106 82v16M150 78v24M156 82v16"/><path d="M8 102h154" opacity=".5"/></g>
    <rect x="68" y="62" width="12" height="16" rx="3" fill="${BRASS}"/>`,
  // A checklist on a clipboard, and a pencil.
  todo: `<g ${LINE}><path d="M24 20h70v80H24z" ${WASH}/><path d="M46 14h26v10H46z" ${WASH}/>
    <path d="M36 40l4 4 8-8M36 60l4 4 8-8"/><rect x="36" y="76" width="10" height="10" rx="2"/><path d="M58 40h26M58 60h26M58 81h20"/>
    <path d="M112 96l28-62 8 4-28 62z" ${WASH}/><path d="M112 96l1-11 7 4z"/></g><path d="M140 34l8 4 3-7-8-4z" fill="${BRASS}"/>`,
  // A studio microphone on its stand, and the ON AIR lamp.
  podcast: `<g ${LINE}><rect x="52" y="14" width="32" height="50" rx="16" ${WASH}/><path d="M60 30h16M60 39h16M60 48h16"/>
    <path d="M44 50a24 24 0 0 0 48 0M68 74v18M52 94h32"/></g>
    <rect x="104" y="30" width="58" height="28" rx="6" fill="${BRASS}"/>
    <text x="133" y="49" font-family="Figtree, system-ui, sans-serif" font-weight="700" font-size="12" fill="#3a2a10" text-anchor="middle" letter-spacing="1.2">ON AIR</text>`,
  // A stack of books, and a banker's lamp throwing a pool of light.
  reading: `<g ${LINE}><path d="M8 94h154"/><path d="M16 76h82v18H16z" ${WASH}/><path d="M24 58h70v18H24z" ${WASH}/><path d="M14 40h76v18H14z" ${WASH}/>
    <path d="M30 76v18M80 58v18M26 40v18"/><path d="M124 94h32M140 94V54"/><path d="M118 52q22-22 44 0z" ${WASH}/></g>
    <path d="M122 56h36l8 34h-52z" fill="${BRASS}" opacity=".22"/><ellipse cx="140" cy="53" rx="14" ry="2.6" fill="${BRASS}"/>`,
  // A tennis ball, a bone, and a paw print.
  clubhouse: `<g ${LINE}><circle cx="44" cy="66" r="22" ${WASH}/><path d="M26 54q18 9 36 0M26 78q18-9 36 0"/>
    <path d="M90 82q-8-6-2-13t13-1l26-18q-1-9 7-10t9 7q8 1 6 9t-11 6l-26 18q3 9-5 11t-11-5z" ${WASH}/></g>
    <g fill="${BRASS}"><ellipse cx="128" cy="28" rx="7" ry="6"/><circle cx="117" cy="19" r="3.2"/><circle cx="125" cy="13" r="3.2"/><circle cx="135" cy="14" r="3.2"/><circle cx="141" cy="22" r="3.2"/></g>`,
  // A pegboard of tools: a spanner, a hammer and a screwdriver.
  garage: `<g ${LINE}><rect x="14" y="12" width="142" height="84" rx="4" ${WASH}/></g>
    <g fill="rgba(255,255,255,.32)">${Array.from({ length: 28 }, (_, i) => `<circle cx="${28 + (i % 7) * 20}" cy="${24 + Math.floor(i / 7) * 20}" r="1.7"/>`).join("")}</g>
    <g ${LINE}><path d="M40 30v44"/><path d="M33 26a7 7 0 0 0 14 0M33 78a7 7 0 0 1 14 0"/><path d="M84 38v46"/><path d="M114 26l6 18M120 44l-6 4 10 34 6-2-6-34z"/></g>
    <path d="M72 26h24v12H72z" fill="${BRASS}"/>`,
  // Two jackets on a rail; brass buttons on the near one.
  wardrobe: `<g ${LINE}><path d="M8 18h154"/>
    <path d="M58 18v6q0 4-4 5M58 29l-24 14h48z"/><path d="M34 43l-8 52h64l-8-52" ${WASH}/><path d="M46 43l12 24 12-24M58 67v28"/>
    <path d="M122 18v6q0 4-4 5M122 29l-20 12h40z"/><path d="M102 41l-4 50h48l-4-50" ${WASH}/><path d="M112 41l10 18 10-18M122 59v32"/></g>
    <circle cx="64" cy="76" r="2.6" fill="${BRASS}"/><circle cx="64" cy="86" r="2.6" fill="${BRASS}"/>`,
};

const CSS = `
.rb-art{display:none}
html.w-room-colours header.rb .rb-art{display:block;position:absolute;right:12px;bottom:8px;width:132px;height:86px;z-index:0;pointer-events:none}
html.w-room-colours header.rb.rb-busy .rb-art{opacity:.28}
@media (min-width:700px){html.w-room-colours header.rb.rb-busy .rb-art{opacity:1;right:calc(var(--rb-side, 0px) + 20px)}}
@media (max-width:420px){html.w-room-colours header.rb .rb-art{width:104px;height:68px;right:8px}}
.rb-bar{display:none}
html.w-room-colours .rb-bar{display:flex;position:fixed;left:0;right:0;top:0;z-index:50;align-items:center;gap:10px;
  padding:0 max(16px, env(safe-area-inset-right)) 0 max(16px, env(safe-area-inset-left));height:calc(46px + env(safe-area-inset-top));padding-top:env(safe-area-inset-top);
  background:var(--room-band);color:var(--on-room);box-shadow:0 2px 12px rgba(0,0,0,.18);
  transform:translateY(-110%);opacity:0;transition:transform .22s ease, opacity .22s ease;pointer-events:none}
html.w-room-colours .rb-bar.on{transform:none;opacity:1;pointer-events:auto}
.rb-bar a{color:inherit;text-decoration:none;font:600 18px/1 var(--body);padding:8px 6px 8px 0;min-height:auto}
.rb-bar b{font-family:var(--display);font-weight:var(--display-w);font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rb-bar svg{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
@media (prefers-reduced-motion: reduce){.rb-bar{transition:none}}
`;

/** The Library's cases (James, 29 Dec 2026): a small drawing on each case's band, in the same line and wash, so the
 *  office shelves, the NAS, the Kindle, the records and Goodreads each look like their own piece of furniture. 120×80 box. */
export const SHELF_ART = {
  // An office chair, with a book left on the seat.
  paper: `<g ${LINE}><rect x="46" y="5" width="34" height="33" rx="8" ${WASH}/><path d="M63 38v8"/>
    <path d="M38 47q25-6 50 0v6q-25 6-50 0z" ${WASH}/><path d="M38 51v-11h9M88 51v-11h-9"/>
    <path d="M63 57v9M63 66l-20 6M63 66l20 6M63 66l-8 9M63 66l8 9"/></g>
    <g fill="#fbf3e3"><circle cx="43" cy="73" r="2.4"/><circle cx="83" cy="73" r="2.4"/><circle cx="55" cy="76" r="2.4"/><circle cx="71" cy="76" r="2.4"/></g>
    <path d="M52 43.5l17-1.5 1 4-17 1.5z" fill="${BRASS}"/>`,
  // A two-bay NAS with its lights on, and its cable.
  nas: `<g ${LINE}><rect x="32" y="8" width="52" height="60" rx="4" ${WASH}/><rect x="38" y="15" width="18" height="40" rx="2"/>
    <rect x="60" y="15" width="18" height="40" rx="2"/><path d="M42 22h10M42 26h10M42 30h10M64 22h10M64 26h10M64 30h10M38 68v4M78 68v4"/>
    <path d="M84 48q16 0 16 12t12 14"/></g><circle cx="42" cy="61" r="2.2" fill="${BRASS}"/><circle cx="49" cy="61" r="2.2" fill="${BRASS}"/>`,
  // An e-reader with a page of text and a dog-eared bookmark.
  kindle: `<g ${LINE}><rect x="42" y="4" width="38" height="70" rx="6" ${WASH}/><rect x="47" y="10" width="28" height="52" rx="1.5"/>
    <path d="M51 20h18M51 26h20M51 32h16M51 38h20M51 44h12M51 50h18"/><path d="M57 68h8"/></g>
    <path d="M75 10h-7l7 7z" fill="${BRASS}"/>`,
  // A banker's lamp on a pair of books, its pull chain in brass.
  goodreads: `<g ${LINE}><path d="M30 70h56v6H30zM34 64h48v6H34z" ${WASH}/><path d="M48 64q10-6 20 0"/><path d="M58 61V40"/>
    <path d="M34 40q0-16 24-16t24 16z" ${WASH}/><path d="M30 40h56"/></g>
    <path d="M76 40v10" stroke="${BRASS}" stroke-width="1.6"/><circle cx="76" cy="52" r="2.4" fill="${BRASS}"/>`,
  // A record player, a record on the platter and the arm across it.
  records: `<g ${LINE}><path d="M10 46h100v18H10z" ${WASH}/><ellipse cx="50" cy="42" rx="34" ry="8" ${WASH}/>
    <path d="M96 46V22q0-4-4-4h-10l-12 22"/><circle cx="96" cy="26" r="4"/><path d="M16 64v4M104 64v4"/></g>
    <circle cx="20" cy="55" r="2.6" fill="#fbf3e3"/><ellipse cx="50" cy="42" rx="9" ry="2.2" fill="${BRASS}"/>`,
};

/** One of the Library's case drawings as a whole <svg>, or "" for an unknown case. Hidden with room-colours off. */
export const shelfArt = (id) => (SHELF_ART[id] ? `<svg class="caseart" viewBox="0 0 120 80" aria-hidden="true">${SHELF_ART[id]}</svg>` : "");

/** Turn this room's headers into banners, and add the slim bar. Safe to call twice; does nothing for an unknown room. */
export function mountBanner(room, { icon = "" } = {}) {
  if (!ART[room] || document.querySelector(".rb-bar")) return;
  document.documentElement.dataset.room = room;
  const st = document.createElement("style"); st.id = "fx-banner-css"; st.textContent = CSS; document.head.appendChild(st);

  const heads = [...document.querySelectorAll("header")].filter((h) => h.querySelector("h1"));
  for (const h of heads) {
    h.classList.add("rb");
    const art = document.createElement("span");
    art.className = "rb-art"; art.setAttribute("aria-hidden", "true");
    art.innerHTML = `<svg viewBox="0 0 170 110">${ART[room]}</svg>`;
    h.appendChild(art);
  }

  // The slim bar: the room's icon and the title of whichever header is showing, once that header has scrolled away.
  const bar = document.createElement("div");
  bar.className = "rb-bar"; bar.setAttribute("aria-hidden", "true");
  document.body.appendChild(bar);
  let last = "";
  const showing = () => heads.find((h) => h.getClientRects().length);
  // A header with something beside its title on the right (the Ledger's purse, the Focus tally, the Journal button)
  // keeps that in front of a fainter drawing. Measured while the header is showing (a hidden tab has no layout), and
  // again whenever its contents change size (the Reading Room's lamp line fills in after load).
  const measure = (h) => {
    const hr = h.getBoundingClientRect(); if (!hr.width) return;
    const side = [...h.children].find((c) => !c.classList.contains("rb-art") && !c.querySelector("h1") && c.tagName !== "H1"
      && c.getClientRects().length && c.getBoundingClientRect().left > hr.left + hr.width * 0.4);
    h.classList.toggle("rb-busy", !!side);
    // On a wide screen the drawing steps left of it instead of fading.
    if (side) h.style.setProperty("--rb-side", Math.ceil(hr.right - side.getBoundingClientRect().left) + "px");
  };
  const update = () => {
    const h = showing(), r = h?.getBoundingClientRect();
    if (h) measure(h);
    const on = !!r && r.bottom < 0;
    bar.classList.toggle("on", on);
    if (!h) return;
    // A room with one back link above all its tabs (the Larder, the Wardrobe) keeps it outside the headers: use that.
    const visible = (a) => !a.hidden && a.getClientRects().length;
    const back = [...h.querySelectorAll("a.back")].find((a) => !a.hidden)
      || [...document.querySelectorAll("a.back")].find((a) => !a.closest("header") && visible(a));
    const title = h.querySelector("h1").textContent.trim();
    const key = title + "|" + (back?.getAttribute("href") || "");
    if (key !== last) {
      last = key;
      bar.innerHTML = (back ? `<a href="${back.getAttribute("href")}" tabindex="-1">←</a>` : "") + icon + `<b></b>`;
      bar.querySelector("b").textContent = title;
      if (back) bar.querySelector("a").addEventListener("click", (e) => { e.preventDefault(); back.click(); });
    }
  };
  let queued = false;
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; update(); }); } };
  addEventListener("scroll", schedule, { passive: true });
  addEventListener("hashchange", schedule);
  addEventListener("resize", schedule);
  const ro = new ResizeObserver(schedule);
  heads.forEach((h) => [...h.children].forEach((c) => ro.observe(c)));
  new MutationObserver(schedule).observe(document.body, { attributes: true, subtree: true, attributeFilter: ["hidden", "class"] });
  update();
}
