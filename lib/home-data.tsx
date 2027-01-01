'use client';

// Single context that fetches all home-page data in two parallel requests:
//   1. productsApi.list()       — product catalog (for Hero, BestSellers, Featured)
//   2. storefrontInitApi.get()  — categories, occasions, banners, coupons
//
// Without this, the home page was making 8 independent API calls (Hero,
// BestSellers, Featured, and WeaveRail each fetching on their own). Now every
// component reads from the same in-flight fetch via context.
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  productsApi,
  apparelsApi,
  storefrontInitApi,
  categoriesApi,
  occasionsApi,
  bannersApi,
  priceBucketsApi,
  couponsApi,
  backendToSaree,
  backendApparelToSaree,
  type BackendProduct,
  type BackendApparel,
  type BackendCategory,
  type BackendOccasion,
  type BackendBanner,
  type BackendPriceBucket,
  type BackendCoupon,
} from './api';
import type { Saree } from './sarees';

export type HomeData = {
  // null = still loading; [] = loaded but empty / errored
  products: BackendProduct[] | null;
  // Separate list for apparels so consumers can decide whether to merge
  // them in (BestSellers / Featured do; weave rails / tiers don't).
  // Mapped through backendApparelToSaree downstream — same shape as
  // sarees once converted, so the flag filters (`new_in`, `bestseller`,
  // `sale`) work uniformly across both catalogues.
  apparels: BackendApparel[] | null;
  categories: BackendCategory[];
  occasions: BackendOccasion[];
  banners: BackendBanner[];
  priceBuckets: BackendPriceBucket[];
  coupons: BackendCoupon[];
};

const EMPTY: HomeData = {
  products: null,
  apparels: null,
  categories: [],
  occasions: [],
  banners: [],
  priceBuckets: [],
  coupons: [],
};

const HomeDataContext = createContext<HomeData>(EMPTY);

export function HomeDataProvider({
  children,
  initial,
}: {
  children: React.ReactNode;
  initial?: HomeData;
}) {
  const [data, setData] = useState<HomeData>(initial ?? EMPTY);

  useEffect(() => {
    // When the server component has already supplied data via ISR, skip
    // the client-side fetch — the next hard navigation / revalidate will
    // refresh it. Prevents a double round-trip on first paint of /home.
    // Both catalogues must be hydrated, otherwise one side fires its
    // own fetch here while the other sits in the stale server payload.
    if (initial && initial.products && initial.apparels) return;

    let cancelled = false;

    // Try the batch endpoint first — one round-trip for all static data.
    // If it fails (e.g. backend not yet updated), fall back to individual
    // calls so banners, categories, and occasions still load.
    const fetchInit = () =>
      storefrontInitApi.get().catch(() =>
        Promise.all([
          categoriesApi.list().catch(() => [] as BackendCategory[]),
          occasionsApi.list().catch(() => [] as BackendOccasion[]),
          bannersApi.list().catch(() => [] as BackendBanner[]),
          priceBucketsApi.list().catch(() => [] as BackendPriceBucket[]),
          couponsApi.list().catch(() => [] as BackendCoupon[]),
        ]).then(([categories, occasions, banners, priceBuckets, coupons]) => ({
          categories, occasions, banners, priceBuckets, coupons,
        })),
      );

    Promise.all([
      productsApi.list().catch(() => [] as BackendProduct[]),
      apparelsApi.list().catch(() => [] as BackendApparel[]),
      fetchInit(),
    ]).then(([products, apparels, init]) => {
      if (cancelled) return;
      setData({
        products,
        apparels,
        categories: init.categories,
        occasions: init.occasions,
        banners: init.banners,
        priceBuckets: init.priceBuckets,
        coupons: init.coupons,
      });
    });
    return () => { cancelled = true; };
  }, [initial]);

  return (
    <HomeDataContext.Provider value={data}>
      {children}
    </HomeDataContext.Provider>
  );
}

export function useHomeData() {
  return useContext(HomeDataContext);
}

// Pre-merged + globally-sorted catalog (sarees + apparels combined, newest
// first by backend `createdAt`). Every home-page rail that filters by a
// flag — BestSellers, Featured's New In tab, Testimonials, InstagramFeed
// — should read from THIS instead of merging the two raw lists itself,
// otherwise a kurta added today sits behind a saree added six months ago.
export function useHomeCatalog(): Saree[] {
  const { products, apparels, categories } = useHomeData();
  return useMemo(() => {
    if (!products && !apparels) return [];
    // Products whose admin category is tagged 'apparel' (kurtis added via the
    // Products panel instead of the Apparels panel) must be treated as apparels
    // so they don't bleed into saree-only rails or the ?type=saree filter.
    const apparelCategoryIds = new Set(
      categories.filter((c) => c.type === 'apparel').map((c) => c.id).filter(Boolean)
    );
    type Tagged =
      | { kind: 'saree'; raw: BackendProduct; t: number }
      | { kind: 'apparel'; raw: BackendApparel | BackendProduct; t: number };
    const timestamp = (iso?: string): number => (iso ? new Date(iso).getTime() : 0);
    const tagged: Tagged[] = [
      ...(products ?? []).filter((p) => p.status !== 'draft').map((p): Tagged => ({
        kind: apparelCategoryIds.has(p.category ?? '') ? 'apparel' : 'saree',
        raw: p,
        t: timestamp(p.createdAt),
      })),
      ...(apparels ?? []).filter((a) => a.status !== 'draft').map((a): Tagged => ({ kind: 'apparel', raw: a, t: timestamp(a.createdAt) })),
    ];
    tagged.sort((a, b) => b.t - a.t);
    return tagged.map((x) =>
      x.kind === 'saree'
        ? backendToSaree(x.raw as BackendProduct)
        : backendApparelToSaree(x.raw as unknown as BackendApparel),
    );
  }, [products, apparels, categories]);
}
