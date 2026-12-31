'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { SAREES, formatINR } from '@/lib/sarees';
import { cloudinaryUrl, type BackendPriceBucket } from '@/lib/api';
import { useHomeData } from '@/lib/home-data';

// Narrows the /shop target of each tile. One tab per catalogue — no
// combined "All" view, so every tile is always scoped to a single
// product type. Shoppers who want the merged catalogue click the
// section's View All link instead.
type TypeTab = 'saree' | 'apparel';
const TYPE_TABS: { id: TypeTab; label: string }[] = [
  { id: 'saree', label: 'Sarees' },
  { id: 'apparel', label: 'Apparels' },
];

// Fallback tiles used when the backend has no active price buckets
// of the active type. Each tile declares its own min/max in rupees so
// the storefront filter result matches the label exactly ("Under
// ₹10,000" → max=10000). 0 on either side means "unbounded on that
// side". Saree fallbacks pull sample images from the static SAREES
// catalogue; apparel fallbacks pull them from the live apparel pool
// at render time because the static catalogue doesn't ship apparels.
const sareeFallbackBuckets = [
  {
    label: 'Under ₹5,000',
    sub: 'Everyday Drapes',
    minPrice: 0,
    maxPrice: 5000,
    sampleId: 'mangalagiri-tulsi',
  },
  {
    label: 'Under ₹10,000',
    sub: 'Light Festive',
    minPrice: 0,
    maxPrice: 10000,
    sampleId: 'banarasi-saanjh',
  },
  {
    label: 'Under ₹25,000',
    sub: 'Festive Picks',
    minPrice: 0,
    maxPrice: 25000,
    sampleId: 'fancy-haldi',
  },
  {
    label: '₹25,000 & above',
    sub: 'Bridal · Heirloom',
    minPrice: 25000,
    maxPrice: 0,
    sampleId: 'banarasi-raktarani',
  },
];

// Apparel price bands match the typical kurta / lehenga / sharara
// price points — mostly under ₹20k, with a smaller heirloom tier for
// bridal-grade pieces. Starting price + image are filled in from the
// live apparel pool so these tiles never go stale against the real
// catalogue.
const apparelFallbackBands = [
  { label: 'Under ₹5,000',    sub: 'Everyday',        minPrice: 0,     maxPrice: 5000 },
  { label: 'Under ₹10,000',   sub: 'Festive Edit',    minPrice: 0,     maxPrice: 10000 },
  { label: 'Under ₹20,000',   sub: 'Occasion Wear',   minPrice: 0,     maxPrice: 20000 },
  { label: '₹20,000 & above', sub: 'Luxe · Bridal',   minPrice: 20000, maxPrice: 0 },
];

// Build a /shop URL that filters by the given price range and scopes
// to the given product type. 0 on either side of the price range is
// dropped so the resulting URL stays clean.
function priceHref(
  minPrice: number,
  maxPrice: number,
  type: TypeTab,
): string {
  const params = new URLSearchParams();
  if (minPrice > 0) params.set('minPrice', String(minPrice));
  if (maxPrice > 0) params.set('maxPrice', String(maxPrice));
  params.set('type', type);
  return `/shop?${params.toString()}`;
}

// Buckets created before the min/max fields existed only had a
// free-text `href` like "/shop?bracket=under-5k". Translate those
// legacy ids to the equivalent min/max range so the storefront
// filter still fires until the admin re-saves the bucket.
const LEGACY_BRACKETS: Record<string, { min: number; max: number }> = {
  'under-5k': { min: 0, max: 5000 },
  '5-15k': { min: 5000, max: 15000 },
  '15-30k': { min: 15000, max: 30000 },
  '30-60k': { min: 30000, max: 60000 },
  'above-60k': { min: 60000, max: 0 },
};

function hrefFromLegacy(href: string | undefined): string | null {
  if (!href) return null;
  const q = href.split('?')[1];
  if (!q) return null;
  const params = new URLSearchParams(q);
  const bracket = params.get('bracket');
  if (bracket && LEGACY_BRACKETS[bracket]) {
    const { min, max } = LEGACY_BRACKETS[bracket];
    // Return a type-agnostic /shop URL — tileHref will append the
    // currently-selected type at render time. Mirrors priceHref's
    // output minus the `type=` param.
    const params = new URLSearchParams();
    if (min > 0) params.set('minPrice', String(min));
    if (max > 0) params.set('maxPrice', String(max));
    const qs = params.toString();
    return qs ? `/shop?${qs}` : '/shop';
  }
  // Anything else (?tier=bridal, ?weave=...) stays as-is.
  return href;
}

