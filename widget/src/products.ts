/**
 * Product cards under an AI reply (Shopify app, contract C5/C9). conversation-api re-reads every
 * field from the store catalog; this re-checks the shape anyway, because the widget runs on
 * third-party pages: text goes in with textContent only, images come only from the Shopify CDN
 * or the store's own host, and every link goes to the card's own https host.
 */

export interface ProductCard {
  id: string;
  title: string;
  price: number;
  /** Only set when it is higher than `price` (otherwise there is nothing to strike through). */
  compareAtPrice?: number;
  /** ISO 4217 code, upper-case. */
  currency: string;
  inStock: boolean;
  imageUrl?: string;
  url: string;
  /** Numeric Shopify variant id, as a string. */
  variantId: string;
  hasMultipleVariants: boolean;
}

export const MAX_PRODUCTS = 6;
const MAX_TITLE = 200;
const MAX_URL = 2048;
const SHOPIFY_CDN_HOST = 'cdn.shopify.com';

function pick(rec: Record<string, unknown>, camel: string): unknown {
  return rec[camel] ?? rec[camel.charAt(0).toUpperCase() + camel.slice(1)];
}

/** The parsed URL when it is a plain https URL (no credentials, no whitespace), else null. */
function httpsUrl(value: unknown): URL | null {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  if (!v || v.length > MAX_URL || /[\s\u0000-\u001f]/.test(v)) return null;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !!u.hostname && !u.username && !u.password ? u : null;
  } catch {
    return null;
  }
}

function money(value: unknown): number | null {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null;
}

/** One card, or null when it is malformed. A bad image only costs the card its picture. */
function normalizeProduct(raw: unknown): ProductCard | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const rawId = pick(rec, 'id');
  const id = typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId).trim() : '';
  const rawTitle = pick(rec, 'title');
  const title = typeof rawTitle === 'string' ? rawTitle.trim() : '';
  const price = money(pick(rec, 'price'));
  const rawCurrency = pick(rec, 'currency');
  const currency = typeof rawCurrency === 'string' ? rawCurrency.trim().toUpperCase() : '';
  const url = httpsUrl(pick(rec, 'url'));
  const rawVariant = pick(rec, 'variantId');
  const variantId = typeof rawVariant === 'string' || typeof rawVariant === 'number' ? String(rawVariant).trim() : '';
  if (!id || !title || title.length > MAX_TITLE || price === null || !/^[A-Z]{3}$/.test(currency)
      || !url || !/^\d{1,19}$/.test(variantId)) return null;

  const card: ProductCard = {
    id, title, price, currency, url: url.href, variantId,
    inStock: pick(rec, 'inStock') === true,
    hasMultipleVariants: pick(rec, 'hasMultipleVariants') === true,
  };
  const compareAt = money(pick(rec, 'compareAtPrice'));
  if (compareAt !== null && compareAt > price) card.compareAtPrice = compareAt;
  const image = httpsUrl(pick(rec, 'imageUrl'));
  if (image && (image.host === SHOPIFY_CDN_HOST || image.host === url.host)) card.imageUrl = image.href;
  return card;
}

/** Cards from a SignalR or REST message payload (camelCase or PascalCase), minus anything
 * malformed or duplicated. Undefined when none are left. */
export function normalizeProducts(raw: unknown): ProductCard[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cards: ProductCard[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (cards.length >= MAX_PRODUCTS) break;
    const card = normalizeProduct(item);
    if (!card || seen.has(card.id)) continue;
    seen.add(card.id);
    cards.push(card);
  }
  return cards.length > 0 ? cards : undefined;
}

export type CartDecision =
  /** POST /cart/add.js on the store the visitor is on. */
  | 'add'
  /** Several variants: send the visitor to the product page to pick one. */
  | 'choose'
  /** Not on the store (or no usable variant): open the product page instead. */
  | 'open'
  /** Out of stock: the button is disabled. */
  | 'disabled';

export interface CartEnv {
  /** `window.Shopify?.shop`. */
  shop: unknown;
  /** `location.host`. */
  host: string;
}

/** What the Add to cart button does for this card in this page. */
export function cartDecision(card: ProductCard, env: CartEnv): CartDecision {
  if (!card.inStock) return 'disabled';
  if (card.hasMultipleVariants) return 'choose';
  const onStore = typeof env.shop === 'string' && env.shop !== '';
  const cardHost = new URL(card.url).host;
  // `Shopify.shop` is always the store's *.myshopify.com domain, also on a custom domain. A card
  // whose URL uses that domain (a product with no online-store URL yet, or a theme preview host)
  // still belongs to this store, and /cart/add.js on the current host adds to this store's cart.
  const thisStore = cardHost === env.host || (onStore && cardHost === String(env.shop).toLowerCase());
  return onStore && thisStore && Number.isSafeInteger(Number(card.variantId)) ? 'add' : 'open';
}

