'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
  type ReactNode,
} from 'react';
import { type Saree } from './sarees';
import {
  productsApi,
  apparelsApi,
  backendToSaree,
  backendApparelToSaree,
  type BackendApparel,
} from './api';

// Cart items are stored as raw {productId, quantity} in localStorage —
// no productType field is available at hydration time. This is the ONE
// legitimate place to sniff the ID prefix: to route availability checks
// to /products vs /apparels without a second round-trip.
// For display-layer filtering (ShopView, home rails) use s.productType instead.
function isApparelId(id: string): boolean {
  // Matches AP-XXX (old apparel), TDRS-XXX (old auto-generated), and TDRSxxxx (new, no hyphen).
  return /^AP-|^TDRS/i.test(id);
}

// Cart lines are keyed by (productId, size). Sarees have no size, so
// `size` is undefined and only one line per saree id can exist. Apparels
// store the shopper's picked size — adding the same kurta in M and XL
// creates two separate lines. Legacy localStorage payloads from before
// this field was added read back as { productId, quantity } with
// `size: undefined`, which matches the saree lookup path.
// `productType` is optional for backward-compat with localStorage payloads
// written before this field existed. Always set it on new cart additions so
// the availability routing in refreshInventory never has to guess from the ID.
export type CartItem = { productId: string; quantity: number; size?: string; colorId?: string; colorImage?: string; productType?: 'saree' | 'apparel' };

// Match helper used by every cart op: a line matches when both the id
// AND the size match. `size === undefined` for sarees matches `size:
// undefined` lines; a specific size on an apparel matches only that
// size's line.
function matchesLine(line: CartItem, productId: string, size?: string, colorId?: string) {
  return (
    line.productId === productId &&
    (line.size ?? undefined) === (size ?? undefined) &&
    (line.colorId ?? undefined) === (colorId ?? undefined)
  );
}

// Return the available stock for a specific cart line. For sized apparel
// this checks the exact size (and optionally colour) rather than the
// aggregate product stock — so a line for size S shows 0 as soon as the
// admin removes S, even if other sizes still have inventory.
function lineStockForItem(product: Saree, item: CartItem): number {
  if (item.size) {
    if (item.colorId && Array.isArray(product.colorSizes) && product.colorSizes.length > 0) {
      const target = item.colorId.toLowerCase();
      const cs = product.colorSizes.find(
        (cs) => cs.color.split('|')[0].trim().toLowerCase() === target,
      );
      const csStock = cs?.sizes.find((s) => s.size === item.size)?.stock;
      if (csStock !== undefined) return csStock;
    }
    return Array.isArray(product.sizes)
      ? (product.sizes.find((s) => s.size === item.size)?.stock ?? 0)
      : 0;
  }
  return product.stock ?? 0;
}
type ToastKind =
  | 'cart-add'
  | 'cart-remove'
  | 'cart-limit'
  | 'cart-blocked'
  | 'wishlist-add'
  | 'wishlist-remove'
  | 'wishlist-blocked';

export type Toast = {
  id: number;
  kind: ToastKind;
  productId: string;
  message: string;
  colorImage?: string;
};

// Full-screen "Only N left in stock" popup shown when the shopper tries to
// bump quantity past the stock cap. More prominent than a corner toast so
// an accidental over-click doesn't go unnoticed.
export type StockLimitAlert = {
  productId: string;
  maxQty: number;
};

type ShopState = {
  cart: CartItem[];
  wishlist: string[];
};