// Uniform tile shape rendered by the JSX. Both backend buckets and the
// static fallbacks map into this so there's one render path. The price
// range is stored separately from the computed href so we can re-stitch
// the href with the active type tab at render time without recomputing
// the whole tile list on every tab click.
type TileData = {
  key: string;
  label: string;
  subtitle: string;
  image: string;
  startingPrice: number;
  minPrice: number;
  maxPrice: number;
  legacyHref: string | null;
};

function backendToTile(b: BackendPriceBucket): TileData {
  const min = b.minPrice ?? 0;
  const max = b.maxPrice ?? 0;
  // If the bucket predates the min/max fields, carry its legacy href
  // forward so the tile still works until the admin re-saves it with a
  // proper numeric range. Translated to a type-aware URL at render time.
  const legacyHref = min === 0 && max === 0 ? hrefFromLegacy(b.href) ?? '/shop' : null;
  return {
    key: b.id,
    label: b.label ?? '',
    subtitle: b.subtitle ?? '',
    image: b.image ?? '',
    startingPrice: b.startingPrice ?? 0,
    minPrice: min,
    maxPrice: max,
    legacyHref,
  };
}

// Compose the final /shop URL for a tile given the currently-selected
// type tab. Legacy buckets (no numeric range) ship their stored href
// with the type param appended; new buckets go through priceHref.
function tileHref(t: TileData, type: TypeTab): string {
  if (t.minPrice > 0 || t.maxPrice > 0) {
    return priceHref(t.minPrice, t.maxPrice, type);
  }
  if (t.legacyHref) {
    const sep = t.legacyHref.includes('?') ? '&' : '?';
    return `${t.legacyHref}${sep}type=${type}`;
  }
  return `/shop?type=${type}`;
}

