import { HomeDataProvider, type HomeData } from '@/lib/home-data';
import {
  productsApi,
  apparelsApi,
  storefrontInitApi,
  type BackendProduct,
  type BackendApparel,
} from '@/lib/api';
import Hero from '@/components/home/Hero';
import Tiers from '@/components/home/Tiers';
import BestSellers from '@/components/home/BestSellers';
import Featured from '@/components/home/Featured';
import PromoBanner from '@/components/home/PromoBanner';
import WeaveRail from '@/components/home/WeaveRail';
import ParallaxBanner from '@/components/home/ParallaxBanner';
import CraftStory from '@/components/home/CraftStory';
import Testimonials from '@/components/home/Testimonials';
import PressStrip from '@/components/home/PressStrip';
import InstagramFeed from '@/components/home/InstagramFeed';
import Worldwide from '@/components/home/Worldwide';
import BrandVerse from '@/components/home/BrandVerse';
import SectionOrnament from '@/components/ui/SectionOrnament';

// ISR: Netlify / Next caches this page for 60s. After that window, the next
// request triggers a background revalidate while the stale copy ships
// instantly. Keeps TTFB low without pinning the page to stale data.
export const revalidate = 60;

async function loadHome(): Promise<HomeData> {
  // Three parallel fetches: sarees, apparels, static reference data.
  // Apparels join the home SSR payload so BestSellers / Featured render
  // apparel badges on first paint instead of after client hydration.
  const [products, apparels, init] = await Promise.all([
    productsApi.list().catch(() => [] as BackendProduct[]),
    apparelsApi.list().catch(() => [] as BackendApparel[]),
    storefrontInitApi.get().catch(() => ({
      categories: [],
      occasions: [],
      banners: [],
      priceBuckets: [],
      coupons: [],
    })),
  ]);
  return {
    products,
    apparels,
    categories: init.categories,
    occasions: init.occasions,
    banners: init.banners,
    priceBuckets: init.priceBuckets,
    coupons: init.coupons,
  };
}

export default async function HomePage() {
  // Server-side fetch so the first HTML paint already contains hero,
  // bestsellers, and featured content. Previously the browser had to
  // mount, hydrate, then round-trip to the API before any product
  // card rendered — a visible blank gap on cold loads.
  const initial = await loadHome();

  // The hero banner's <Image> is marked `priority`, which makes
  // next/image emit its own `<link rel="preload" as="image">` with the
  // correct srcset for the device. A hand-rolled preload at a fixed
  // width=1920 would just fetch a second, larger copy that the browser
  // never uses, so we rely on the one next/image generates.

  return (
    <HomeDataProvider initial={initial}>
      <Hero />
      <Tiers />
      <BestSellers />
      <Featured />
      <SectionOrnament />
      <PromoBanner />
      <WeaveRail />
      <ParallaxBanner />
      <BrandVerse />
      <CraftStory />
      <SectionOrnament />
      <Testimonials />
      <PressStrip />
      <InstagramFeed />
      <Worldwide />
    </HomeDataProvider>
  );
}