type ShopContextValue = ShopState & {
  hydrated: boolean;
  cartCount: number;
  cartSubtotal: number;
  inventoryState: "checking" | "ready" | "error";
  hasUnavailableItems: boolean;
  refreshInventory: () => Promise<boolean>;
  wishlistCount: number;

  // Look up a product by id. Checks live inventory state first, then the
  // full backend catalog. Returns undefined when the product no longer exists.
  getProduct: (id: string) => Saree | undefined;

  // Cart — all ops take an optional `size` so apparel lines target the
  // specific size variant. Omit `size` for sarees (keeps legacy call
  // sites working unchanged). `inCart(id)` without a size on an apparel
  // returns true if ANY size of that apparel is in the bag — used for
  // display-only "any colour in bag?" checks.
  addToCart: (productId: string, qty?: number, size?: string, colorId?: string, colorImage?: string, productType?: 'saree' | 'apparel') => void;
  removeFromCart: (productId: string, size?: string, colorId?: string) => void;
  updateCartQty: (productId: string, qty: number, size?: string, colorId?: string) => void;
  inCart: (productId: string, size?: string, colorId?: string) => boolean;
  clearCart: () => void;

  // Wishlist
  toggleWishlist: (productId: string) => void;
  inWishlist: (productId: string) => boolean;
  clearWishlist: () => void;

  // Toasts
  toasts: Toast[];
  dismissToast: (id: number) => void;

  // Stock-limit popup (modal)
  stockLimitAlert: StockLimitAlert | null;
  dismissStockLimit: () => void;
};

const STORAGE_KEY = 'tridhavarnam-shop-v1';
const ShopContext = createContext<ShopContextValue | null>(null);

function readStorage(): ShopState {
  if (typeof window === 'undefined') return { cart: [], wishlist: [] };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { cart: [], wishlist: [] };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { cart: [], wishlist: [] };
    return {
      cart: Array.isArray(parsed.cart) ? parsed.cart : [],
      wishlist: Array.isArray(parsed.wishlist) ? parsed.wishlist : [],
    };
  } catch {
    return { cart: [], wishlist: [] };
  }
}

let toastId = 0;

