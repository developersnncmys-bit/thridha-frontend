'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { type SAREES, formatINR, getColorways } from '@/lib/sarees';
import { useShop } from '@/lib/shop-store';
import { useCheckoutModal } from '@/lib/checkout-modal';
import { useLoginModal } from '@/lib/login-modal';
import { useCartDrawer } from '@/lib/cart-drawer';
import { useAuth } from '@/lib/auth';
import SizeGuideModal from './SizeGuideModal';

// Canonical display order for the size row. Admin may send sizes in any
// order; we render them S → 3XL so the picker always reads the same way.
const SIZE_DISPLAY_ORDER = ['S', 'M', 'L', 'XL', 'XXL', '3XL'] as const;

type Saree = (typeof SAREES)[number];

const PRE_DRAPE_PRICE = 1750;

export default function ProductInfo({
  saree,
  mrp,
  badge,
  viewers,
  deliveryDate,
  colorId,
  onColorChange,
}: {
  saree: Saree;
  mrp?: number;
  badge?: string;
  viewers: number;
  deliveryDate: string;
  colorId: string;
  onColorChange: (id: string) => void;
}) {
  const { addToCart, inCart, toggleWishlist, inWishlist, hydrated } = useShop();
  const { openCheckout } = useCheckoutModal();
  const { openLogin } = useLoginModal();
  const { openCart } = useCartDrawer();
  const { user, hydrated: authHydrated } = useAuth();

  const outOfStock = typeof saree.stock === 'number' && saree.stock <= 0;

  // ── Apparel-only: per-size selection ────────────────────────────
  // Sarees have no sizes, so `saree.sizes` is undefined — the picker,
  // the "Select size" gate on CTAs, and the Size Guide modal are all
  // hidden in that case and the PDP renders exactly like before.

  // `colorways` / `selectedColor` are defined further down but we need
  // them for the size calculation. We derive the selected colour early
  // using the same logic so this reference is always in scope.
  const colorways = useMemo(() => getColorways(saree), [saree]);
  const selectedColor = colorways.find((c) => c.id === colorId) ?? colorways[0];

  // Sizes available for the currently selected colour. When per-colour
  // data exists we map over the aggregate size list (all sizes available
  // in any colour) so sizes that are out-of-stock in this colour still
  // appear as disabled buttons rather than disappearing entirely.
  const availableSizes = useMemo(() => {
    if (selectedColor && saree.colorSizes?.length) {
      const target = selectedColor.id.toLowerCase();
      const cs = saree.colorSizes.find(
        (cs) => cs.color.split('|')[0].trim().toLowerCase() === target,
      );
      if (cs) {
        const aggregateSizes = Array.isArray(saree.sizes) && saree.sizes.length
          ? saree.sizes
          : cs.sizes;
        return aggregateSizes.map((agg) => ({
          size: agg.size,
          stock: cs.sizes.find((s) => s.size === agg.size)?.stock ?? 0,
        }));
      }
    }
    return Array.isArray(saree.sizes) ? saree.sizes : [];
  }, [saree.colorSizes, saree.sizes, selectedColor]);

  const sortedSizes = useMemo(() => {
    // Drop any size the current size range no longer recognises (e.g.
    // legacy XS rows written before the S–3XL migration).
    return availableSizes
      .filter((s): s is typeof s =>
        (SIZE_DISPLAY_ORDER as readonly string[]).includes(s.size),
      )
      .sort(
        (a, b) =>
          SIZE_DISPLAY_ORDER.indexOf(a.size as typeof SIZE_DISPLAY_ORDER[number]) -
          SIZE_DISPLAY_ORDER.indexOf(b.size as typeof SIZE_DISPLAY_ORDER[number]),
      );
  }, [availableSizes]);
  const hasSizes = sortedSizes.length > 0;
  const [selectedSize, setSelectedSize] = useState<string | null>(null);

  // Reset size selection when the colour changes and the previously chosen
  // size isn't available in the new colour's stock grid.
  useEffect(() => {
    if (selectedSize) {
      const match = sortedSizes.find((s) => s.size === selectedSize);
      if (!match || match.stock === 0) setSelectedSize(null);
    }
  }, [sortedSizes, selectedSize]);
  const [sizeError, setSizeError] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const needsSize = hasSizes && !selectedSize;
  // Saree lines are keyed by id alone; apparel lines are keyed by
  // (id, size), so "in bag" lights up only for the specific size the
  // shopper is currently looking at. Before they pick a size, the
  // button reads "Add to Cart" (and will trigger the Select-Size gate).
  const alreadyInCart =
    hydrated &&
    (hasSizes
      ? selectedSize !== null && inCart(saree.id, selectedSize, colorId)
      : inCart(saree.id));

  // Guard against the "mash the button" race — React batches state so
  // the UI's `alreadyInCart` only reflects true on the next render, but
  // a user who clicks three times in 50ms would otherwise add qty 3
  // before the button swaps to "View Bag". The ref flips synchronously
  // on the first click and resets on the next tick, so repeat clicks
  // in the same frame are swallowed before they reach the store.
  const addingRef = useRef(false);
  const handleAddToCart = () => {
    if (outOfStock) return;
    if (needsSize) {
      setSizeError(true);
      return;
    }
    if (alreadyInCart || addingRef.current) {
      openCart();
      return;
    }
    addingRef.current = true;
    addToCart(saree.id, 1, selectedSize ?? undefined, selectedColor?.id, selectedColorImage);
    // Release the lock on the next tick — by then React has committed
    // the cart update and `alreadyInCart` will be true on the next click.
    window.setTimeout(() => {
      addingRef.current = false;
    }, 0);
  };

  // Express-checkout: drop the saree into the cart (if not already there)
  // and open the checkout popup. Gated — opens the login modal first if
  // the user isn't signed in, then resumes via the post-login callback.
  const handleBuyItNow = () => {
    if (!authHydrated || outOfStock) return;
    if (needsSize) {
      setSizeError(true);
      return;
    }
    const proceed = () => {
      const size = selectedSize ?? undefined;
      if (!inCart(saree.id, size)) addToCart(saree.id, 1, size, selectedColor?.id, selectedColorImage);
      openCheckout();
    };
    if (!user) {
      openLogin(proceed);
      return;
    }
    proceed();
  };
  // First image URL tagged with the selected color — stored directly in the
  // cart item so the drawer thumbnail is correct even though the cart store
  // only has sparse product data from the list endpoint (1 image).
  const selectedColorImage = useMemo(() => {
    if (!selectedColor) return undefined;
    const label = (raw: string) => {
      const s = (raw ?? '').trim();
      const i = s.indexOf('|');
      return (i >= 0 ? s.slice(0, i) : s).toLowerCase();
    };
    return (saree.images ?? []).find(
      (img) => img.url && label(img.color ?? '') === selectedColor.id,
    )?.url;
  }, [saree.images, selectedColor]);

  const [preDrape, setPreDrape] = useState(false);
  const [showPreDrapeInfo, setShowPreDrapeInfo] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

  // Per-colour price: use the selected colour's price/mrp when set,
  // fall back to the product-level values passed from the PDP.
  const colorVariant = useMemo(() => {
    if (!selectedColor || !saree.colorSizes?.length) return null;
    const target = selectedColor.id.toLowerCase();
    return saree.colorSizes.find(
      (cs) => cs.color.split('|')[0].trim().toLowerCase() === target,
    ) ?? null;
  }, [saree.colorSizes, selectedColor]);

  const displayPrice = colorVariant?.price ?? saree.price;
  const displayMrp   = colorVariant?.mrp   ?? mrp ?? saree.mrp;

  const discount = displayMrp && displayMrp > displayPrice
    ? Math.round(((displayMrp - displayPrice) / displayMrp) * 100)
    : 0;
  const total = displayPrice + (preDrape ? PRE_DRAPE_PRICE : 0);

  const onShare = async () => {
    if (typeof window === 'undefined') return;
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: saree.name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareNote('Link copied');
      setTimeout(() => setShareNote(null), 1800);
    } catch {
      /* user cancelled */
    }
  };

  const saved = hydrated && inWishlist(saree.id);

  return (
    <div className="lg:sticky lg:top-[200px]">
      {/* Title row + heart + share */}
      <div className="flex items-start justify-between gap-4 mb-2">
        <h1 className="text-xl md:text-2xl font-bold text-gray-900 leading-snug flex-1">
          {saree.name}
        </h1>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => toggleWishlist(saree.id)}
            aria-label={saved ? 'Remove from wishlist' : 'Add to wishlist'}
            aria-pressed={saved}
            className="p-2 text-gray-700 hover:text-[#75001F] transition-colors"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M20.8 6.6a5.5 5.5 0 0 0-9-1.7l-.8.8-.8-.8a5.5 5.5 0 1 0-7.8 7.8l8.6 8.5 8.6-8.5a5.5 5.5 0 0 0 1.2-6.1Z" />
            </svg>
          </button>
          <button
            type="button"
            onClick={onShare}
            aria-label="Share"
            className="p-2 text-gray-700 hover:text-gray-900 transition-colors relative"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
              <line x1="8.6" y1="13.5" x2="15.4" y2="17.5" />
              <line x1="15.4" y1="6.5" x2="8.6" y2="10.5" />
            </svg>
            {shareNote && (
              <span className="absolute top-full right-0 mt-1 bg-gray-900 text-white text-[0.65rem] px-2 py-0.5 whitespace-nowrap">
                {shareNote}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Style number */}
      <div className="text-xs text-gray-500 mb-3">
        Style No <span className="text-gray-700 font-medium">{(saree.styleNo || saree.id).toUpperCase()}</span>
      </div>

      {badge && (
        <div className="inline-block bg-orange-100 text-orange-800 border border-orange-200 px-2 py-0.5 text-xs font-semibold mb-3">
          {badge}
        </div>
      )}

      {/* Price */}
      <div className="flex items-baseline gap-3 flex-wrap mb-1">
        <span className="text-2xl font-bold text-gray-900 tabular-nums">
          {formatINR(displayPrice)}
        </span>
        {displayMrp && displayMrp > displayPrice && (
          <>
            <span className="text-base text-gray-500 line-through tabular-nums">
              MRP {formatINR(displayMrp)}
            </span>
            <span className="text-base font-bold text-[#75001F] tabular-nums">
              ({discount}% OFF)
            </span>
          </>
        )}
      </div>
      <div className="text-xs text-gray-500 mb-5">Inclusive of all taxes</div>

      {hasSizes && colorways.length > 0 && selectedColor && (
        <div className="mb-5">
          <div className="text-sm font-semibold text-gray-900 mb-2">
            Color : <span className="font-normal text-gray-700">{selectedColor.name}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {colorways.map((c) => {
              const active = c.id === selectedColor.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onColorChange(c.id)}
                  aria-label={`Choose colour ${c.name}`}
                  aria-pressed={active}
                  className={`w-9 h-9 rounded-full border-2 transition-all relative ${
                    active
                      ? 'border-gray-900 p-0.5'
                      : 'border-transparent hover:border-gray-400 p-0.5'
                  }`}
                >
                  <span
                    className="block w-full h-full rounded-full border border-gray-200"
                    style={{ backgroundColor: c.hex }}
                  />
                  {active && (
                    <span className="absolute inset-0 rounded-full ring-1 ring-inset ring-white/40 pointer-events-none" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Add-on: pre-drape — temporarily hidden. `preDrape` state and
          PRE_DRAPE_PRICE remain in place so the CTA total math still
          works if this section is turned back on. */}
      {/*
      <div className="border-t border-gray-200">
        <label className="flex items-start gap-3 py-3 cursor-pointer">
          <input
            type="checkbox"
            checked={preDrape}
            onChange={() => setPreDrape(!preDrape)}
            className="mt-0.5 w-4 h-4 accent-gray-900"
          />
          <div className="flex-1 text-sm">
            <span className="font-medium text-gray-900">
              Pre-Drape this Saree + {formatINR(PRE_DRAPE_PRICE)}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                setShowPreDrapeInfo((v) => !v);
              }}
              aria-expanded={showPreDrapeInfo}
              className="ml-2 text-xs text-[#75001F] hover:underline"
            >
              {showPreDrapeInfo ? 'Hide' : 'Learn More'}
            </button>
          </div>
        </label>
        {showPreDrapeInfo && (
          <div className="mb-3 ml-7 mr-1 p-3 bg-gray-50 border-l-2 border-[#75001F] text-xs text-gray-700 leading-relaxed space-y-1.5">
            <p>
              Our atelier pre-pleats and stitches your saree into a ready-to-wear drape — you step in and zip up, no pinning, no folding.
            </p>
            <p>
              Add <strong>+{formatINR(PRE_DRAPE_PRICE)}</strong> at checkout and provide your measurements once the order is placed. Adds 5–7 working days to dispatch.
            </p>
            <p className="text-gray-500">
              Pre-draped sarees are custom-fit and therefore non-returnable.
            </p>
          </div>
        )}
      </div>
      */}

      {/* Size picker — rendered only for apparels (which carry a
          populated `saree.sizes`). Sarees skip this block entirely and
          the CTAs below behave exactly as they did before. */}
      {hasSizes && (
        <div className="mt-5">
          <div className="flex items-center justify-between mb-2">
            <div className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-gray-900">
              Select Size
              {sizeError && (
                <span className="ml-2 text-[11px] font-semibold uppercase tracking-wide text-[#75001F] normal-case">
                  — please pick one to continue
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSizeGuideOpen(true)}
              className="text-xs text-[#75001F] underline underline-offset-4 hover:text-[#4D0015]"
            >
              Size Guide
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {sortedSizes.map((s) => {
              const active = s.size === selectedSize;
              const outOfStock = s.stock === 0;
              const lowStock = !outOfStock && s.stock <= 3;
              return (
                <button
                  key={s.size}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => {
                    if (outOfStock) return;
                    setSelectedSize(s.size);
                    setSizeError(false);
                  }}
                  aria-pressed={active}
                  aria-disabled={outOfStock}
                  title={outOfStock ? 'Out of stock' : undefined}
                  className={`relative min-w-[56px] px-4 py-2.5 text-sm font-semibold border transition-colors ${
                    outOfStock
                      ? 'border-gray-200 text-gray-400 bg-gray-50 cursor-not-allowed'
                      : active
                        ? 'border-gray-900 bg-gray-900 text-white'
                        : sizeError
                          ? 'border-[#75001F] text-gray-900 hover:border-gray-900'
                          : 'border-gray-300 text-gray-900 hover:border-gray-900'
                  }`}
                >
                  {outOfStock && (
                    <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <span className="absolute w-full h-px bg-gray-300 rotate-45 scale-x-[1.3]" />
                    </span>
                  )}
                  {s.size}
                  {lowStock && !active && (
                    <span className="ml-1.5 text-[9px] font-bold uppercase tracking-wider text-[#75001F]">
                      {s.stock} left
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* CTAs */}
      <div className="mt-5 grid gap-3">
        {outOfStock ? (
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="w-full bg-gray-200 text-gray-600 py-3.5 text-sm font-bold uppercase tracking-wide cursor-not-allowed border-2 border-gray-300"
          >
            Out of Stock
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={handleAddToCart}
              aria-pressed={alreadyInCart}
              className="w-full border-2 border-gray-900 text-gray-900 bg-white py-3.5 text-sm font-bold uppercase tracking-wide hover:bg-gray-900 hover:text-white transition-colors flex items-center justify-center gap-3"
            >
              {alreadyInCart ? (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                  <span>In Your Bag — View</span>
                </>
              ) : (
                <>
                  <span>Add to Cart</span>
                  <span className="w-1 h-1 rounded-full bg-current" />
                  <span className="tabular-nums">{formatINR(total)}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleBuyItNow}
              className="w-full bg-[#4D0015] text-white py-3.5 text-sm font-bold uppercase tracking-wide hover:bg-[#75001F] transition-colors"
            >
              Buy It Now
            </button>
          </>
        )}
      </div>

      {/* Viewer note */}
      <div className="mt-4 flex items-center gap-2 text-sm text-gray-700">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-[#75001F]" aria-hidden>
          <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
        <span><strong className="font-semibold">{viewers}</strong> people are viewing this item. Don&apos;t wait!</span>
      </div>

      {/* Estimated delivery */}
      <div className="mt-3 flex items-center gap-2 text-sm text-gray-700 border-t border-gray-200 pt-3">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-gray-700" aria-hidden>
          <path d="M3 7h11v9H3zM14 11h4l3 3v2h-7z" />
          <circle cx="7" cy="18" r="1.6" /><circle cx="17.5" cy="18" r="1.6" />
        </svg>
        <span>Estimated delivery: <strong className="font-bold text-gray-900">{deliveryDate}</strong></span>
      </div>

      {/* Trust quartet */}
      <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 pt-4 border-t border-gray-200">
        <TrustItem icon="percent" label="100% Purchase Protection" />
        <TrustItem
          icon="chat"
          label="Chat with us on WhatsApp"
          href="https://wa.me/919949528787"
          external
        />
        <TrustItem icon="star" label="Assured Quality" />
        <TrustItem icon="truck" label="Free shipping across India" />
      </div>

      {/* Size Guide — rendered unconditionally so React keeps the modal
          mounted and its tabs responsive; the `open` prop is what
          actually hides/shows it. Only wired up for apparels because the
          picker that opens it only appears when `hasSizes` is true. */}
      {hasSizes && (
        <SizeGuideModal
          open={sizeGuideOpen}
          onClose={() => setSizeGuideOpen(false)}
          product={{
            name: saree.name,
            image: saree.image,
            mrp: saree.mrp,
            category: saree.weave,
          }}
        />
      )}
    </div>
  );
}

function TrustItem({
  icon,
  label,
  href,
  external,
}: {
  icon: 'percent' | 'return' | 'star' | 'truck' | 'chat';
  label: string;
  href?: string;
  external?: boolean;
}) {
  const body = (
    <>
      <span className="w-7 h-7 rounded-full border border-gray-300 flex items-center justify-center text-gray-700 shrink-0">
        <Icon name={icon} />
      </span>
      <span>{label}</span>
    </>
  );
  if (href) {
    return (
      <a
        href={href}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        className="flex items-center gap-2 text-xs text-gray-700 hover:text-maroon transition-colors"
      >
        {body}
      </a>
    );
  }
  return <div className="flex items-center gap-2 text-xs text-gray-700">{body}</div>;
}

function Icon({ name }: { name: 'percent' | 'return' | 'star' | 'truck' | 'chat' }) {
  const c = {
    width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const, 'aria-hidden': true,
  };
  switch (name) {
    case 'percent':
      return (<svg {...c}><circle cx="12" cy="12" r="9" /><path d="m8 16 8-8" /><circle cx="9" cy="9" r="1.2" /><circle cx="15" cy="15" r="1.2" /></svg>);
    case 'return':
      return (<svg {...c}><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /></svg>);
    case 'star':
      return (<svg {...c}><path d="m12 2 2.9 6.9L22 10l-5.5 4.8L18.2 22 12 18.3 5.8 22l1.7-7.2L2 10l7.1-1.1L12 2Z" /></svg>);
    case 'truck':
      return (<svg {...c}><path d="M3 7h11v9H3zM14 11h4l3 3v2h-7z" /><circle cx="7" cy="18" r="1.6" /><circle cx="17.5" cy="18" r="1.6" /></svg>);
    case 'chat':
      return (<svg {...c}><path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.4 8.6 8.6 0 0 1-4-1L3 20l1.2-4.4a8.3 8.3 0 0 1-1-4A8.4 8.4 0 0 1 11.7 3a8.4 8.4 0 0 1 9.3 8.5Z" /></svg>);
  }
}
