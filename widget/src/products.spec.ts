import { buildProductRow, cartDecision, formatPrice, normalizeProducts, ProductCard } from './products';
import { buildStyles } from './styles';
import { bundledTranslations, BUNDLED_LOCALES } from './locale';

const raw = (over: Record<string, unknown> = {}) => ({
  id: 'p1', title: 'Silver ring', price: 1200, compareAtPrice: 1500, currency: 'EGP', inStock: true,
  imageUrl: 'https://cdn.shopify.com/s/files/ring.jpg', url: 'https://shop.example.com/products/ring',
  variantId: '44123456789', hasMultipleVariants: false, ...over,
});

const card = (over: Partial<ProductCard> = {}): ProductCard => ({
  id: 'p1', title: 'Silver ring', price: 1200, currency: 'EGP', inStock: true,
  url: 'https://shop.example.com/products/ring', variantId: '44123456789', hasMultipleVariants: false, ...over,
});

describe('normalizeProducts', () => {
  it('keeps a well-formed card in either casing', () => {
    expect(normalizeProducts([raw()])).toEqual([{
      id: 'p1', title: 'Silver ring', price: 1200, compareAtPrice: 1500, currency: 'EGP', inStock: true,
      imageUrl: 'https://cdn.shopify.com/s/files/ring.jpg', url: 'https://shop.example.com/products/ring',
      variantId: '44123456789', hasMultipleVariants: false,
    }]);
    const pascal = normalizeProducts([{ Id: 'p2', Title: 'T', Price: 5, Currency: 'usd', InStock: true,
      Url: 'https://s.example.com/p', VariantId: 9, HasMultipleVariants: true }]);
    expect(pascal?.[0]).toMatchObject({ id: 'p2', currency: 'USD', variantId: '9', hasMultipleVariants: true });
  });

  it('returns undefined for non-arrays and empty results', () => {
    expect(normalizeProducts(undefined)).toBeUndefined();
    expect(normalizeProducts('x')).toBeUndefined();
    expect(normalizeProducts([])).toBeUndefined();
  });

  it.each([
    ['http product url', { url: 'http://shop.example.com/p' }],
    ['javascript url', { url: 'javascript:alert(1)' }],
    ['relative url', { url: '/products/ring' }],
    ['credentials in url', { url: 'https://u:p@shop.example.com/p' }],
    ['whitespace in url', { url: 'https://shop.example.com/a b' }],
    ['missing title', { title: '  ' }],
    ['non-string title', { title: 5 }],
    ['negative price', { price: -1 }],
    ['NaN price', { price: 'abc' }],
    ['bad currency', { currency: 'EGPP' }],
    ['non-numeric variant id', { variantId: 'gid://shopify/ProductVariant/1' }],
    ['missing id', { id: '' }],
  ])('drops a card with %s', (_n, over) => {
    expect(normalizeProducts([raw(over)])).toBeUndefined();
  });

  it('keeps the card but drops an image from a foreign host or a non-https scheme', () => {
    for (const imageUrl of ['https://evil.example.net/x.jpg', 'http://cdn.shopify.com/x.jpg',
      'data:image/png;base64,AAAA', 'https://cdn.shopify.com.evil.net/x.jpg']) {
      const [c] = normalizeProducts([raw({ imageUrl })])!;
      expect(c.imageUrl).toBeUndefined();
      expect(c.title).toBe('Silver ring');
    }
  });

  it('accepts an image from the store host itself', () => {
    const [c] = normalizeProducts([raw({ imageUrl: 'https://shop.example.com/cdn/ring.jpg' })])!;
    expect(c.imageUrl).toBe('https://shop.example.com/cdn/ring.jpg');
  });

  it('only keeps a compare-at price that is higher than the price', () => {
    expect(normalizeProducts([raw({ compareAtPrice: 1200 })])![0].compareAtPrice).toBeUndefined();
    expect(normalizeProducts([raw({ compareAtPrice: null })])![0].compareAtPrice).toBeUndefined();
    expect(normalizeProducts([raw({ compareAtPrice: 1500 })])![0].compareAtPrice).toBe(1500);
  });

  it('treats a missing inStock as out of stock', () => {
    expect(normalizeProducts([raw({ inStock: undefined })])![0].inStock).toBe(false);
  });

  it('de-duplicates by id, caps at six, and silently skips junk', () => {
    const many = Array.from({ length: 9 }, (_, i) => raw({ id: `p${i}` }));
    const out = normalizeProducts([null, 3, raw({ url: 'http://x.com' }), raw({ id: 'p0' }), ...many])!;
    expect(out.map(c => c.id)).toEqual(['p0', 'p1', 'p2', 'p3', 'p4', 'p5']);
  });
});