export function ShopProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ShopState>({ cart: [], wishlist: [] });
  const [hydrated, setHydrated] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [stockLimitAlert, setStockLimitAlert] = useState<StockLimitAlert | null>(null);
  const [backendCatalog, setBackendCatalog] = useState<Saree[]>([]);

  // Hydrate from storage on mount
  useEffect(() => {
    setState(readStorage());
    setHydrated(true);
  }, []);

  // Cache backend products + apparels so cart/checkout lookups by id
  // resolve for every live catalogue entry. Both lists are mapped through
  // their respective adapters into a single Saree-shaped array so the
  // rest of the store can stay type-agnostic. Apparels first so a cart
  // sorted by insertion order doesn't lose apparel lines to saree
  // duplicates in the unlikely event of an id collision.
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      productsApi.list().catch(() => []),
      apparelsApi.list().catch(() => []),
    ])
      .then(([sarees, apparels]) => {
        if (cancelled) return;
        setBackendCatalog([
          ...apparels.map((a) => backendApparelToSaree(a)),
          ...sarees.map((p) => backendToSaree(p)),
        ]);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const [liveProducts, setLiveProducts] = useState<Record<string, Saree | null>>({});
  const [inventoryState, setInventoryState] = useState<"checking" | "ready" | "error">("checking");
  const cartRef = useRef(state.cart);
  cartRef.current = state.cart;
  const requestId = useRef(0);
  const refreshInventory = useCallback(async () => {
    const seq = ++requestId.current;
    const cart = cartRef.current;
    const key = JSON.stringify(cart);
    setInventoryState("checking");
    try {
      const ids = [...new Set(cart.map(i => i.productId))];
      // Route each id to the correct availability endpoint. Prefer the
      // stored productType (set when the item was added to cart) so custom
      // style IDs like TDRS14 (no hyphen) are handled correctly. Fall back
      // to the ID-prefix heuristic only for legacy localStorage items that
      // predate the productType field.
      const resolveType = (id: string) => {
        const item = cart.find((i) => i.productId === id);
        if (item?.productType) return item.productType;
        return isApparelId(id) ? 'apparel' : 'saree';
      };
      const sareeIds = ids.filter((id) => resolveType(id) !== 'apparel');
      const apparelIds = ids.filter((id) => resolveType(id) === 'apparel');
      const [sareeRows, apparelRows] = await Promise.all([
        sareeIds.length ? productsApi.availability(sareeIds) : Promise.resolve([]),
        apparelIds.length ? apparelsApi.availability(apparelIds) : Promise.resolve([]),
      ]);
      // Cross-API fallbacks handle two scenarios:
      // 1. Apparel-typed IDs (by productType) that live in Products API — e.g. kurtis
      //    added via the Products admin panel with an apparel category.
      // 2. Legacy cart items that pre-date the productType field AND have IDs without
      //    the TDRS-/AP- hyphen (e.g. TDRS15). isApparelId returns false for these,
      //    so they go to productsApi first. If not found there, try apparelsApi.
      const apparelFoundIds = new Set(apparelRows.map((r: { id: string }) => r.id));
      const apparelFallbackIds = apparelIds.filter((id) => !apparelFoundIds.has(id));
      const sareeFoundIds = new Set(sareeRows.map((r: { id: string }) => r.id));
      const sareeFallbackIds = sareeIds.filter((id) => !sareeFoundIds.has(id));
      const [apparelFallbackRows, sareeFallbackRows] = await Promise.all([
        apparelFallbackIds.length ? productsApi.availability(apparelFallbackIds) : Promise.resolve([]),
        sareeFallbackIds.length ? apparelsApi.availability(sareeFallbackIds) : Promise.resolve([]),
      ]);
      if (seq !== requestId.current || key !== JSON.stringify(cartRef.current)) return false;
      const next: Record<string, Saree | null> = {};
      for (const id of ids) next[id] = null;
      for (const row of sareeRows) next[row.id] = backendToSaree(row);
      for (const row of apparelRows) next[row.id] = backendApparelToSaree(row);
      for (const row of apparelFallbackRows) next[row.id] = backendApparelToSaree(row as unknown as BackendApparel);
      for (const row of sareeFallbackRows) next[row.id] = backendApparelToSaree(row);
      setLiveProducts(next);
      setInventoryState("ready");
      return cart.length > 0 && cart.every((i) => {
        const live = next[i.productId];
        return !!live && lineStockForItem(live, i) >= i.quantity;
      });
    } catch {
      if (seq === requestId.current) setInventoryState("error");
      return false;
    }
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    void refreshInventory();
    const refresh = () => { if (document.visibilityState === 'visible') void refreshInventory(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [hydrated, state.cart, refreshInventory]);

  const getProduct = useCallback(
    (id: string): Saree | undefined => {
      if (id in liveProducts) {
        return liveProducts[id] ?? undefined;
      }
      return backendCatalog.find((s) => s.id === id);
    },
    [backendCatalog, liveProducts],
  );

  // When refreshInventory confirms a product is deleted (null in liveProducts),
  // prune it from the wishlist so stale saved items don't linger.
  useEffect(() => {
    const nullIds = Object.entries(liveProducts)
      .filter(([, v]) => v === null)
      .map(([k]) => k);
    if (!nullIds.length) return;
    setState((s) => {
      const filtered = s.wishlist.filter((id) => !nullIds.includes(id));
      if (filtered.length === s.wishlist.length) return s;
      return { ...s, wishlist: filtered };
    });
  }, [liveProducts]);

  // Persist on every change after hydration
  useEffect(() => {
    if (!hydrated || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // localStorage full / disabled — fail silently
    }
  }, [state, hydrated]);

  // Cross-tab sync: if another tab changes the cart/wishlist, mirror it here
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      setState(readStorage());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const pushToast = useCallback((toast: Omit<Toast, 'id'>) => {
    toastId += 1;
    const id = toastId;
    setToasts((t) => [...t, { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((t) => t.filter((x) => x.id !== id));
    }, 3000);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);

  const dismissStockLimit = useCallback(() => setStockLimitAlert(null), []);

  const productName = (id: string) => getProduct(id)?.name ?? 'Saree';

  // ── Cart ─────────────────────────────────────────────────────────────
  // The cart quantity for a product can never exceed its available stock.
  // Stock is treated as unknown (→ unlimited) when the product record
  // doesn't have a numeric `stock` field, so legacy static sarees without
  // inventory tracking keep working. A known 0 or negative stock blocks
  // the add outright with an OOS toast.
  const addToCart = useCallback(
    (productId: string, qty = 1, size?: string, colorId?: string, colorImage?: string, productType?: 'saree' | 'apparel') => {
      const product = getProduct(productId);
      // Per-size stock cap: apparel sizes carry their own stock, so an
      // L-kurta's cap is L's stock (not the aggregate sum across all
      // sizes). Sarees have no `size`, so we fall back to the saree-
      // wide stock as before.
      const sizeStock =
        size && Array.isArray(product?.sizes)
          ? product.sizes.find((s) => s.size === size)?.stock
          : undefined;
      const stock = size ? sizeStock : product?.stock;
      const maxQty = typeof stock === 'number' ? Math.max(0, stock) : Infinity;

      if (maxQty <= 0) {
        pushToast({
          kind: 'cart-blocked',
          productId,
          message: `${productName(productId)}${size ? ` (${size})` : ''} is out of stock`,
        });
        return;
      }

      const existing = state.cart.find((i) => matchesLine(i, productId, size, colorId));
      const currentQty = existing?.quantity ?? 0;
      const finalQty = Math.min(currentQty + qty, maxQty);

      if (finalQty === currentQty) {
        // Already at or above the stock cap — raise the popup instead of
        // a toast so the shopper can't miss the message.
        setStockLimitAlert({ productId, maxQty });
        return;
      }

      setState((s) => {
        const existing2 = s.cart.find((i) => matchesLine(i, productId, size, colorId));
        const cart = existing2
          ? s.cart.map((i) =>
              matchesLine(i, productId, size, colorId) ? { ...i, quantity: finalQty } : i,
            )
          : [...s.cart, { productId, quantity: finalQty, ...(size ? { size } : {}), ...(colorId ? { colorId } : {}), ...(colorImage ? { colorImage } : {}), ...(productType ? { productType } : {}) }];
        return { ...s, cart };
      });

      pushToast({
        kind: 'cart-add',
        productId,
        message: `${productName(productId)}${size ? ` (${size})` : ''} added to bag`,
        ...(colorImage ? { colorImage } : {}),
      });
    },
    [state.cart, pushToast, getProduct],
  );

  const removeFromCart = useCallback(
    (productId: string, size?: string, colorId?: string) => {
      // Grab colorImage before the item is removed so the toast can show it.
      const removing = state.cart.find((i) => matchesLine(i, productId, size, colorId));
      setState((s) => ({
        ...s,
        cart: s.cart.filter((i) => !matchesLine(i, productId, size, colorId)),
      }));
      pushToast({
        kind: 'cart-remove',
        productId,
        message: `${productName(productId)}${size ? ` (${size})` : ''} removed from bag`,
        ...(removing?.colorImage ? { colorImage: removing.colorImage } : {}),
      });
    },
    [state.cart, pushToast],
  );

  // Direct quantity override from the bag UI steppers. Clamps to stock
  // the same way addToCart does, and toasts the user when they bump up
  // against the cap so a disabled "+" button isn't a silent failure.
  const updateCartQty = useCallback(
    (productId: string, qty: number, size?: string, colorId?: string) => {
      const product = getProduct(productId);
      const sizeStock =
        size && Array.isArray(product?.sizes)
          ? product.sizes.find((s) => s.size === size)?.stock
          : undefined;
      const stock = size ? sizeStock : product?.stock;
      const maxQty = typeof stock === 'number' ? Math.max(0, stock) : Infinity;
      const clamped = qty <= 0 ? 0 : Math.min(qty, maxQty);
      const hitCap = qty > 0 && Number.isFinite(maxQty) && qty > clamped;

      setState((s) => {
        if (clamped <= 0) {
          return { ...s, cart: s.cart.filter((i) => !matchesLine(i, productId, size, colorId)) };
        }
        return {
          ...s,
          cart: s.cart.map((i) =>
            matchesLine(i, productId, size, colorId) ? { ...i, quantity: clamped } : i,
          ),
        };
      });

      if (hitCap) {
        // Shopper clicked "+" past the stock cap in the bag — show the
        // modal so the limit is unambiguous rather than a corner toast.
        setStockLimitAlert({ productId, maxQty });
      }
    },
    [getProduct],
  );

  const inCart = useCallback(
    (productId: string, size?: string, colorId?: string) =>
      // Without a size: "any line of this product" — shop grid badge.
      // With size+color: exact variant match so "IN YOUR BAG" only lights
      // up for the specific size AND colour the shopper is currently viewing.
      size === undefined
        ? state.cart.some((i) => i.productId === productId)
        : state.cart.some((i) => matchesLine(i, productId, size, colorId)),
    [state.cart],
  );

  const clearCart = useCallback(() => setState((s) => ({ ...s, cart: [] })), []);

  // ── Wishlist ─────────────────────────────────────────────────────────
  const toggleWishlist = useCallback(
    (productId: string) => {
      setState((s) => {
        const has = s.wishlist.includes(productId);
        // Block adding when the product is out of stock. Stock is treated
        // as unknown → in-stock (matches lib/sarees.ts), only stock <= 0
        // is a real OOS. Removal is always allowed so items that went OOS
        // after being saved can still be cleared.
        if (!has) {
          const product = getProduct(productId);
          const stock = product?.stock;
          if (typeof stock === 'number' && stock <= 0) {
            pushToast({
              kind: 'wishlist-blocked',
              productId,
              message: `${productName(productId)} is out of stock`,
            });
            return s;
          }
        }
        const wishlist = has
          ? s.wishlist.filter((id) => id !== productId)
          : [...s.wishlist, productId];
        pushToast({
          kind: has ? 'wishlist-remove' : 'wishlist-add',
          productId,
          message: has
            ? `${productName(productId)} removed from wishlist`
            : `${productName(productId)} saved to wishlist`,
        });
        return { ...s, wishlist };
      });
    },
    [pushToast, getProduct],
  );

  const inWishlist = useCallback(
    (productId: string) => state.wishlist.includes(productId),
    [state.wishlist],
  );

  const clearWishlist = useCallback(
    () => setState((s) => ({ ...s, wishlist: [] })),
    [],
  );

  // ── Derived totals ───────────────────────────────────────────────────
  const cartCount = useMemo(
    () =>
      state.cart.reduce(
        (sum, i) => (getProduct(i.productId) ? sum + i.quantity : sum),
        0,
      ),
    [state.cart, getProduct],
  );

  const cartSubtotal = useMemo(() => {
    return state.cart.reduce((sum, item) => {
      const saree = getProduct(item.productId);
      if (!saree) return sum;
      // Use the per-colour price when available, fall back to base price.
      let unitPrice = saree.price;
      if (item.colorId && saree.colorSizes?.length) {
        const target = item.colorId.toLowerCase();
        const cs = saree.colorSizes.find(
          (cs) => cs.color.split('|')[0].trim().toLowerCase() === target,
        );
        if (cs?.price) unitPrice = cs.price;
      }
      const live = liveProducts[item.productId];
      const stock = live ? lineStockForItem(live, item) : 0;
      return sum + (stock >= item.quantity ? unitPrice * item.quantity : 0);
    }, 0);
  }, [state.cart, getProduct, liveProducts]);
  const hasUnavailableItems = state.cart.some((i) => {
    const live = liveProducts[i.productId];
    if (live === undefined) return false; // inventory not yet fetched
    if (live === null) return true;        // product deleted
    return lineStockForItem(live, i) < i.quantity;
  });

  const wishlistCount = state.wishlist.length;

  const value = useMemo<ShopContextValue>(
    () => ({
      cart: state.cart,
      wishlist: state.wishlist,
      hydrated,
      cartCount,
      cartSubtotal,
      inventoryState, hasUnavailableItems, refreshInventory,
      wishlistCount,
      getProduct,
      addToCart,
      removeFromCart,
      updateCartQty,
      inCart,
      clearCart,
      toggleWishlist,
      inWishlist,
      clearWishlist,
      toasts,
      dismissToast,
      stockLimitAlert,
      dismissStockLimit,
    }),
    [
      state,
      hydrated,
      cartCount,
      cartSubtotal,
      inventoryState, hasUnavailableItems, refreshInventory,
      wishlistCount,
      getProduct,
      addToCart,
      removeFromCart,
      updateCartQty,
      inCart,
      clearCart,
      toggleWishlist,
      inWishlist,
      clearWishlist,
      toasts,
      dismissToast,
      stockLimitAlert,
      dismissStockLimit,
    ],
  );

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop() {
  const ctx = useContext(ShopContext);
  if (!ctx) throw new Error('useShop must be used inside <ShopProvider>');
  return ctx;
}
