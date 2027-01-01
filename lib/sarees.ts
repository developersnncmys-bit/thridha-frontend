export type Tier = 'bridal' | 'festive' | 'everyday';

// Weave names are admin-controlled — the storefront pulls them from the
// backend Categories collection at runtime (see FilterRail / Nav). Keeping
// this as `string` means adding a new category in the admin panel doesn't
// require a matching type-union edit here.
export type Weave = string;

// Stock / availability ribbons rendered on the product card and the
// product detail page. Kept here so the catalog data, ProductCard,
// ProductDetail and the future admin API all share one vocabulary.
export type BadgeKind = 'ready' | 'fast' | 'last';

export const BADGE_LABEL: Record<BadgeKind, string> = {
  ready: 'Ready To Ship',
  fast: 'Selling Fast',
  last: 'Last Chance',
};

export type Saree = {
  id: string;
  name: string;
  // Authoritative discriminator set by the backend adapter — never sniff
  // the id prefix to distinguish sarees from apparels; use this instead.
  productType?: 'saree' | 'apparel';
  weave: Weave;
  region: string;
  tier: Tier;
  price: number; // INR
  mrp: number;   // INR — pre-discount, always present so every card can show a strike-through + % off
  badges: BadgeKind[]; // stock signals; can be empty
  story: string;
  image: string; // public-rooted path
  palette: string[]; // hex tones drawn from the saree, used for accents
  details: {
    length: string;
    blouse: string;
    zari: string;
    weight?: string;
  };
  // Occasion tag (wedding, festive, casual…) sourced from the admin panel.
  // Stored as the occasion id so the filter rail can group by it.
  occasion?: string;
  // Homepage / nav curation flags — 'bestseller' | 'new_in' | 'sale'.
  flags?: string[];
  // Live inventory count from the backend. `undefined` means "unknown"
  // (e.g. static demo entries in this file) and is treated as in-stock.
  // 0 or negative → out of stock (card shows OOS ribbon, detail page
  // disables Add-to-Cart / Buy-It-Now).
  stock?: number;
  // Optional gallery sourced from the backend admin panel. Each entry pairs
  // a URL / data URL with a colour label; the storefront groups colourway
  // swatches by unique colour and filters the gallery to matching images.
  images?: { url: string; color: string }[];
  // Present when the product is an apparel (surfaced via the apparel
  // adapter). The PDP renders a per-size picker above Add-to-Cart and
  // gates checkout on a size selection; sarees have no sizes and skip
  // the picker entirely. Only sizes with stock > 0 are stored here —
  // the controller strips zero-stock rows so the shopper only sees
  // sizes they can actually buy.
  sizes?: { size: string; stock: number }[];
  // Per-colour size inventory. When present, `sizes` is an aggregate
  // union and this array holds the per-colour breakdown so the PDP can
  // show only sizes available in the selected colour.
  colorSizes?: { color: string; price?: number; mrp?: number; sizes: { size: string; stock: number }[] }[];
  // Admin-entered style number. Shown on the PDP below the product name.
  styleNo?: string;
};

export const TIERS: Record<
  Tier,
  {
    id: Tier;
    title: string;
    sub: string;
    range: string;
    minPrice: number;
    maxPrice: number;
    blurb: string;
  }
> = {
  bridal: {
    id: 'bridal',
    title: 'Bridal',
    sub: 'Bridal',
    range: '₹25,000 and beyond',
    minPrice: 25000,
    maxPrice: Infinity,
    blurb:
      'Bridal-grade weaves, finished by master hands and meant to be folded into the next century.',
  },
  festive: {
    id: 'festive',
    title: 'Festive',
    sub: 'Festive',
    range: '₹8,000 — ₹25,000',
    minPrice: 8000,
    maxPrice: 25000,
    blurb:
      'Festive weaves built for the lit hour — temples, gatherings, the family portrait that hangs in the hall.',
  },
  everyday: {
    id: 'everyday',
    title: 'Everyday',
    sub: 'Everyday',
    range: 'From ₹2,500',
    minPrice: 2500,
    maxPrice: 8000,
    blurb:
      'Drapes that move with the morning — light on the shoulder, easy on the loom, faithful in the wash.',
  },
};