describe('cartDecision', () => {
  const env = { shop: 'shop.myshopify.com', host: 'shop.example.com' };

  it('adds when on the store and the card url host equals the page host', () => {
    expect(cartDecision(card(), env)).toBe('add');
  });

  it('opens the product when Shopify is not defined on the page', () => {
    expect(cartDecision(card(), { ...env, shop: undefined })).toBe('open');
    expect(cartDecision(card(), { ...env, shop: '' })).toBe('open');
  });

  it('opens the product when the page host differs from the card host', () => {
    expect(cartDecision(card(), { ...env, host: 'other.example.com' })).toBe('open');
    expect(cartDecision(card(), { ...env, host: 'shop.example.com:8080' })).toBe('open');
  });

  it("adds a card on the store's myshopify domain from a custom-domain or preview page", () => {
    const myshopifyCard = card({ url: 'https://shop.myshopify.com/products/ring' });
    expect(cartDecision(myshopifyCard, env)).toBe('add');
    expect(cartDecision(myshopifyCard, { ...env, host: '127.0.0.1:9293' })).toBe('add');
  });

  it("opens a card on another store's myshopify domain", () => {
    const otherShop = card({ url: 'https://other.myshopify.com/products/ring' });
    expect(cartDecision(otherShop, env)).toBe('open');
    expect(cartDecision(otherShop, { ...env, shop: undefined, host: 'other.myshopify.com' })).toBe('open');
  });

  it('asks to choose options when there are several variants', () => {
    expect(cartDecision(card({ hasMultipleVariants: true }), env)).toBe('choose');
    expect(cartDecision(card({ hasMultipleVariants: true }), { ...env, shop: undefined })).toBe('choose');
  });

  it('disables out-of-stock cards whatever else is true', () => {
    expect(cartDecision(card({ inStock: false }), env)).toBe('disabled');
    expect(cartDecision(card({ inStock: false, hasMultipleVariants: true }), env)).toBe('disabled');
  });

  it('does not POST an id too large to be a safe number', () => {
    expect(cartDecision(card({ variantId: '99999999999999999999' }), env)).toBe('open');
  });
});

describe('formatPrice', () => {
  it('uses the locale and the card currency', () => {
    expect(formatPrice(1234.5, 'USD', 'en')).toBe('$1,234.50');
    expect(formatPrice(1234.5, 'EUR', 'de')).toBe('1.234,50 €');
  });
  it('falls back to a plain string for an unknown currency code', () => {
    expect(formatPrice(5, 'XX1', 'en')).toBe('5.00 XX1');
  });
});

