'use client';

import { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { type Saree, formatINR, TIERS, productSlug } from '@/lib/sarees';
import { backendApparelToSaree } from '@/lib/api';
import { useHomeData } from '@/lib/home-data';
import WishlistButton from '@/components/shop/WishlistButton';
import { getProductHero } from '@/lib/product-images';
import { PRODUCT_BLUR_DATA_URL } from '@/lib/image-blur';

// Override images for matched products with the dedicated bestsellers shots.
// Unmatched ids fall back to the catalog's `saree.image`.
const bestSellerImages: Record<string, string> = {
  'banarasi-raktarani': '/bestsellers/raktharani%20banarasi.webp',
  'kanjivaram-mayura': '/bestsellers/Mayura%20kanjee.webp',
  'fancy-haldi': '/Partysarees/P1.webp',
  'patola-rasleela': '/bestsellers/Rasleela%20patola2.webp',
  'mysore-chandrika': '/bestsellers/chandrika%20mysuru.webp',
  'mixedpattu-katha': '/bestsellers/katha%20baluchari.webp',
};

// Rating + review counts — display-only, will move to the saree record
// when the backend lands. MRP comes from the saree itself (saree.mrp).
const productMeta: Record<string, { rating: number; reviews: number }> = {
  'banarasi-raktarani': { rating: 4.9, reviews: 142 },
  'kanjivaram-mayura': { rating: 4.8, reviews: 89 },
  'fancy-haldi': { rating: 4.9, reviews: 76 },
  'patola-rasleela': { rating: 5.0, reviews: 34 },
  'mysore-chandrika': { rating: 4.7, reviews: 121 },
  'mixedpattu-katha': { rating: 4.8, reviews: 56 },
  'mangalagiri-megha': { rating: 4.6, reviews: 98 },
  'pochampally-aakash': { rating: 4.7, reviews: 203 },
  'banarasi-jamawar': { rating: 4.8, reviews: 67 },
  'mysore-tara': { rating: 4.5, reviews: 145 },
};

function ProductCard({ saree, badge }: { saree: Saree; badge?: string }) {
  const meta = productMeta[saree.id] ?? { rating: 4.8, reviews: 50 };
  const tierTitle = (saree.tier in TIERS ? TIERS[saree.tier].title : '') as string;
  const discount =
    saree.mrp > saree.price
      ? Math.round(((saree.mrp - saree.price) / saree.mrp) * 100)
      : 0;
  const outOfStock = typeof saree.stock === 'number' && saree.stock <= 0;

  return (
    <Link
      href={`/shop/${productSlug(saree)}`}
      data-card
      className="group shrink-0 w-[calc((100%-12px)/2)] md:w-[calc((100%-32px)/3)] lg:w-[calc((100%-48px)/4)] xl:w-[calc((100%-64px)/5)] snap-start bg-white"
    >
      <div className="relative aspect-[4/5] overflow-hidden bg-bone rounded-sm">
        <Image
          src={bestSellerImages[saree.id] ?? getProductHero(saree)}
          alt={saree.name}
          fill
          sizes="(max-width: 640px) 46vw, (max-width: 768px) 46vw, (max-width: 1024px) 30vw, (max-width: 1280px) 23vw, 18vw"
          placeholder="blur"
          blurDataURL={PRODUCT_BLUR_DATA_URL}
          className={`object-cover transition-transform duration-500 group-hover:scale-105 ${outOfStock ? 'opacity-60 grayscale' : ''}`}
        />
        {outOfStock && (
          <div className="absolute top-2.5 left-2.5 z-20 pointer-events-none">
            <span className="bg-black/85 text-ivory px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wider rounded-sm">
              Out of Stock
            </span>
          </div>
        )}
        {badge && !outOfStock && (
          <div className="absolute top-2.5 left-2.5 bg-maroon text-ivory px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wider rounded-sm">
            {badge}
          </div>
        )}
        {discount > 0 && !outOfStock && (
          <div className="absolute top-2.5 right-2.5 bg-maroon-deep text-ivory px-2 py-1 text-[0.65rem] font-bold rounded-sm">
            {discount}% OFF
          </div>
        )}
        <WishlistButton
          productId={saree.id}
          className="absolute bottom-2.5 right-2.5 w-9 h-9"
          size={14}
        />
        {/* Brand watermark — cream T+V monogram, bottom-left corner. */}
        <img
          src="/brand/logomark-cream.svg"
          alt=""
          aria-hidden
          draggable={false}
          className="absolute bottom-2.5 left-2.5 w-5 h-5 md:w-6 md:h-6 opacity-75 pointer-events-none select-none z-10"
        />
      </div>
      <div className="p-3">
        <div className="text-[0.7rem] text-ink/55 mb-1 font-medium">
          {saree.weave}{tierTitle ? ` · ${tierTitle}` : ''}
        </div>
        <h3 className="text-sm font-semibold text-ink leading-snug line-clamp-1 mb-2">
          {saree.name}
        </h3>
        <div className="flex items-center gap-1 mb-2">
          <div className="flex items-center gap-1 bg-bone text-ink px-1.5 py-0.5 rounded-sm">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" className="text-gold-deep" aria-hidden>
              <path d="m12 2 2.9 6.9L22 10l-5.5 4.8L18.2 22 12 18.3 5.8 22l1.7-7.2L2 10l7.1-1.1L12 2Z" />
            </svg>
            <span className="text-[0.7rem] font-semibold">{meta.rating}</span>
          </div>
          <span className="text-[0.7rem] text-ink/55">({meta.reviews})</span>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-base font-bold text-ink">{formatINR(saree.price)}</span>
          {saree.mrp > saree.price && (
            <span className="text-xs text-ink/45 line-through">{formatINR(saree.mrp)}</span>
          )}
        </div>
      </div>
    </Link>
  );
}

// Only mount the first N bestseller cards up-front. Horizontal-scroll
// rails don't benefit from native lazy loading: the off-screen right
// cards still intersect the viewport vertically, so browsers fetch
// their images even though they're never seen unless the shopper
// interacts. Mount the rest in batches as the rail scrolls near its
// right edge — see `updateButtons` below.
const INITIAL_COUNT = 8;
const REVEAL_BATCH = 8;

// "All" sentinel used as the default tab id — distinguishes the
// no-filter state from any real category whose id could never be
// `__all__`. Rendered as "All" in the user-facing tab strip.
const ALL_TAB = '__all__';
// How many admin-ordered apparel category tabs to surface. Three keeps
// the strip readable on mobile without a horizontal scroll and matches
// the spec on the home-page design.
const MAX_CATEGORY_TABS = 3;

export default function BestSellers() {
  const railRef = useRef<HTMLDivElement | null>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(true);
  const [revealedCount, setRevealedCount] = useState(INITIAL_COUNT);
  const [activeTab, setActiveTab] = useState<string>(ALL_TAB);
  const { apparels: rawApparels, categories: rawCategories } = useHomeData();

  // Raw-id → display-name lookup for the apparel adapter. Without this,
  // `saree.weave` falls back to the raw category id and the tab-match
  // filter below (which compares display names) finds nothing.
  const categoryMap = useMemo<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const c of rawCategories) {
      if (c.id && c.name) map[c.id] = c.name;
    }
    return map;
  }, [rawCategories]);

  // First 3 apparel categories in admin order — matches what shows up in
  // the admin Categories tab when sorted by `order` ascending. Inactive
  // categories are excluded so an archived tab can't resurface here.
  // Capped at MAX_CATEGORY_TABS so the tab strip stays scannable; the
  // 4th+ apparel categories are simply not reachable from this rail
  // (shoppers can still reach them via nav / /shop).
  const categoryTabs = useMemo<string[]>(() => {
    return rawCategories
      .filter((c) => c.type === 'apparel' && c.active !== false && !!c.name)
      .slice()
      .sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity))
      .slice(0, MAX_CATEGORY_TABS)
      .map((c) => c.name);
  }, [rawCategories]);

  // Adapted apparels, sorted newest-first by the backend. Also dropped:
  //   - zero-stock pieces (nothing to buy)
  //   - apparels tagged to a category outside the top-N tab strip
  // The second filter keeps the "All" tab consistent with the visible
  // categories — otherwise ALL would sometimes include a hidden category's
  // items and the "View All" link would under-count. Passing categoryMap
  // into the adapter is what makes `s.weave` the display name, so the
  // Set lookup below finds its target.
  const allApparels = useMemo<Saree[]>(() => {
    // Nothing to render until categories arrive — rendering with an empty
    // tab set would filter every apparel out and show the empty state.
    if (categoryTabs.length === 0) return [];
    const visibleCategories = new Set(categoryTabs);
    return (rawApparels ?? [])
      .filter((a) => a.status !== 'draft')
      .map((a) => backendApparelToSaree(a, categoryMap))
      .filter((s) => !(typeof s.stock === 'number' && s.stock <= 0))
      .filter((s) => visibleCategories.has((s.weave ?? '').trim()));
  }, [rawApparels, categoryTabs, categoryMap]);

  const items = useMemo<Saree[]>(() => {
    if (activeTab === ALL_TAB) return allApparels;
    return allApparels.filter((s) => (s.weave ?? '').trim() === activeTab);
  }, [allApparels, activeTab]);

  // Whenever the shopper swaps tabs, reset the lazy-mount counter + the
  // horizontal scroll so the new tab's cards start from the left edge
  // instead of inheriting the previous tab's scroll position.
  useEffect(() => {
    setRevealedCount(INITIAL_COUNT);
    const el = railRef.current;
    if (el) el.scrollTo({ left: 0 });
  }, [activeTab]);

  // Cards actually mounted in the rail. `canNext` is forced true while
  // there are more bestsellers left to reveal so the right arrow stays
  // active and the shopper can keep paging past the initial batch.
  const visible = items.slice(0, revealedCount);
  const hasMoreToReveal = revealedCount < items.length;

  const updateButtons = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    // Reveal another batch when the shopper has scrolled near the
    // current right edge. 240 px lead-in keeps the new cards' images
    // in-flight before the user actually reaches them.
    if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 240) {
      setRevealedCount((c) => Math.min(c + REVEAL_BATCH, items.length));
    }
  }, [items.length]);

  useEffect(() => {
    updateButtons();
    const el = railRef.current;
    if (!el) return;
    el.addEventListener('scroll', updateButtons, { passive: true });
    window.addEventListener('resize', updateButtons);
    return () => {
      el.removeEventListener('scroll', updateButtons);
      window.removeEventListener('resize', updateButtons);
    };
  }, [updateButtons]);

  const scrollBy = (dir: 1 | -1) => {
    const el = railRef.current;
    if (!el) return;
    // Reveal another batch before scrolling right so the newly-mounted
    // cards are in the DOM by the time the smooth-scroll arrives.
    if (dir === 1 && hasMoreToReveal) {
      setRevealedCount((c) => Math.min(c + REVEAL_BATCH, items.length));
    }
    // Advance one full page (rail clientWidth + one gap). Because each
    // card now uses calc((100% - gaps)/N) widths, the rail always shows
    // exactly N full cards — so paging by clientWidth lands cleanly on
    // the next set of N cards, with snap-mandatory aligning the seam.
    el.scrollBy({ left: dir * (el.clientWidth + 16), behavior: 'smooth' });
  };

  // Hide the whole section if the admin hasn't added any apparels yet —
  // an empty section with just a tab strip reads broken.
  if (!allApparels.length) return null;

  // "View All" deep-links into /shop with the active tab's weave filter
  // when a specific category is selected, so the shopper lands on a
  // pre-filtered grid instead of the full catalogue. When "All" is active
  // we still want to land on the apparel section specifically.
  const viewAllHref =
    activeTab === ALL_TAB
      ? '/shop?type=apparel'
      : `/shop?weave=${encodeURIComponent(activeTab)}`;

  return (
    <section className="bg-ivory py-10 md:py-14">
      <div className="max-w-[1720px] mx-auto px-6 lg:px-10">
        <div className="flex items-center justify-between mb-4 md:mb-5 flex-wrap gap-3">
          <h2 className="font-display text-2xl md:text-3xl font-semibold text-ink">
            Kurtis
          </h2>
          <div className="flex items-center gap-4">
            <Link
              href={viewAllHref}
              className="text-sm font-semibold text-ink hover:text-maroon transition-colors underline underline-offset-4"
            >
              View All
            </Link>
            <div className="hidden md:flex items-center gap-2">
              <button
                onClick={() => scrollBy(-1)}
                disabled={!canPrev}
                aria-label="Scroll left"
                className="w-9 h-9 rounded-full border border-ink/20 flex items-center justify-center text-ink hover:bg-maroon-deep hover:text-ivory disabled:opacity-30 disabled:cursor-not-allowed transition-all"
              >
                ‹
              </button>
              <button
                onClick={() => scrollBy(1)}
                disabled={!canNext && !hasMoreToReveal}
                aria-label="Scroll right"
                className="w-9 h-9 rounded-full border border-ink/20 flex items-center justify-center text-ink hover:bg-maroon-deep hover:text-ivory disabled:opacity-30 disabled:cursor-not-allowed transition-all"
              >
                ›
              </button>
            </div>
          </div>
        </div>

        {/* Category tab strip. Horizontal scroll on mobile when the
            label count overflows; desktops see them flow in one row.
            Hidden when the pool contains only one category — a tab
            strip with a single tab is just visual noise. */}
        {categoryTabs.length > 1 && (
          <div className="flex gap-2 overflow-x-auto no-scrollbar mb-6 md:mb-8 pb-1">
            {[ALL_TAB, ...categoryTabs].map((tab) => {
              const active = tab === activeTab;
              const label = tab === ALL_TAB ? 'All' : tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`shrink-0 px-4 py-2 text-xs md:text-sm font-semibold uppercase tracking-wider rounded-full border transition-colors ${
                    active
                      ? 'bg-maroon-deep text-ivory border-maroon-deep'
                      : 'bg-ivory text-ink border-ink/20 hover:border-ink/40'
                  }`}
                  aria-pressed={active}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {items.length > 0 ? (
          <div
            ref={railRef}
            className="flex gap-3 md:gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-2"
          >
            {visible.map((saree) => (
              <ProductCard key={saree.id} saree={saree} />
            ))}
          </div>
        ) : (
          <p className="text-ink/60 text-sm py-6">
            No pieces in this style yet. Check back soon.
          </p>
        )}
      </div>
    </section>
  );
}