export const REGIONS = [
  {
    id: 'banarasi',
    name: 'Banarasi',
    place: 'Varanasi · Uttar Pradesh',
    era: 'since the Mughal court · 14th century',
    palette: ['#6B0E1F', '#C9A961', '#1B0E0A'],
    fact:
      'A bridal Banarasi can use up to 5,600 thread wires set by hand on a pit loom. Akbar’s court is recorded as keeping more than a thousand weavers — the saree was, for a time, a kind of currency.',
    image: '/story/banarasi story.webp',
  },
  {
    id: 'kanjivaram',
    name: 'Kanjeevaram',
    place: 'Kanchipuram · Tamil Nadu',
    era: 'since the Chola dynasty · 9th century',
    palette: ['#0E4D5C', '#C9A961', '#6B0E1F'],
    fact:
      'The body, the border, and the pallu are woven separately and then interlocked by hand at a join called the petni — meaning a Kanjeevaram is, in truth, three sarees fused into one.',
    image: '/story/kanjeevaram story.webp',
  },
  {
    id: 'mysore',
    name: 'Mysore Silk',
    place: 'Mysuru · Karnataka',
    era: 'since Tipu Sultan · 1780',
    palette: ['#1E1B3A', '#E2C98A', '#8C6B2F'],
    fact:
      'Tipu Sultan imported the silkworms from China in the 1780s to begin Karnataka’s own line of silk. Every genuine Mysore Silk today carries a gold-foil hologram — a state-issued promise of purity.',
    image: '/story/Mysore silk story.webp',
  },
  {
    id: 'mangalagiri',
    name: 'Mangalagiri',
    place: 'Mangalagiri · Andhra Pradesh',
    era: 'since the 15th century',
    palette: ['#C9A961', '#3A2A22', '#EDE3D0'],
    fact:
      'Woven at the foothills of the Mangalagiri temple, the saree carries a GI tag and a Nizam-era border. The cotton-silk blend is crisp enough to hold a pleat through a long day without an iron.',
    image: '/story/banarasi story.webp',
  },
  {
    id: 'pochampally',
    name: 'Pochampally',
    place: 'Bhoodan Pochampally · Telangana',
    era: 'since the 1950s land-gift villages',
    palette: ['#1E1B3A', '#6B0E1F', '#EDE3D0'],
    fact:
      'The Silk City of India. Every Pochampally is resist-tied and dyed before the loom even moves — the geometry only reveals itself once warp meets weft. A UNESCO-listed tradition.',
    image: '/story/banarasi story.webp',
  },
  {
    id: 'gadwal',
    name: 'Gadwal',
    place: 'Jogulamba Gadwal · Telangana',
    era: 'since the Krishnadevaraya court · 16th century',
    palette: ['#C9A961', '#8C6B2F', '#1E1B3A'],
    fact:
      'A Gadwal is two weaves in one saree — a cotton body wedded to a silk pallu and silk border by the native interlock join. Folded famously small; tradition says one can pass through a matchbox.',
    image: '/story/banarasi story.webp',
  },
  {
    id: 'patola',
    name: 'Patola',
    place: 'Patan · Gujarat',
    era: 'since the 12th century',
    palette: ['#6B0E1F', '#0E4D5C', '#E2C98A'],
    fact:
      'In a Patola, both warp and weft are tie-dyed before weaving — a technique called double ikat. Only three families in the world still know it. Six months to four years per saree, and the colour does not fade in three hundred years.',
    image: '/story/patola.webp',
  },
];