describe('buildProductRow', () => {
  const deps = () => ({
    tr: (k: string, f: string) => bundledTranslations('en')[k] ?? f,
    trf: (k: string, f: string, p: Record<string, string>) =>
      (bundledTranslations('en')[k] ?? f).replace(/\{(\w+)\}/g, (_m, n) => p[n]),
    locale: 'en',
    open: jest.fn(),
  });
  const setStore = (shop?: string) => {
    (window as unknown as { Shopify?: unknown }).Shopify = shop ? { shop } : undefined;
  };
  const flush = () => new Promise(r => setTimeout(r, 0));
  // jsdom's location.host is "localhost"; put the store on it so the host rule can pass.
  const local = (over: Partial<ProductCard> = {}) => card({ url: `https://${location.host}/products/ring`, ...over });

  afterEach(() => { setStore(); jest.restoreAllMocks(); delete (global as { fetch?: unknown }).fetch; });

  it('renders title, struck-through compare-at price and a View link as text only', () => {
    const row = buildProductRow([local({ title: '<img src=x onerror=alert(1)>', compareAtPrice: 1500 })], deps());
    expect(row.querySelector('.product-title')!.textContent).toBe('<img src=x onerror=alert(1)>');
    expect(row.querySelector('img')).toBeNull();
    expect(row.querySelector('s.product-compare')!.textContent).toContain('1,500');
    const view = row.querySelector<HTMLAnchorElement>('a.product-btn')!;
    expect(view.href).toBe(`https://${location.host}/products/ring`);
    expect(view.rel).toBe('noopener noreferrer');
    expect(view.getAttribute('aria-label')).toContain('View');
    expect(row.getAttribute('role')).toBe('list');
    expect(row.tabIndex).toBe(0);
  });

  it('renders the image only when the card carries one', () => {
    const withImg = buildProductRow([card({ imageUrl: 'https://cdn.shopify.com/a.jpg' })], deps());
    expect(withImg.querySelector<HTMLImageElement>('img')!.src).toBe('https://cdn.shopify.com/a.jpg');
    expect(buildProductRow([card()], deps()).querySelector('img')).toBeNull();
  });

  it('shows an out-of-stock badge and a disabled button', () => {
    const row = buildProductRow([card({ inStock: false })], deps());
    expect(row.querySelector('.product-badge')!.textContent).toBe('Out of stock');
    expect(row.querySelector<HTMLButtonElement>('button')!.disabled).toBe(true);
  });

  it('labels the button "Choose options" and opens the product for multi-variant cards', () => {
    setStore('shop.myshopify.com');
    global.fetch = jest.fn();
    const d = deps();
    const btn = buildProductRow([local({ hasMultipleVariants: true })], d).querySelector('button')!;
    expect(btn.textContent).toBe('Choose options');
    btn.click();
    expect(d.open).toHaveBeenCalledWith(`https://${location.host}/products/ring`);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('POSTs /cart/add.js, shows Added and fires cart:refresh on success', async () => {
    setStore('shop.myshopify.com');
    global.fetch = jest.fn().mockResolvedValue({ ok: true });
    const refresh = jest.fn();
    document.addEventListener('cart:refresh', refresh);
    const d = deps();
    const btn = buildProductRow([local()], d).querySelector('button')!;
    expect(btn.textContent).toBe('Add to cart');
    btn.click();
    await flush();
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe('/cart/add.js');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual({ items: [{ id: 44123456789, quantity: 1 }] });
    expect(btn.textContent).toBe('Added');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(d.open).not.toHaveBeenCalled();
    document.removeEventListener('cart:refresh', refresh);
  });

  it('opens the product page when the cart call fails or is rejected', async () => {
    setStore('shop.myshopify.com');
    const refresh = jest.fn();
    document.addEventListener('cart:refresh', refresh);
    for (const f of [jest.fn().mockResolvedValue({ ok: false }), jest.fn().mockRejectedValue(new Error('net'))]) {
      global.fetch = f;
      const d = deps();
      const btn = buildProductRow([local()], d).querySelector('button')!;
      btn.click();
      await flush();
      expect(d.open).toHaveBeenCalledWith(`https://${location.host}/products/ring`);
      expect(btn.textContent).toBe('Add to cart');
    }
    expect(refresh).not.toHaveBeenCalled();
    document.removeEventListener('cart:refresh', refresh);
  });

  it('opens the product page, without any cart call, when not on the store', () => {
    global.fetch = jest.fn();
    const d = deps();
    // window.Shopify undefined
    buildProductRow([local()], d).querySelector('button')!.click();
    expect(d.open).toHaveBeenCalledTimes(1);
    // Shopify defined but the card belongs to another host
    setStore('shop.myshopify.com');
    const d2 = deps();
    buildProductRow([card()], d2).querySelector('button')!.click();
    expect(d2.open).toHaveBeenCalledWith('https://shop.example.com/products/ring');
    expect(global.fetch).not.toHaveBeenCalled();
  });
});

describe('product card i18n and RTL', () => {
  const en = bundledTranslations('en');
  const keys = Object.keys(en).filter(k => k.startsWith('widget.products.'));

  it('has every product label in all six bundled languages', () => {
    expect(keys.length).toBeGreaterThanOrEqual(9);
    for (const l of BUNDLED_LOCALES) for (const k of keys) expect(bundledTranslations(l)[k]).toBeTruthy();
    expect(bundledTranslations('ar')['widget.products.addToCart']).not.toBe(en['widget.products.addToCart']);
  });

  it('lays cards out with logical (direction-aware) CSS only, so the row mirrors under dir="rtl"', () => {
    const css = buildStyles({ primaryColor: '#123456', accentLight: '#123456', accentDark: '#abcdef', position: 'bottom-right', cornerRadius: 12 });
    const start = css.indexOf('.msg-products {');
    const end = css.indexOf('.msg-feedback {');
    const block = css.slice(start, end);
    expect(block.length).toBeGreaterThan(100);
    expect(block).not.toMatch(/\b(left|right)\b|margin-(left|right)|padding-(left|right)|float:/);
  });
});