export default function PromoBanner() {
  const { products: rawProducts, apparels: rawApparels, priceBuckets } = useHomeData();
  const loaded = rawProducts !== null;
  // Default tab is Sarees — matches historical behavior and loads with
  // a populated tile set even for shops that haven't added any apparels.
  const [activeType, setActiveType] = useState<TypeTab>('saree');

  // Backend-managed tiles, split by type. Legacy records without a
  // `type` field default to saree (same rule the backend applies).
  const backendTilesByType = useMemo<Record<TypeTab, TileData[]>>(() => {
    const result: Record<TypeTab, TileData[]> = { saree: [], apparel: [] };
    const sorted = priceBuckets
      .filter((b) => b.active !== false)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    for (const b of sorted) {
      const key: TypeTab = b.type === 'apparel' ? 'apparel' : 'saree';
      result[key].push(backendToTile(b));
    }
    return result;
  }, [priceBuckets]);

  // Saree fallbacks come from the static SAREES catalogue — those ids
  // pre-date the backend and are guaranteed to resolve.
  const sareeFallback: TileData[] = sareeFallbackBuckets.map((b) => {
    const sample = SAREES.find((s) => s.id === b.sampleId);
    return {
      key: b.label,
      label: b.label,
      subtitle: b.sub,
      image: sample?.image ?? '',
      startingPrice: sample?.price ?? 0,
      minPrice: b.minPrice,
      maxPrice: b.maxPrice,
      legacyHref: null,
    };
  });

  // Apparel fallbacks: for each band, pick the cheapest apparel whose
  // price lands inside the band. That both guarantees a valid Starting
  // Price number ("Starting at ₹X") and gives the tile a representative
  // image pulled from the live catalogue. Bands with no matching
  // apparel still render — they just show no image and no starting
  // price, and still filter correctly when clicked.
  const apparelFallback = useMemo<TileData[]>(() => {
    const pool = rawApparels ?? [];
    return apparelFallbackBands.map((band) => {
      const inBand = pool.filter((a) => {
        const p = Number(a.price) || 0;
        if (band.minPrice > 0 && p < band.minPrice) return false;
        if (band.maxPrice > 0 && p >= band.maxPrice) return false;
        return p > 0;
      });
      const cheapest = inBand.sort(
        (a, b) => (Number(a.price) || 0) - (Number(b.price) || 0),
      )[0];
      return {
        key: band.label,
        label: band.label,
        subtitle: band.sub,
        image: cheapest?.image ?? '',
        startingPrice: Number(cheapest?.price) || 0,
        minPrice: band.minPrice,
        maxPrice: band.maxPrice,
        legacyHref: null,
      };
    });
  }, [rawApparels]);

  // Resolve the current tab's tile set. The hardcoded fallback bands
  // exist for fresh installs that have never configured any price
  // buckets — once the admin has added even one bucket (of ANY type),
  // the backend becomes authoritative for BOTH tabs. Otherwise deleting
  // every Apparels bucket from the admin panel would silently resurrect
  // the hardcoded tiles, which is exactly the "it won't update" bug
  // reported from the storefront.
  const hasAnyBackendBuckets = priceBuckets.some((b) => b.active !== false);
  const backendTiles = backendTilesByType[activeType];
  const fallbackTiles = activeType === 'saree' ? sareeFallback : apparelFallback;
  const tiles = hasAnyBackendBuckets || !loaded ? backendTiles : fallbackTiles;

  // If the admin has configured buckets but none land in either tab
  // (e.g. everything deactivated), hide the whole section — a lone
  // "Shop by price" heading with an empty grid under it looks broken.
  const hasAnyTileAnywhere =
    backendTilesByType.saree.length > 0 || backendTilesByType.apparel.length > 0;
  if (loaded && hasAnyBackendBuckets && !hasAnyTileAnywhere) return null;

  return (
    <section className="bg-ivory py-10 md:py-14">
      <div className="max-w-[1720px] mx-auto px-6 lg:px-10">
        <div className="flex items-center justify-between mb-4 md:mb-5 flex-wrap gap-3">
          <h2 className="font-display text-2xl md:text-3xl font-semibold text-ink">
            Shop by price
          </h2>
          <Link
            href={`/shop?type=${activeType}`}
            className="text-sm font-semibold text-ink hover:text-maroon transition-colors underline underline-offset-4"
          >
            View All
          </Link>
        </div>

        {/* Type-scope tab strip. Clicking a tab re-stitches every tile's
            href so e.g. "Under ₹5000" from the Apparels tab points at
            /shop?maxPrice=5000&type=apparel. */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar mb-6 md:mb-8 pb-1">
          {TYPE_TABS.map((tab) => {
            const active = tab.id === activeType;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveType(tab.id)}
                className={`shrink-0 px-4 py-2 text-xs md:text-sm font-semibold uppercase tracking-wider rounded-full border transition-colors ${
                  active
                    ? 'bg-maroon-deep text-ivory border-maroon-deep'
                    : 'bg-ivory text-ink border-ink/20 hover:border-ink/40'
                }`}
                aria-pressed={active}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
          {tiles.map((t) => (
            <Link
              key={t.key}
              href={tileHref(t, activeType)}
              className="group relative aspect-[3/4] overflow-hidden bg-maroon-deep rounded-sm"
            >
              {t.image && (
                <Image
                  src={cloudinaryUrl(t.image, 600)}
                  alt={t.label}
                  fill
                  sizes="(max-width: 768px) 50vw, 25vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#1B0E0A]/90 via-[#1B0E0A]/30 to-transparent" />
              <div className="absolute inset-0 p-5 flex flex-col justify-end text-ivory">
                {t.subtitle && (
                  <div className="text-xs font-medium text-ivory/75 mb-1 uppercase tracking-wide">
                    {t.subtitle}
                  </div>
                )}
                <div className="text-xl md:text-2xl font-bold leading-tight mb-3">
                  {t.label}
                </div>
                {t.startingPrice > 0 && (
                  <div className="text-xs text-ivory/85 mb-3">
                    Starting at <span className="font-bold">{formatINR(t.startingPrice)}</span>
                  </div>
                )}
                <span className="inline-flex items-center justify-center bg-ivory no-pattern text-ink px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-sm self-start group-hover:bg-gold transition-colors">
                  Shop Now
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