export function formatINR(amount: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

// Kebab-case slug from any text — used to build human-readable product
// URLs (`/shop/mayura-kanjivaram`) instead of exposing backend ids.
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

// URL segment for a product. Prefers the admin-entered styleNo (slugified)
// so the URL matches what the admin typed. Falls back to the backend id so
// products without a styleNo still get a stable URL.
export function productSlug(saree: Pick<Saree, 'id' | 'name' | 'styleNo'>): string {
  return (saree.styleNo && slugify(saree.styleNo)) || saree.id;
}

// ── Colorways ─────────────────────────────────────────────────────────────
//
// Each saree is shown on the PDP with a short list of available colorways
// the customer can switch between. Real product variants would live in the
// SAREES data with their own SKUs and images; until that's wired up, we
// derive a deterministic 4–5 colorway set from the saree's existing
// `palette` plus a curated bank of common saree colors. This guarantees
// the PDP always has a populated swatch row without having to hand-author
// variants per saree.

export type Colorway = {
  id: string;
  name: string;
  hex: string;
};

// Full catalog of common heirloom saree colors with friendly names.
// Exported so the shop's Color filter and the PDP swatch row share one
// source of truth. Ordered by hue family so the rail reads as a colour
// wheel from warm to cool, with neutrals at the seams.
//
// Hex values are saturated enough that each colour reads as itself at the
// 32px swatch size — when the rail was previously rendered with muted
// heirloom tones, every primary looked like a different pastel.
export const STANDARD_COLORWAYS: Colorway[] = [
  // Reds
  { id: 'red', name: 'Red', hex: '#DC2626' },
  { id: 'maroon', name: 'Maroon', hex: '#7E1D1D' },
  { id: 'wine', name: 'Wine', hex: '#4A0815' },
  // Pinks
  { id: 'pink', name: 'Pink', hex: '#DB2777' },
  { id: 'magenta', name: 'Magenta', hex: '#A21CAF' },
  // Oranges / rust
  { id: 'orange', name: 'Orange', hex: '#F97316' },
  { id: 'rust', name: 'Rust', hex: '#C2410C' },
  // Yellows / golds
  { id: 'yellow', name: 'Yellow', hex: '#EAB308' },
  { id: 'mustard', name: 'Mustard', hex: '#A16207' },
  { id: 'gold', name: 'Gold', hex: '#DAA520' },
  // Neutrals
  { id: 'cream', name: 'Cream', hex: '#FEF3C7' },
  { id: 'ivory', name: 'Ivory', hex: '#F2E9D8' },
  { id: 'beige', name: 'Beige', hex: '#D6BD8C' },
  { id: 'white', name: 'White', hex: '#FFFFFF' },
  // Greens
  { id: 'mint', name: 'Mint', hex: '#34D399' },
  { id: 'green', name: 'Green', hex: '#16A34A' },
  { id: 'olive', name: 'Olive', hex: '#65A30D' },
  { id: 'forest', name: 'Dark Green', hex: '#166534' },
  // Blue-greens
  { id: 'teal', name: 'Teal', hex: '#0D9488' },
  { id: 'peacock', name: 'Peacock', hex: '#0E7490' },
  // Blues
  { id: 'sky', name: 'Sky Blue', hex: '#0EA5E9' },
  { id: 'blue', name: 'Blue', hex: '#2563EB' },
  { id: 'navy', name: 'Navy Blue', hex: '#1E40AF' },
  { id: 'midnight', name: 'Dark Blue', hex: '#1E1B4B' },
  // Purples
  { id: 'lavender', name: 'Lavender', hex: '#C4B5FD' },
  { id: 'purple', name: 'Purple', hex: '#9333EA' },
  // Browns / blacks / grays
  { id: 'brown', name: 'Brown', hex: '#92400E' },
  { id: 'grey', name: 'Grey', hex: '#6B7280' },
  { id: 'black', name: 'Black', hex: '#000000' },
];

// RGB-distance helpers — also used by the shop Color filter and by the
// product-images colorway gallery, so kept here next to the colorway data.
function hexToRgbTriplet(hex: string): [number, number, number] {
  const h = hex.replace('#', '').padEnd(6, '0');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function rgbDist(a: string, b: string): number {
  const [r1, g1, b1] = hexToRgbTriplet(a);
  const [r2, g2, b2] = hexToRgbTriplet(b);
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}

// Each saree belongs to EXACTLY ONE color group — the standard colorway
// whose hex is nearest to the saree's primary palette tone. This keeps
// the counts clean (sum of counts = catalog size) and avoids the overlap
// problems a threshold-based match has when the standard palette grows
// large enough that neighbouring colours fall within range of each other.
export function getSareeColorGroup(saree: Saree): string {
  const primary = saree.palette[0];
  if (!primary) return STANDARD_COLORWAYS[0].id;
  let bestId = STANDARD_COLORWAYS[0].id;
  let bestDist = Infinity;
  for (const c of STANDARD_COLORWAYS) {
    const d = rgbDist(primary, c.hex);
    if (d < bestDist) {
      bestDist = d;
      bestId = c.id;
    }
  }
  return bestId;
}

// True when the saree's home colour group matches the given colorway id.
export function sareeMatchesColor(saree: Saree, colorId: string): boolean {
  return getSareeColorGroup(saree) === colorId;
}

// Match a hex string to a known colorway name when possible (so the
// saree's own palette swatches get sensible labels). Falls back to a
// generic "Heirloom" / "Atelier" suffix if we don't recognise the tone.
function nameForHex(hex: string, fallbackIndex: number): string {
  const lower = hex.toLowerCase();
  const matchKnown = STANDARD_COLORWAYS.find((c) => c.hex.toLowerCase() === lower);
  if (matchKnown) return matchKnown.name;
  const suffixes = ['Atelier', 'Heirloom', 'Original', 'Signature'];
  return suffixes[fallbackIndex % suffixes.length];
}

// Case-insensitive lookup in the curated palette so an admin who typed
// "Peacock" gets the same swatch hex as the shop's Peacock filter.
function findStandardColorway(label: string): Colorway | undefined {
  const norm = label.trim().toLowerCase();
  if (!norm) return undefined;
  return STANDARD_COLORWAYS.find(
    (c) => c.id === norm || c.name.toLowerCase() === norm,
  );
}

export function getColorways(saree: Saree): Colorway[] {
  // Admin-supplied gallery wins when it carries colour labels — each unique
  // label becomes a swatch, sourced from STANDARD_COLORWAYS when the label
  // matches a known colour name (so the hex is real), otherwise falling
  // back to the saree's primary palette tone.
  // Helper: parse a raw colour string in "Name|#hex" or plain name/hex form
  // into a Colorway. Returns null when the raw value is empty.
  function parseColorEntry(raw: string): Colorway | null {
    raw = raw.trim();
    if (!raw) return null;
    let colorName = raw;
    let colorHex: string | null = null;
    if (raw.includes('|')) {
      const idx = raw.indexOf('|');
      colorName = raw.slice(0, idx).trim();
      const h = raw.slice(idx + 1).trim();
      if (/^#[0-9a-fA-F]{3,8}$/.test(h)) colorHex = h;
    } else if (/^#[0-9a-fA-F]{3,8}$/.test(raw)) {
      colorHex = raw;
      colorName = raw;
    }
    const key = colorName.toLowerCase();
    if (colorHex) return { id: key, name: colorName, hex: colorHex };
    const std = findStandardColorway(colorName);
    if (std) return { id: key, name: std.name, hex: std.hex };
    return { id: key, name: colorName.replace(/\b\w/g, (m) => m.toUpperCase()), hex: saree.palette[0] ?? '#8C6B2F' };
  }

  const adminImages = (saree.images ?? []).filter((i) => i.url && i.color?.trim());
  if (adminImages.length > 0 || (saree.colorSizes && saree.colorSizes.length > 0)) {
    const seenLabels = new Set<string>();
    const out: Colorway[] = [];

    // First pass: derive swatches from gallery images that carry a colour label.
    adminImages.forEach((img) => {
      const cw = parseColorEntry(img.color!);
      if (!cw || seenLabels.has(cw.id)) return;
      seenLabels.add(cw.id);
      out.push(cw);
    });

    // Second pass: any colour defined in colorSizes but without a matching
    // labelled image still gets a swatch (the admin may have set up the
    // colour variant without uploading a colour-tagged image).
    (saree.colorSizes ?? []).forEach((cs) => {
      const cw = parseColorEntry(cs.color);
      if (!cw || seenLabels.has(cw.id)) return;
      seenLabels.add(cw.id);
      out.push(cw);
    });

    if (out.length > 0) return out;
  }

  const seen = new Set<string>();
  const out: Colorway[] = [];

  // Start with the saree's own palette so its actual woven tones are
  // always pickable (and selected by default).
  saree.palette.forEach((hex, i) => {
    const key = hex.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ id: `palette-${i}`, name: nameForHex(hex, i), hex: key });
  });

  // Top up with curated standards so every PDP shows ~5 options.
  for (const c of STANDARD_COLORWAYS) {
    if (out.length >= 5) break;
    const key = c.hex.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(c);
  }
  return out;
}