/** Price in the visitor's locale and the card's currency; a plain fallback if the runtime
 * does not know the locale or currency code. */
export function formatPrice(amount: number, currency: string, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export interface ProductRowDeps {
  /** Looks up a built-in or server-provided widget string. */
  tr: (key: string, fallback: string) => string;
  /** `tr` plus `{token}` interpolation. */
  trf: (key: string, fallback: string, params: Record<string, string>) => string;
  locale: string;
  /** Opens a product page in a new tab. */
  open: (url: string) => void;
}

const ADDED_RESET_MS = 3000;

export function buildProductRow(products: ProductCard[], deps: ProductRowDeps): HTMLElement {
  const row = document.createElement('div');
  row.className = 'msg-products';
  row.setAttribute('role', 'list');
  row.setAttribute('aria-label', deps.tr('widget.products.aria.list', 'Products'));
  // A scroll container must be reachable by keyboard to be scrollable by keyboard.
  row.tabIndex = 0;
  for (const product of products) row.appendChild(buildCard(product, deps));
  return row;
}

function buildCard(card: ProductCard, deps: ProductRowDeps): HTMLElement {
  const el = document.createElement('div');
  el.className = 'product-card';
  el.setAttribute('role', 'listitem');

  if (card.imageUrl) {
    const img = document.createElement('img');
    img.className = 'product-img';
    img.src = card.imageUrl;
    img.alt = '';
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => img.remove());
    el.appendChild(img);
  }

  const title = document.createElement('div');
  title.className = 'product-title';
  title.setAttribute('dir', 'auto');
  title.textContent = card.title;
  el.appendChild(title);

  const prices = document.createElement('div');
  prices.className = 'product-prices';
  const price = document.createElement('span');
  price.className = 'product-price';
  price.textContent = formatPrice(card.price, card.currency, deps.locale);
  prices.appendChild(price);
  if (card.compareAtPrice !== undefined) {
    const was = document.createElement('s');
    was.className = 'product-compare';
    was.textContent = formatPrice(card.compareAtPrice, card.currency, deps.locale);
    prices.appendChild(was);
  }
  el.appendChild(prices);

  if (!card.inStock) {
    const badge = document.createElement('span');
    badge.className = 'product-badge';
    badge.textContent = deps.tr('widget.products.outOfStock', 'Out of stock');
    el.appendChild(badge);
  }

  const buttons = document.createElement('div');
  buttons.className = 'product-buttons';
  const view = document.createElement('a');
  view.className = 'product-btn';
  view.href = card.url;
  view.target = '_blank';
  view.rel = 'noopener noreferrer';
  view.textContent = deps.tr('widget.products.view', 'View');
  view.setAttribute('aria-label', deps.trf('widget.products.aria.view', 'View {title}', { title: card.title }));
  buttons.appendChild(view);
  buttons.appendChild(buildCartButton(card, deps));
  el.appendChild(buttons);
  return el;
}

function buildCartButton(card: ProductCard, deps: ProductRowDeps): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'product-btn product-cart primary';
  const initial = cartDecision(card, currentEnv());
  const label = initial === 'choose'
    ? deps.tr('widget.products.chooseOptions', 'Choose options')
    : deps.tr('widget.products.addToCart', 'Add to cart');
  btn.textContent = label;
  btn.setAttribute('aria-label', deps.trf(
    initial === 'choose' ? 'widget.products.aria.choose' : 'widget.products.aria.add',
    initial === 'choose' ? 'Choose options for {title}' : 'Add {title} to cart',
    { title: card.title }));
  if (initial === 'disabled') {
    btn.disabled = true;
    return btn;
  }

  let busy = false;
  btn.addEventListener('click', () => {
    if (busy) return;
    // Decided at click time: the page may have gained or lost window.Shopify since render.
    const decision = cartDecision(card, currentEnv());
    if (decision !== 'add') {
      deps.open(card.url);
      return;
    }
    busy = true;
    void addToCart(card).then((ok) => {
      if (!ok) {
        busy = false;
        deps.open(card.url);
        return;
      }
      btn.textContent = deps.tr('widget.products.added', 'Added');
      btn.setAttribute('data-state', 'added');
      document.dispatchEvent(new CustomEvent('cart:refresh'));
      setTimeout(() => {
        btn.textContent = label;
        btn.removeAttribute('data-state');
        busy = false;
      }, ADDED_RESET_MS);
    });
  });
  return btn;
}

function currentEnv(): CartEnv {
  const shopify = (window as unknown as { Shopify?: { shop?: unknown } }).Shopify;
  return { shop: shopify?.shop, host: location.host };
}

async function addToCart(card: ProductCard): Promise<boolean> {
  try {
    const res = await fetch('/cart/add.js', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [{ id: Number(card.variantId), quantity: 1 }] }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
