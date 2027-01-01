import type { Metadata } from 'next';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import {
  productsApi,
  apparelsApi,
  categoriesApi,
  backendToSaree,
  backendApparelToSaree,
  type BackendProduct,
  type BackendApparel,
} from '@/lib/api';
import { slugify, type Saree } from '@/lib/sarees';
import ProductDetail from '@/components/shop/ProductDetail';

// Pre-build every known product page at deploy time so they are served
// from the CDN edge rather than hitting the Next.js server on every visit.
// Unknown ids (new products added after the last deploy) still render
// on-demand via the default dynamicParams=true fallback.
export async function generateStaticParams() {
  const [products, apparels] = await Promise.all([
    productsApi.list().catch(() => []),
    apparelsApi.list().catch(() => [] as BackendApparel[]),
  ]);
  return [
    ...products.map((p) => ({ id: p.id })),
    ...apparels.map((a) => ({ id: a.id })),
  ];
}

type Props = { params: Promise<{ id: string }> };

// Resolve a URL segment to a backend product or apparel. The segment is
// one of:
//   - the slugified name ("mayura-kanjivaram" / "rani-pink-silk-kurta")  ← default
//   - the raw backend id ("SAR-1045" or "AP-1001")                        ← bookmarks
// Try direct id lookup on products first, then apparels, then fall back
// to a slug scan across both lists. Wrapped with React cache() so
// generateMetadata and ProductPage share one backend trip per render.
type ResolvedProduct =
  | { kind: 'saree'; data: BackendProduct }
  | { kind: 'apparel'; data: BackendApparel };

// Retry a backend fetch once on failure, waiting `delayMs` between tries.
// The Vercel-hosted backend is a serverless function, so a first request
// after it's been idle takes 2-3s for the Mongo connection to warm up;
// that cold start used to surface as a 404 PDP that worked on reload.
// A single retry after a short delay catches the warm-up without adding
// meaningful latency to the healthy path.
async function retryOnce<T>(fn: () => Promise<T>, delayMs = 800): Promise<T> {
  try {
    return await fn();
  } catch {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return fn();
  }
}

const resolveProduct = cache(async (segment: string): Promise<ResolvedProduct | null> => {
  try {
    return { kind: 'saree', data: await retryOnce(() => productsApi.get(segment)) };
  } catch {
    // fall through to apparel id lookup
  }
  try {
    return { kind: 'apparel', data: await retryOnce(() => apparelsApi.get(segment)) };
  } catch {
    // fall through to slug scan
  }
  try {
    const [sarees, apparels] = await Promise.all([
      retryOnce(() => productsApi.list()).catch(() => [] as BackendProduct[]),
      retryOnce(() => apparelsApi.list()).catch(() => [] as BackendApparel[]),
    ]);
    const saree = sarees.find((p) => p.name && slugify(p.name) === segment);
    if (saree) return { kind: 'saree', data: saree };
    const apparel = apparels.find((a) => a.name && slugify(a.name) === segment);
    if (apparel) return { kind: 'apparel', data: apparel };
    return null;
  } catch {
    return null;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const resolved = await resolveProduct(id);
  if (!resolved) return { title: 'Not found · Thridha Varnam' };
  const p = resolved.data;
  return {
    title: `${p.name ?? id} · Thridha Varnam`,
    description: p.story ?? p.description ?? undefined,
  };
}

// Match on the raw backend `category` id, not the display-name `weave`
// — the adapter resolves category -> display name via categoryMap, and
// any gap in that map (unseeded category, legacy record with a stray
// value) silently breaks a display-name compare. Returning the raw rows
// also lets us adapt only the matched set instead of the whole pool.
function similarApparels(
  pool: BackendApparel[],
  current: BackendApparel,
): BackendApparel[] {
  const cat = (current.category ?? '').trim();
  if (!cat) return [];
  return pool.filter((a) => a.id !== current.id && (a.category ?? '').trim() === cat);
}

function similarSarees(
  pool: BackendProduct[],
  current: BackendProduct,
): BackendProduct[] {
  // Sarees: weave is the primary similarity axis (Kanjivaram → Kanjivaram),
  // with the admin category as a secondary bucket for products that have no
  // free-text weave filled in. No cross-category fallback — an empty rail
  // is preferable to showing an unrelated bestseller.
  const others = pool.filter((p) => p.id !== current.id);
  const weave = (current.weave ?? '').trim();
  if (weave) {
    const sameWeave = others.filter((p) => (p.weave ?? '').trim() === weave);
    if (sameWeave.length > 0) return sameWeave;
  }
  const cat = (current.category ?? '').trim();
  if (!cat) return [];
  return others.filter((p) => (p.category ?? '').trim() === cat);
}

export default async function ProductPage({ params }: Props) {
  const { id } = await params;
  // Categories are fetched alongside the product so backendToSaree can
  // resolve a product's admin-picked category id (e.g. "fancy-sarees")
  // to the display name ("Fancy Sarees"). Without the map, saree.weave
  // falls through to the raw id and the ProductDetail breadcrumb would
  // link to /shop?weave=<slug>, which no product on the catalogue matches.
  // Fetch the pool matching the PDP's product type so the Similar
  // Products rail stays on-brand for apparels: an apparel PDP never
  // falls back to saree bestsellers, and vice versa.
  const [resolved, allSarees, allApparels, categories] = await Promise.all([
    resolveProduct(id),
    productsApi.list().catch(() => [] as BackendProduct[]),
    apparelsApi.list().catch(() => [] as BackendApparel[]),
    categoriesApi.list().catch(() => []),
  ]);
  if (!resolved) notFound();
  const categoryMap: Record<string, string> = {};
  const apparelCategoryIds = new Set<string>();
  for (const c of categories) {
    if (c.id && c.name) categoryMap[c.id] = c.name;
    if (c.type === 'apparel' && c.id) apparelCategoryIds.add(c.id);
  }
  const saree =
    resolved.kind === 'apparel'
      ? backendApparelToSaree(resolved.data, categoryMap)
      : backendToSaree(resolved.data, categoryMap);
  // `backendProduct` is only consumed for saree-specific accordion
  // rendering; passing undefined when the detail page hosts an apparel
  // keeps the Product Details rows (Blouse / Zari / Length) off-screen
  // instead of rendering them with blank values.
  const backendProduct =
    resolved.kind === 'saree' ? resolved.data : undefined;
  // Exclude products in apparel-type categories from the saree similar-products
  // pool so a kurta added via the Products panel never appears in a saree's rail.
  const trueSarees = allSarees.filter((p) => !apparelCategoryIds.has(p.category ?? ''));
  // Match on the raw backend records (category / weave ids), then adapt
  // only the matched slice. For apparels this is a strict same-category
  // filter — the Blue Kurta's rail shows other kurtas, nothing else.
  const similar: Saree[] =
    resolved.kind === 'apparel'
      ? similarApparels(allApparels, resolved.data).map((a) =>
          backendApparelToSaree(a, categoryMap),
        )
      : similarSarees(trueSarees, resolved.data).map((p) =>
          backendToSaree(p, categoryMap),
        );
  return (
    <ProductDetail
      saree={saree}
      backendProduct={backendProduct}
      similar={similar}
    />
  );
}
