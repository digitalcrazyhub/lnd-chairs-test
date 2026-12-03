/**
 * Client-side stateful store & mock API handlers backed by localStorage and demo data.
 * Powers Cart, Wishlist, Catalog Search/Filter, Quick View, Pincode Check, Checkout,
 * Customer Account, Wholesale RFQ, Product Reviews, and Admin Operations cleanly offline/static.
 */
import {
    BRAND,
    CATEGORIES,
    RAW_PRODUCTS,
    COUPONS,
    SHIPPING_METHODS,
    DEMO_CUSTOMER,
    DEMO_ADDRESSES,
    DEMO_ORDERS,
    DEMO_QUOTATIONS,
    ADMIN_STAFF_DEFAULTS,
    ADMIN_SETTINGS_DEFAULTS,
} from '../data/demo-data.js';
import { appUrl, assetUrl } from './url.js';
export { BRAND, DEMO_CUSTOMER };

/**
 * Resolve only same-origin relative redirects to prevent open redirects
 * and avoid double `.html` extensions when subfolder prefixes are present.
 */
export function sanitizeRelativeRedirect(rawTarget, fallback = '/account') {
    const raw = String(rawTarget || '').trim();
    if (!raw || raw.startsWith('//') || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) {
        return fallback;
    }
    try {
        const parsed = new URL(raw, window.location.href);
        if (parsed.origin !== window.location.origin) {
            return fallback;
        }
        let path = parsed.pathname;
        const basePath = new URL(appUrl('/'), window.location.href).pathname;
        if (basePath !== '/' && path.startsWith(basePath)) {
            path = '/' + path.slice(basePath.length);
        }
        if (path === '' || path === '/') {
            path = '/';
        }
        return `${path}${parsed.search || ''}${parsed.hash || ''}`;
    } catch {
        return fallback;
    }
}

const STORAGE_KEYS = {
    CART: 'lnd_static_cart_v1',
    WISHLIST: 'lnd_static_wishlist_v1',
    CUSTOMER: 'lnd_static_customer_v1',
    ADDRESSES: 'lnd_static_addresses_v1',
    ORDERS: 'lnd_static_orders_v1',
    QUOTATIONS: 'lnd_static_quotations_v1',
    REVIEWS: 'lnd_static_reviews_v1',
    ENQUIRIES: 'lnd_static_enquiries_v1',
    ADMIN_PRODUCTS: 'lnd_static_admin_products_v1',
    ADMIN_SETTINGS: 'lnd_static_admin_settings_v1',
    ADMIN_STAFF: 'lnd_static_admin_staff_v1',
    ADMIN_AUTH: 'lnd_static_admin_auth_v1',
    NEWSLETTER: 'lnd_static_newsletter_v1',
    ADMIN_RESOURCES: 'lnd_static_admin_resources_v1',
    ADMIN_PERMISSIONS: 'lnd_static_admin_permissions_v1',
    ADMIN_SHIPPING: 'lnd_static_admin_shipping_v1',
};

const memStore = {};

function readStore(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        if (raw === null) {
            return structuredClone(fallback);
        }
        return JSON.parse(raw);
    } catch {
        return key in memStore ? structuredClone(memStore[key]) : structuredClone(fallback);
    }
}

function writeStore(key, value) {
    memStore[key] = structuredClone(value);
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Ignore storage quota / private mode restrictions
    }
}

function enrichProduct(raw) {
    const regular = Number(raw.compare_at_price ?? raw.price);
    const selling = Number(raw.price);
    const discountPercent = regular > selling && regular > 0
        ? Math.round(((regular - selling) / regular) * 100)
        : 0;

    const variants = (raw.variants || []).map((v) => {
        const vReg = Number(v.compare_at_price ?? v.price);
        const vSell = Number(v.price);
        const vDisc = vReg > vSell && vReg > 0 ? Math.round(((vReg - vSell) / vReg) * 100) : 0;
        const vStock = Number(v.stock_qty ?? 0);
        return {
            ...v,
            price: vSell,
            compare_at_price: vReg,
            discount_percent: vDisc,
            stock_qty: vStock,
            in_stock: vStock > 0,
            image_url: assetUrl(v.image || raw.image),
        };
    });

    const stockQty = Number(raw.stock_qty ?? 0);
    const inStock = stockQty > 0;
    const availabilityLabel = stockQty === 0
        ? 'Out of Stock'
        : (stockQty <= 5 ? `Low Stock (${stockQty} left)` : 'In Stock');
    const swatches = Array.from(new Set(variants.map((v) => v.color_hex).filter(Boolean)));
    const colorNames = Array.from(new Set(variants.map((v) => v.color_name).filter(Boolean)));
    const imageResolved = assetUrl(raw.image);
    const whatsappBase = `https://wa.me/${BRAND.whatsapp_primary}?text=`;
    const msg = `Hello LND Chairs, I am interested in ${raw.name} (SKU: ${raw.sku}, ₹${selling.toLocaleString('en-IN')}). Please share availability.`;

    return {
        ...raw,
        price: selling,
        compare_at_price: regular,
        discount_percent: discountPercent,
        in_stock: inStock,
        availability_label: availabilityLabel,
        swatches,
        color_names: colorNames,
        variants,
        url: appUrl(`/product/${raw.slug}`),
        image: imageResolved,
        images: [
            { src: imageResolved, alt: `${raw.name} — Front View`, label: 'Front View' },
            { src: assetUrl('img/demo/chair-detail-profile.svg'), alt: `${raw.name} — Side Profile`, label: 'Side Profile' },
            { src: assetUrl('img/demo/chair-detail-base.svg'), alt: `${raw.name} — Base & Hydraulic Lift`, label: 'Base & Lift' },
            { src: assetUrl('img/demo/chair-detail-dimensions.svg'), alt: `${raw.name} — Ergonomic Dimensions`, label: 'Dimensions' },
        ],
        whatsapp_base: whatsappBase,
        whatsapp_url: whatsappBase + encodeURIComponent(msg),
        allowed_payment_methods: Array.isArray(raw.allowed_payment_methods) ? raw.allowed_payment_methods : ['razorpay', 'cod'],
    };
}

export function getCatalogCategories() {
    return CATEGORIES.map((c) => ({
        ...c,
        url: appUrl(`/chairs/${c.slug}`),
        image_url: assetUrl(c.image),
    }));
}

export function getCatalogProducts() {
    const customProducts = readStore(STORAGE_KEYS.ADMIN_PRODUCTS, []);
    const customMap = new Map(customProducts.map((p) => [Number(p.id), p]));
    const merged = RAW_PRODUCTS.map((base) => {
        const override = customMap.get(Number(base.id));
        return override ? { ...base, ...override } : base;
    });
    customProducts.forEach((p) => {
        if (!RAW_PRODUCTS.some((r) => Number(r.id) === Number(p.id))) {
            merged.unshift(p);
        }
    });
    return merged.map(enrichProduct);
}

export function getCustomProductReviews(slug) {
    const all = readStore(STORAGE_KEYS.REVIEWS, {});
    return Array.isArray(all[slug]) ? all[slug] : [];
}

function findVariantInfo(variantId) {
    const vid = Number(variantId);
    const products = getCatalogProducts();
    for (const prod of products) {
        for (const v of prod.variants) {
            if (Number(v.variant_id) === vid) {
                return { product: prod, variant: v };
            }
        }
        if (Number(prod.variant_id) === vid) {
            return {
                product: prod,
                variant: prod.variants[0] || {
                    variant_id: prod.variant_id,
                    sku: prod.sku,
                    color_name: 'Standard',
                    model_name: 'Standard',
                    price: prod.price,
                    stock_qty: prod.stock_qty,
                    in_stock: prod.in_stock,
                    image_url: prod.image,
                },
            };
        }
    }
    return null;
}

export function getCustomerSession() {
    return readStore(STORAGE_KEYS.CUSTOMER, null);
}

export function setCustomerSession(customer) {
    writeStore(STORAGE_KEYS.CUSTOMER, customer);
}

export function getCustomerAddresses() {
    return readStore(STORAGE_KEYS.ADDRESSES, DEMO_ADDRESSES);
}

export function getOrdersStore() {
    return readStore(STORAGE_KEYS.ORDERS, DEMO_ORDERS);
}

export function getQuotationsStore() {
    return readStore(STORAGE_KEYS.QUOTATIONS, DEMO_QUOTATIONS);
}

export function getAdminSettings() {
    return readStore(STORAGE_KEYS.ADMIN_SETTINGS, ADMIN_SETTINGS_DEFAULTS);
}

export function saveAdminSettings(data) {
    const current = getAdminSettings();
    const updated = { ...current, ...data };
    writeStore(STORAGE_KEYS.ADMIN_SETTINGS, updated);
    return updated;
}

export function getAdminStaff() {
    return readStore(STORAGE_KEYS.ADMIN_STAFF, ADMIN_STAFF_DEFAULTS);
}

export function getAdminAuthSession() {
    return readStore(STORAGE_KEYS.ADMIN_AUTH, null);
}

export function getAdminResourcesStore(resourceKey = '') {
    const all = readStore(STORAGE_KEYS.ADMIN_RESOURCES, {});
    return resourceKey ? (all[resourceKey] || null) : all;
}

export function getAdminPermissionsStore() {
    return readStore(STORAGE_KEYS.ADMIN_PERMISSIONS, null);
}

export function getAdminShippingStore() {
    return readStore(STORAGE_KEYS.ADMIN_SHIPPING, {
        pincodes: [
            { pincode: '600060', district: 'Chennai', zone: 'Chennai Metro', serviceable: true },
            { pincode: '641004', district: 'Coimbatore', zone: 'TN Tier-1', serviceable: true },
            { pincode: '625001', district: 'Madurai', zone: 'TN Tier-1', serviceable: true },
        ],
        methods: {
            default_carrier: 'ANG Direct Tamil Nadu Fleet',
            warehouse_pickup_enabled: '1',
            express_chennai_enabled: '1',
            express_chennai_fee: '550',
        },
        shipments: {},
    });
}

export function getNewsletterSubscribers() {
    return readStore(STORAGE_KEYS.NEWSLETTER, []);
}

export function computePaymentEligibility(items, grandTotal = 0) {
    const settings = getAdminSettings();
    const rzpEnabled = String(settings.razorpay_enabled ?? '1') === '1';
    const codEnabled = String(settings.cod_enabled ?? '1') === '1';
    const codMax = Number(settings.cod_max_amount ?? 25000);

    let allowRzp = rzpEnabled;
    let allowCod = codEnabled;
    const restrictions = [];

    for (const item of items) {
        const methods = Array.isArray(item.allowed_payment_methods) ? item.allowed_payment_methods : ['razorpay', 'cod'];
        if (!methods.includes('razorpay')) {
            allowRzp = false;
            restrictions.push(`${item.name} disables Razorpay online payment.`);
        }
        if (!methods.includes('cod')) {
            allowCod = false;
            restrictions.push(`${item.name} disables Cash on Delivery.`);
        }
    }

    if (allowCod && grandTotal > codMax && codMax > 0) {
        allowCod = false;
        restrictions.push(`Cash on Delivery is capped at ₹${codMax.toLocaleString('en-IN')}.`);
    }

    const allowedMethods = [];
    if (allowRzp) allowedMethods.push('razorpay');
    if (allowCod) allowedMethods.push('cod');

    let conflictMessage = '';
    if (items.length > 0 && allowedMethods.length === 0) {
        conflictMessage = 'Items in your cart do not share a common eligible payment method.';
    } else if (items.length > 0 && allowedMethods.length === 1) {
        conflictMessage = allowedMethods[0] === 'razorpay'
            ? 'Only Online Payment (Razorpay) is available for your current cart.'
            : 'Only Cash on Delivery (COD) is available for your current cart.';
    }

    return {
        allowed_methods: allowedMethods,
        any_allowed: allowedMethods.length > 0,
        recommended_method: allowedMethods[0] || '',
        conflict_message: conflictMessage,
        restrictions,
        methods: {
            razorpay: {
                enabled: allowRzp,
                label: 'Pay Online via Razorpay',
                subtitle: 'UPI (GPay, PhonePe), Credit/Debit Cards, Netbanking',
            },
            cod: {
                enabled: allowCod,
                label: 'Cash on Delivery (COD)',
                subtitle: allowCod
                    ? `Pay cash on delivery across eligible Tamil Nadu pincodes (up to ₹${codMax.toLocaleString('en-IN')})`
                    : 'Currently unavailable for this order',
            },
        },
    };
}

function buildCartResponse(shippingMethodId = 'standard_tn') {
    const state = readStore(STORAGE_KEYS.CART, { items: [], coupon_code: null });
    const customer = getCustomerSession();
    const isWholesale = customer && customer.customer_type === 'wholesale';

    const items = [];
    let totalQty = 0;
    let subtotal = 0;
    const warnings = [];

    for (const row of state.items || []) {
        const found = findVariantInfo(row.variant_id);
        if (!found) continue;
        const { product, variant } = found;
        const qty = Math.max(1, Number(row.qty) || 1);
        const stock = Number(variant.stock_qty ?? 0);
        const inStock = stock >= qty && stock > 0;
        if (!inStock) {
            warnings.push(`${product.name} (${variant.color_name}) exceeds available stock (${stock} left).`);
        }

        const useWholesale = isWholesale && product.wholesale_price && qty >= (product.wholesale_min_qty || 5);
        const unitPrice = useWholesale ? Number(product.wholesale_price) : Number(variant.price);
        const lineTotal = unitPrice * qty;

        totalQty += qty;
        subtotal += lineTotal;

        items.push({
            variant_id: Number(variant.variant_id),
            product_id: Number(product.id),
            name: product.name,
            sku: variant.sku,
            variant_label: `${variant.color_name} — ${variant.model_name}`,
            image: variant.image_url || product.image,
            url: product.url,
            qty,
            price: unitPrice,
            lineTotal,
            stock_qty: stock,
            in_stock: inStock,
            wholesale_applied: Boolean(useWholesale),
            allowed_payment_methods: product.allowed_payment_methods,
            available_variants: product.variants.map((v) => ({
                variant_id: Number(v.variant_id),
                label: `${v.color_name} — ${v.model_name}`,
                price: Number(v.price),
                in_stock: v.in_stock,
            })),
        });
    }

    let coupon = null;
    let discount = 0;
    if (state.coupon_code) {
        const matched = COUPONS.find((c) => c.code === state.coupon_code && c.is_active);
        if (matched && subtotal >= matched.min_order_amount) {
            discount = matched.discount_type === 'percent'
                ? Math.round((subtotal * matched.discount_value) / 100)
                : matched.discount_value;
            if (matched.max_discount_amount) {
                discount = Math.min(discount, matched.max_discount_amount);
            }
            coupon = { code: matched.code, label: matched.label };
        }
    }

    const discountedSubtotal = Math.max(0, subtotal - discount);
    const method = SHIPPING_METHODS.find((m) => m.id === shippingMethodId) || SHIPPING_METHODS[0];
    let shipping = 0;
    if (items.length > 0 && method) {
        if (method.free_above !== null && discountedSubtotal >= method.free_above) {
            shipping = 0;
        } else {
            shipping = Number(method.fee || 0);
        }
    }

    const total = discountedSubtotal + shipping;
    const taxIncluded = Math.round((discountedSubtotal * 18) / 118);
    const payment_eligibility = computePaymentEligibility(items, total);

    return {
        items,
        total_qty: totalQty,
        subtotal,
        discount,
        shipping,
        taxIncluded,
        total,
        coupon,
        warnings,
        payment_eligibility,
    };
}

function buildWishlistResponse() {
    const ids = readStore(STORAGE_KEYS.WISHLIST, []);
    const validIds = [];
    const items = [];
    for (const rawId of ids) {
        const found = findVariantInfo(rawId);
        if (!found) continue;
        const { product, variant } = found;
        const vid = Number(variant.variant_id);
        if (!validIds.includes(vid)) {
            validIds.push(vid);
            items.push({
                variant_id: vid,
                name: product.name,
                variant_label: `${variant.color_name} — ${variant.model_name}`,
                price: Number(variant.price),
                in_stock: variant.in_stock,
                image: variant.image_url || product.image,
                url: product.url,
            });
        }
    }
    return { items, variant_ids: validIds };
}

function checkTamilNaduPincode(codeRaw) {
    const code = String(codeRaw || '').trim();
    if (!/^\d{6}$/.test(code)) {
        return { ok: false, error: 'Enter a valid 6-digit Tamil Nadu PIN code (e.g. 600060).' };
    }
    if (!/^6[0-4]\d{4}$/.test(code)) {
        return { ok: false, error: `PIN ${code} is outside our Tamil Nadu delivery corridor (600xxx–643xxx). Contact WhatsApp for bulk freight.` };
    }
    if (code.startsWith('600')) {
        return { ok: true, message: `PIN ${code} (Chennai Metro): Eligible for 1–2 day ANG Direct Fleet delivery & COD. Free shipping above ₹8,000.` };
    }
    if (/^(641|625|620|636|638)/.test(code)) {
        return { ok: true, message: `PIN ${code} (Tamil Nadu Tier-1 Corridor): Eligible for 2–4 day delivery & COD. Free shipping above ₹10,000.` };
    }
    return { ok: true, message: `PIN ${code} (Tamil Nadu Statewide): Eligible for 3–6 business day delivery & COD. Free shipping above ₹10,000.` };
}

function makeOrderError(status, message, extra = {}) {
    const err = new Error(message);
    err.status = status;
    err.payload = { ok: false, error: message, ...extra };
    return err;
}

function normalizeMockPath(rawUrl) {
    let parsed;
    try {
        parsed = new URL(rawUrl, 'https://lnd-static.local');
    } catch {
        parsed = new URL('https://lnd-static.local/');
    }
    let path = parsed.pathname || '/';
    const knownPrefixes = ['/api/', '/account/', '/admin/', '/orders/'];
    for (const prefix of knownPrefixes) {
        const idx = path.indexOf(prefix);
        if (idx >= 0) {
            path = path.slice(idx);
            break;
        }
    }
    if (path.endsWith('.html')) {
        const baseName = path.split('/').pop().replace(/\.html$/, '');
        if (!path.startsWith('/account/') && !path.startsWith('/admin/')) {
            path = '/' + baseName;
        } else {
            path = path.replace(/\.html$/, '');
        }
    }
    return { path, query: parsed.searchParams };
}

export async function handleMockApiRequest(url, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const { path, query } = normalizeMockPath(url);

    let body = {};
    if (options.body instanceof FormData) {
        options.body.forEach((v, k) => { body[k] = v; });
    } else if (typeof options.body === 'string' && options.body.trim() !== '') {
        try {
            body = JSON.parse(options.body);
        } catch {
            body = {};
        }
    }

    // 1. Live Search
    if (path === '/api/search' && method === 'GET') {
        const q = (query.get('q') || '').trim().toLowerCase();
        const cat = (query.get('category') || '').trim().toLowerCase();
        const items = getCatalogProducts().filter((p) => {
            if (cat && p.category_slug.toLowerCase() !== cat) return false;
            if (!q) return true;
            const hay = `${p.name} ${p.sku} ${p.category} ${p.material} ${p.brand}`.toLowerCase();
            return hay.includes(q);
        }).slice(0, 8);
        return { ok: true, items };
    }

    // 2. Quick View
    if (path === '/api/products/quick-view' && method === 'GET') {
        const vid = Number(query.get('variant_id') || 0);
        const found = findVariantInfo(vid);
        if (!found) throw makeOrderError(404, 'Chair details unavailable.');
        const { product, variant } = found;
        return {
            ok: true,
            product: {
                ...product,
                variant_id: variant.variant_id,
                sku: variant.sku,
                price: variant.price,
                compare_at_price: variant.compare_at_price,
                discount_percent: variant.discount_percent,
                in_stock: variant.in_stock,
                image: variant.image_url || product.image,
            },
        };
    }

    // 3. Pincode Check
    if (path === '/api/pincode-check') {
        const code = body.pincode || query.get('pincode') || '';
        const res = checkTamilNaduPincode(code);
        if (!res.ok) throw makeOrderError(422, res.error);
        return res;
    }

    // 4. Wholesale RFQ
    if (path === '/api/wholesale-enquiry' && method === 'POST') {
        const name = String(body.contact_name || '').trim();
        const phone = String(body.phone || '').replace(/\D+/g, '');
        if (name.length < 2 || phone.length < 10) {
            throw makeOrderError(422, 'Please provide your contact name and 10-digit mobile number.');
        }
        const enquiries = readStore(STORAGE_KEYS.ENQUIRIES, []);
        const enqNo = `ENQ-2026-${String(90 + enquiries.length).padStart(3, '0')}`;
        enquiries.unshift({
            enquiry_number: enqNo,
            contact_name: name,
            company_name: body.company_name || '',
            phone,
            email: body.email || '',
            gstin: body.gstin || '',
            quantity: Number(body.quantity || 20),
            category: body.category || 'All Categories',
            delivery_district: body.delivery_district || 'Tamil Nadu',
            delivery_pincode: body.delivery_pincode || '',
            notes: body.notes || '',
            status: 'New',
        });
        writeStore(STORAGE_KEYS.ENQUIRIES, enquiries);
        return {
            ok: true,
            enquiry_number: enqNo,
            message: `Thank you ${name}! Wholesale enquiry ${enqNo} has been recorded. Our Madhavaram B2B desk (+91 98408 72183) will send a custom quotation shortly.`,
        };
    }

    // 5. Product Reviews
    if (/^\/api\/products\/([^/]+)\/reviews$/.test(path) && method === 'POST') {
        const slug = path.match(/^\/api\/products\/([^/]+)\/reviews$/)[1];
        const author = String(body.author_name || '').trim();
        const comment = String(body.comment || '').trim();
        const rating = Math.min(5, Math.max(1, Number(body.rating || 5)));
        const city = String(body.city || 'Tamil Nadu').trim() || 'Tamil Nadu';
        if (author.length < 2 || comment.length < 5) {
            throw makeOrderError(422, 'Please enter your name and review comment.');
        }
        const allReviews = readStore(STORAGE_KEYS.REVIEWS, {});
        const list = Array.isArray(allReviews[slug]) ? allReviews[slug] : [];
        list.unshift({
            author,
            city,
            rating,
            title: `${rating}-Star Verified Feedback`,
            comment,
            date: new Date().toISOString().slice(0, 10),
        });
        allReviews[slug] = list;
        writeStore(STORAGE_KEYS.REVIEWS, allReviews);
        document.dispatchEvent(new CustomEvent('lnd:reviews-updated', { detail: { slug } }));
        return { ok: true, message: 'Thank you! Your review has been published to this chair page.' };
    }

    // 6. Cart Endpoints
    if (path === '/api/cart' && method === 'GET') {
        return { ok: true, cart: buildCartResponse() };
    }

    if (path === '/api/cart/items' && method === 'POST') {
        const vid = Number(body.variation_id || 0);
        const addQty = Math.max(1, Number(body.quantity || 1));
        const found = findVariantInfo(vid);
        if (!found) throw makeOrderError(404, 'Selected chair variation not found.');
        if (!found.variant.in_stock) throw makeOrderError(422, `${found.product.name} is currently out of stock.`, { cart: buildCartResponse() });

        const state = readStore(STORAGE_KEYS.CART, { items: [], coupon_code: null });
        const existing = state.items.find((i) => Number(i.variant_id) === vid);
        const nextQty = (existing ? Number(existing.qty) : 0) + addQty;
        if (nextQty > found.variant.stock_qty) {
            throw makeOrderError(422, `Only ${found.variant.stock_qty} unit(s) available for ${found.product.name}.`, { cart: buildCartResponse() });
        }
        if (existing) {
            existing.qty = nextQty;
        } else {
            state.items.push({ variant_id: vid, qty: addQty });
        }
        writeStore(STORAGE_KEYS.CART, state);
        return { ok: true, cart: buildCartResponse() };
    }

    if (path === '/api/cart/items/update' && method === 'POST') {
        const vid = Number(body.variation_id || 0);
        const qty = Number(body.quantity || 0);
        const state = readStore(STORAGE_KEYS.CART, { items: [], coupon_code: null });
        if (qty <= 0) {
            state.items = state.items.filter((i) => Number(i.variant_id) !== vid);
        } else {
            const found = findVariantInfo(vid);
            if (found && qty > found.variant.stock_qty) {
                throw makeOrderError(422, `Only ${found.variant.stock_qty} unit(s) available.`, { cart: buildCartResponse() });
            }
            const item = state.items.find((i) => Number(i.variant_id) === vid);
            if (item) item.qty = qty;
        }
        writeStore(STORAGE_KEYS.CART, state);
        return { ok: true, cart: buildCartResponse() };
    }

    if (path === '/api/cart/items/variant' && method === 'POST') {
        const oldVid = Number(body.old_variation_id || 0);
        const newVid = Number(body.new_variation_id || 0);
        const found = findVariantInfo(newVid);
        if (!found || !found.variant.in_stock) {
            throw makeOrderError(422, 'Selected variation is currently unavailable.', { cart: buildCartResponse() });
        }
        const state = readStore(STORAGE_KEYS.CART, { items: [], coupon_code: null });
        const existingOld = state.items.find((i) => Number(i.variant_id) === oldVid);
        const qty = existingOld ? Number(existingOld.qty) : 1;
        state.items = state.items.filter((i) => Number(i.variant_id) !== oldVid);
        const existingNew = state.items.find((i) => Number(i.variant_id) === newVid);
        if (existingNew) {
            existingNew.qty = Math.min(found.variant.stock_qty, existingNew.qty + qty);
        } else {
            state.items.push({ variant_id: newVid, qty: Math.min(found.variant.stock_qty, qty) });
        }
        writeStore(STORAGE_KEYS.CART, state);
        return { ok: true, cart: buildCartResponse() };
    }

    if (path === '/api/cart/items/remove' && method === 'POST') {
        const vid = Number(body.variation_id || 0);
        const state = readStore(STORAGE_KEYS.CART, { items: [], coupon_code: null });
        state.items = state.items.filter((i) => Number(i.variant_id) !== vid);
        writeStore(STORAGE_KEYS.CART, state);
        return { ok: true, cart: buildCartResponse() };
    }

    if (path === '/api/cart/coupon' && method === 'POST') {
        const code = String(body.code || '').trim().toUpperCase();
        const coupon = COUPONS.find((c) => c.code === code);
        if (!coupon) throw makeOrderError(422, 'Coupon code not recognized. Try LND10 or WELCOME500.');
        if (!coupon.is_active) throw makeOrderError(422, `Coupon ${code} has expired.`);
        const cartCheck = buildCartResponse();
        if (cartCheck.subtotal < coupon.min_order_amount) {
            throw makeOrderError(422, `Coupon ${code} requires a minimum order of ₹${coupon.min_order_amount.toLocaleString('en-IN')}.`);
        }
        const state = readStore(STORAGE_KEYS.CART, { items: [], coupon_code: null });
        state.coupon_code = code;
        writeStore(STORAGE_KEYS.CART, state);
        return { ok: true, cart: buildCartResponse() };
    }

    if (path === '/api/cart/coupon/remove' && method === 'POST') {
        const state = readStore(STORAGE_KEYS.CART, { items: [], coupon_code: null });
        state.coupon_code = null;
        writeStore(STORAGE_KEYS.CART, state);
        return { ok: true, cart: buildCartResponse() };
    }

    // 7. Wishlist Endpoints
    if (path === '/api/wishlist' && method === 'GET') {
        return { ok: true, ...buildWishlistResponse() };
    }

    if (path === '/api/wishlist/toggle' && method === 'POST') {
        const vid = Number(body.variation_id || 0);
        const list = readStore(STORAGE_KEYS.WISHLIST, []);
        const idx = list.map(Number).indexOf(vid);
        if (idx >= 0) {
            list.splice(idx, 1);
        } else if (findVariantInfo(vid)) {
            list.push(vid);
        }
        writeStore(STORAGE_KEYS.WISHLIST, list);
        return { ok: true, ...buildWishlistResponse() };
    }

    if (path === '/api/wishlist/move-to-cart' && method === 'POST') {
        const vid = Number(body.variation_id || 0);
        const found = findVariantInfo(vid);
        if (!found || !found.variant.in_stock) {
            throw makeOrderError(422, 'Item is currently out of stock.');
        }
        const cartState = readStore(STORAGE_KEYS.CART, { items: [], coupon_code: null });
        const existing = cartState.items.find((i) => Number(i.variant_id) === vid);
        if (existing) {
            existing.qty = Math.min(found.variant.stock_qty, Number(existing.qty) + 1);
        } else {
            cartState.items.push({ variant_id: vid, qty: 1 });
        }
        writeStore(STORAGE_KEYS.CART, cartState);

        const wish = readStore(STORAGE_KEYS.WISHLIST, []).filter((id) => Number(id) !== vid);
        writeStore(STORAGE_KEYS.WISHLIST, wish);

        return { ok: true, cart: buildCartResponse(), wishlist: buildWishlistResponse() };
    }

    // 8. Checkout Quote & Place Order
    if (path === '/api/checkout/quote' && method === 'POST') {
        const methodId = String(body.shipping_method || 'standard_tn');
        const snap = buildCartResponse(methodId);
        return {
            ok: true,
            quote: {
                subtotal: snap.subtotal,
                discount: snap.discount,
                shipping: snap.shipping,
                tax: snap.taxIncluded,
                total: snap.total,
                payment_eligibility: snap.payment_eligibility,
            },
            payment_eligibility: snap.payment_eligibility,
        };
    }

    if (path === '/api/checkout/place-order' && method === 'POST') {
        const methodId = String(body.shipping_method || 'standard_tn');
        const snap = buildCartResponse(methodId);
        if (snap.items.length === 0) {
            throw makeOrderError(422, 'Your cart is empty. Please add chairs before placing an order.');
        }
        const payMethod = String(body.payment_method || 'cod');
        const orders = getOrdersStore();
        const orderNo = `LND-2026-${String(109 + orders.length).padStart(5, '0')}`;
        const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
        const shipAddress = {
            recipient_name: body.ship_name || body.customer_name || 'Customer',
            phone: body.ship_phone || body.customer_phone || '',
            address_line1: body.ship_line1 || '',
            address_line2: body.ship_line2 || '',
            city: body.ship_city || 'Chennai',
            district: body.ship_district || 'Chennai',
            state: 'Tamil Nadu',
            pincode: body.ship_pincode || '600060',
        };
        const billAddress = body.billing_same_as_shipping === '1'
            ? shipAddress
            : {
                recipient_name: body.bill_name || shipAddress.recipient_name,
                phone: body.bill_phone || shipAddress.phone,
                address_line1: body.bill_line1 || shipAddress.address_line1,
                city: body.bill_city || shipAddress.city,
                district: body.bill_district || shipAddress.district,
                state: 'Tamil Nadu',
                pincode: body.bill_pincode || shipAddress.pincode,
            };

        const isRazorpay = payMethod === 'razorpay';
        const newOrder = {
            order_number: orderNo,
            placed_at: nowStr,
            created_at: nowStr,
            order_type: body.need_gst_invoice === '1' ? 'wholesale' : 'retail',
            order_status: 'confirmed',
            status_label: 'Confirmed',
            status_variant: 'green',
            payment_method: payMethod,
            payment_method_label: isRazorpay ? 'Razorpay (Online Demo)' : 'Cash on Delivery',
            payment_status: isRazorpay ? 'paid' : 'pending',
            payment_status_label: isRazorpay ? 'Paid (Demo)' : 'Pay on Delivery',
            customer_name: body.customer_name || shipAddress.recipient_name,
            customer_phone: body.customer_phone || shipAddress.phone,
            customer_email: body.customer_email || '',
            company_name: body.company_name || '',
            buyer_gstin: body.buyer_gstin || '',
            subtotal: snap.subtotal,
            shipping: snap.shipping,
            tax_included: snap.taxIncluded,
            discount: snap.discount,
            total: snap.total,
            tracking_code: `TN-FREIGHT-${90000 + orders.length}`,
            courier: 'ANG Direct Tamil Nadu Fleet',
            estimated_delivery: '3–5 business days',
            can_cancel: true,
            can_return: false,
            can_retry_payment: false,
            shipping_address: shipAddress,
            billing_address: billAddress,
            items: snap.items.map((it) => ({
                name: it.name,
                sku: it.sku,
                variant: it.variant_label,
                hsn: '94013000',
                gst_rate: '18',
                image: it.image.replace(/^.*\/assets\//, 'assets/'),
                slug: (findVariantInfo(it.variant_id)?.product.slug) || 'sovereign-leatherette-executive-chair',
                qty: it.qty,
                unit_price: it.price,
                tax_amount: Math.round((it.lineTotal * 18) / 118),
                line_total: it.lineTotal,
            })),
            timeline: [
                { step: 'Order Placed', date: nowStr, done: true, detail: isRazorpay ? 'Online payment authorized (Static Demo).' : 'Cash on Delivery order received.' },
                { step: 'Confirmed by ANG Enterprises', date: nowStr, done: true, detail: 'Queued at Madhavaram warehouse for inspection.' },
                { step: 'Dispatched Across Tamil Nadu', date: 'Pending dispatch', done: false, detail: 'Awaiting carrier allocation.' },
                { step: 'Delivered', date: 'Pending', done: false, detail: `Destination: ${shipAddress.city}, ${shipAddress.district} - ${shipAddress.pincode}` },
            ],
        };

        orders.unshift(newOrder);
        writeStore(STORAGE_KEYS.ORDERS, orders);
        writeStore(STORAGE_KEYS.CART, { items: [], coupon_code: null });

        if (body.save_new_address === '1' && getCustomerSession()) {
            const addrs = getCustomerAddresses();
            addrs.push({ id: Date.now(), label: 'Checkout Address', ...shipAddress, is_default_shipping: false, is_default_billing: false });
            writeStore(STORAGE_KEYS.ADDRESSES, addrs);
        }

        return {
            ok: true,
            payment_method: payMethod,
            order: newOrder,
            redirect: appUrl(`/orders/${orderNo}/confirmation`),
        };
    }

    // 9. Customer Auth & Account Actions
    if (path === '/login' && method === 'POST') {
        const identity = String(body.identity || '').trim();
        if (identity.length < 4) throw makeOrderError(422, 'Enter a valid email or 10-digit mobile number.');
        const profile = {
            ...DEMO_CUSTOMER,
            email: identity.includes('@') ? identity : DEMO_CUSTOMER.email,
            phone: /^\d{10}$/.test(identity) ? identity : DEMO_CUSTOMER.phone,
        };
        setCustomerSession(profile);
        const curParams = new URLSearchParams(window.location.search);
        const redir = sanitizeRelativeRedirect(body.redirect || curParams.get('redirect'), '/account');
        return { ok: true, redirect: appUrl(redir), message: 'Signed in cleanly.' };
    }

    if (path === '/register' && method === 'POST') {
        const fullName = String(body.full_name || '').trim();
        const email = String(body.email || '').trim();
        const phone = String(body.phone || '').replace(/\D+/g, '');
        if (fullName.length < 2 || !email.includes('@') || phone.length < 10) {
            throw makeOrderError(422, 'Please fill in your name, email, and 10-digit mobile number.');
        }
        setCustomerSession({
            id: 102,
            full_name: fullName,
            email,
            phone: phone.slice(-10),
            customer_type: body.account_type === 'wholesale' ? 'wholesale' : 'retail',
            company_name: body.company_name || '',
            gstin: body.gstin || '',
        });
        const curParams = new URLSearchParams(window.location.search);
        const redir = sanitizeRelativeRedirect(body.redirect || curParams.get('redirect'), '/account');
        return { ok: true, redirect: appUrl(redir), message: 'Account created cleanly.' };
    }

    if (path === '/forgot-password' && method === 'POST') {
        return { ok: true, message: 'If an active account matches that email, password reset instructions have been prepared (Static Demo).' };
    }

    if (path === '/reset-password' && method === 'POST') {
        return { ok: true, redirect: appUrl('/login'), message: 'Password updated cleanly. You may now sign in.' };
    }

    if (path === '/logout' && method === 'POST') {
        setCustomerSession(null);
        return { ok: true, redirect: appUrl('/') };
    }

    if (path === '/account/profile' && method === 'POST') {
        const cur = getCustomerSession() || { ...DEMO_CUSTOMER };
        const updated = {
            ...cur,
            full_name: body.full_name || cur.full_name,
            phone: body.phone || cur.phone,
            email: body.email || cur.email,
            customer_type: body.customer_type || cur.customer_type,
            company_name: body.company_name ?? cur.company_name,
            gstin: body.gstin ?? cur.gstin,
        };
        setCustomerSession(updated);
        return { ok: true, message: 'Profile changes saved cleanly.' };
    }

    if (path === '/account/password' && method === 'POST') {
        return { ok: true, message: 'Password updated cleanly.' };
    }

    if (path === '/account/addresses' && method === 'POST') {
        const addrs = getCustomerAddresses();
        const newAddr = {
            id: Date.now(),
            label: body.label || 'Saved Address',
            recipient_name: body.recipient_name || '',
            phone: body.phone || '',
            address_line1: body.address_line1 || '',
            address_line2: body.address_line2 || '',
            city: body.city || 'Chennai',
            district: body.district || 'Chennai',
            state: 'Tamil Nadu',
            pincode: body.pincode || '600060',
            is_default_shipping: body.is_default_shipping === '1',
            is_default_billing: body.is_default_billing === '1',
        };
        if (newAddr.is_default_shipping) addrs.forEach((a) => { a.is_default_shipping = false; });
        if (newAddr.is_default_billing) addrs.forEach((a) => { a.is_default_billing = false; });
        addrs.push(newAddr);
        writeStore(STORAGE_KEYS.ADDRESSES, addrs);
        return { ok: true, addresses: addrs, redirect: appUrl('/account/addresses'), message: 'Address added.' };
    }

    if (/^\/account\/addresses\/([^/]+)\/update$/.test(path) && method === 'POST') {
        const id = Number(path.match(/^\/account\/addresses\/([^/]+)\/update$/)[1]);
        const addrs = getCustomerAddresses();
        const idx = addrs.findIndex((a) => Number(a.id) === id);
        if (idx >= 0) {
            if (body.is_default_shipping === '1') addrs.forEach((a) => { a.is_default_shipping = false; });
            if (body.is_default_billing === '1') addrs.forEach((a) => { a.is_default_billing = false; });
            addrs[idx] = {
                ...addrs[idx],
                ...body,
                is_default_shipping: body.is_default_shipping !== undefined ? body.is_default_shipping === '1' : addrs[idx].is_default_shipping,
                is_default_billing: body.is_default_billing !== undefined ? body.is_default_billing === '1' : addrs[idx].is_default_billing,
            };
            writeStore(STORAGE_KEYS.ADDRESSES, addrs);
        }
        return { ok: true, addresses: addrs, message: 'Address updated cleanly.' };
    }

    if (/^\/account\/addresses\/([^/]+)\/default$/.test(path) && method === 'POST') {
        const id = Number(path.match(/^\/account\/addresses\/([^/]+)\/default$/)[1]);
        const addrs = getCustomerAddresses().map((a) => ({
            ...a,
            is_default_shipping: Number(a.id) === id,
            is_default_billing: Number(a.id) === id,
        }));
        writeStore(STORAGE_KEYS.ADDRESSES, addrs);
        return { ok: true, addresses: addrs, redirect: appUrl('/account/addresses') };
    }

    if (/^\/account\/addresses\/([^/]+)\/delete$/.test(path) && method === 'POST') {
        const id = Number(path.match(/^\/account\/addresses\/([^/]+)\/delete$/)[1]);
        const addrs = getCustomerAddresses().filter((a) => Number(a.id) !== id);
        writeStore(STORAGE_KEYS.ADDRESSES, addrs);
        return { ok: true, addresses: addrs, redirect: appUrl('/account/addresses') };
    }

    // 10. Order Cancel / Return / Quotation Response
    if (/^\/(account\/)?orders\/([^/]+)\/cancel$/.test(path) && method === 'POST') {
        const orderNo = path.match(/^\/(account\/)?orders\/([^/]+)\/cancel$/)[2];
        const orders = getOrdersStore();
        const ord = orders.find((o) => o.order_number === orderNo);
        if (ord) {
            ord.order_status = 'cancelled';
            ord.status_label = 'Cancelled';
            ord.status_variant = 'red';
            ord.can_cancel = false;
            ord.timeline.push({ step: 'Order Cancelled', date: new Date().toISOString().slice(0, 10), done: true, detail: body.reason || 'Cancelled by customer.' });
            writeStore(STORAGE_KEYS.ORDERS, orders);
        }
        return { ok: true, message: `Order ${orderNo} has been cancelled.` };
    }

    if (/^\/(account\/)?orders\/([^/]+)\/return$/.test(path) && method === 'POST') {
        const orderNo = path.match(/^\/(account\/)?orders\/([^/]+)\/return$/)[2];
        return { ok: true, message: `Return request for ${orderNo} submitted to ANG Enterprises.` };
    }

    if (/^\/account\/quotations\/([^/]+)\/respond$/.test(path) && method === 'POST') {
        const qNo = path.match(/^\/account\/quotations\/([^/]+)\/respond$/)[1];
        const decision = body.decision === 'rejected' ? 'rejected' : 'accepted';
        const quotes = getQuotationsStore();
        const q = quotes.find((item) => item.quote_number === qNo);
        if (q) {
            q.status = decision;
            writeStore(STORAGE_KEYS.QUOTATIONS, quotes);
        }
        return { ok: true, status: decision, message: `Quotation ${qNo} marked as ${decision.toUpperCase()}.` };
    }

    // 11. Admin Endpoints
    if (path === '/admin/login' && method === 'POST') {
        const email = String(body.email || '').trim();
        const pass = String(body.password || '');
        if (!email || pass.length < 4) {
            throw makeOrderError(422, 'Enter a valid admin email and password.');
        }
        writeStore(STORAGE_KEYS.ADMIN_AUTH, { email, full_name: 'S. Durai', role_slug: 'super_admin' });
        return { ok: true, redirect: appUrl('/admin'), message: 'Admin signed in.' };
    }

    if (path === '/admin/logout' && method === 'POST') {
        writeStore(STORAGE_KEYS.ADMIN_AUTH, null);
        return { ok: true, redirect: appUrl('/admin/login') };
    }

    if (path === '/admin/settings' && method === 'POST') {
        saveAdminSettings(body);
        return { ok: true, message: 'Website settings saved to browser storage cleanly.' };
    }

    if (path.startsWith('/admin/products') && method === 'POST') {
        const archiveMatch = path.match(/^\/admin\/products\/([^/]+)\/delete$/);
        if (archiveMatch) {
            const delId = Number(archiveMatch[1]);
            const products = readStore(STORAGE_KEYS.ADMIN_PRODUCTS, []);
            const base = RAW_PRODUCTS.find((p) => Number(p.id) === delId);
            const idx = products.findIndex((p) => Number(p.id) === delId);
            if (idx >= 0) {
                products[idx].status = 'archived';
            } else if (base) {
                products.push({ ...base, status: 'archived' });
            }
            writeStore(STORAGE_KEYS.ADMIN_PRODUCTS, products);
            return { ok: true, id: delId, status: 'archived', message: `Archived chair #${delId}.` };
        }

        if (path === '/admin/products/bulk') {
            const ids = Array.isArray(body.product_ids) ? body.product_ids.map(Number) : [];
            const nextStatus = body.bulk_action || 'published';
            const products = readStore(STORAGE_KEYS.ADMIN_PRODUCTS, []);
            ids.forEach((pid) => {
                const idx = products.findIndex((p) => Number(p.id) === pid);
                const base = RAW_PRODUCTS.find((p) => Number(p.id) === pid);
                if (idx >= 0) products[idx].status = nextStatus;
                else if (base) products.push({ ...base, status: nextStatus });
            });
            writeStore(STORAGE_KEYS.ADMIN_PRODUCTS, products);
            return { ok: true, updated: ids.length, status: nextStatus, message: `Updated ${ids.length} product(s) to "${nextStatus}".` };
        }

        const products = readStore(STORAGE_KEYS.ADMIN_PRODUCTS, []);
        const newId = body.id ? Number(body.id) : (Math.max(12, ...products.map((p) => Number(p.id) || 0)) + 1);
        const cat = CATEGORIES.find((c) => c.slug === body.category_slug) || CATEGORIES[0];
        const allowedPayments = [];
        if (body.allow_razorpay === '1' || body.allow_razorpay === true || !('_payment_controls' in body)) allowedPayments.push('razorpay');
        if (body.allow_cod === '1' || body.allow_cod === true || !('_payment_controls' in body)) allowedPayments.push('cod');
        const entry = {
            id: newId,
            variant_id: newId * 1000 + 1,
            sku: body.sku || `LND-NEW-${newId}`,
            slug: body.slug || `chair-${newId}`,
            name: body.name || 'Custom LND Chair',
            brand: body.brand || 'LND Chairs',
            category_slug: cat.slug,
            category: cat.name,
            material: body.material || 'Breathable Mesh',
            image: body.image_path || 'img/products/prod-ergonomic.webp',
            price: Number(body.selling_price || 7490),
            compare_at_price: Number(body.regular_price || 9200),
            wholesale_price: Number(body.wholesale_price || 6450),
            wholesale_min_qty: Number(body.wholesale_min_qty || 10),
            rating: 4.8,
            review_count: 1,
            stock_qty: Number(body.stock_qty ?? 20),
            status: body.status || 'published',
            allowed_payment_methods: allowedPayments,
            badge: 'New',
            badge_variant: 'green',
            sections: ['new_arrival'],
            description: body.description || 'Ergonomic commercial seating by ANG Enterprises.',
            warranty: `${body.warranty_months || 24} Months Warranty`,
            variants: [
                {
                    variant_id: newId * 1000 + 1,
                    sku: `${body.sku || 'LND-NEW'}-STD`,
                    color_name: 'Deep Navy',
                    color_hex: '#061A3A',
                    model_name: 'Standard',
                    price: Number(body.selling_price || 7490),
                    compare_at_price: Number(body.regular_price || 9200),
                    stock_qty: Number(body.stock_qty ?? 20),
                    image: body.image_path || 'img/products/prod-ergonomic.webp',
                },
            ],
        };
        const idx = products.findIndex((p) => Number(p.id) === newId);
        if (idx >= 0) products[idx] = { ...products[idx], ...entry };
        else products.push(entry);
        writeStore(STORAGE_KEYS.ADMIN_PRODUCTS, products);
        return { ok: true, product: entry, message: `Product "${entry.name}" saved cleanly.`, redirect: appUrl('/admin/products') };
    }

    if (path === '/admin/imports/commit' && method === 'POST') {
        const rows = Array.isArray(body.rows) ? body.rows : [];
        const products = readStore(STORAGE_KEYS.ADMIN_PRODUCTS, []);
        let maxId = Math.max(12, ...products.map((p) => Number(p.id) || 0));
        let created = 0;
        let updated = 0;
        rows.forEach((r) => {
            const sku = String(r.sku || '').trim().toUpperCase();
            if (!sku) return;
            const cat = CATEGORIES.find((c) => c.slug === String(r.category_slug || '').toLowerCase()) || CATEGORIES[2];
            const existingIdx = products.findIndex((p) => String(p.sku).toUpperCase() === sku);
            const rawIdx = RAW_PRODUCTS.findIndex((p) => String(p.sku).toUpperCase() === sku);
            if (existingIdx >= 0) {
                products[existingIdx] = {
                    ...products[existingIdx],
                    name: r.name || products[existingIdx].name,
                    price: Number(r.selling_price || products[existingIdx].price),
                    stock_qty: Number(r.stock_qty ?? products[existingIdx].stock_qty),
                };
                updated++;
            } else if (rawIdx >= 0) {
                const base = RAW_PRODUCTS[rawIdx];
                products.push({
                    ...base,
                    name: r.name || base.name,
                    price: Number(r.selling_price || base.price),
                    stock_qty: Number(r.stock_qty ?? base.stock_qty),
                });
                updated++;
            } else {
                maxId++;
                products.push({
                    id: maxId,
                    variant_id: maxId * 1000 + 1,
                    sku,
                    slug: sku.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                    name: r.name || `Imported Chair ${sku}`,
                    brand: 'LND Chairs',
                    category_slug: cat.slug,
                    category: cat.name,
                    material: 'Breathable Mesh',
                    image: 'img/products/prod-ergonomic.webp',
                    price: Number(r.selling_price || 7490),
                    compare_at_price: Math.round(Number(r.selling_price || 7490) * 1.2),
                    wholesale_price: Math.round(Number(r.selling_price || 7490) * 0.85),
                    wholesale_min_qty: 10,
                    rating: 4.8,
                    review_count: 1,
                    stock_qty: Number(r.stock_qty ?? 20),
                    status: 'published',
                    badge: 'Imported',
                    badge_variant: 'blue',
                    sections: ['new_arrival'],
                    description: 'Imported via Bulk Catalogue Sheet.',
                    warranty: '24 Months Warranty',
                    variants: [{
                        variant_id: maxId * 1000 + 1,
                        sku,
                        color_name: 'Deep Navy',
                        color_hex: '#061A3A',
                        model_name: 'Standard',
                        price: Number(r.selling_price || 7490),
                        compare_at_price: Math.round(Number(r.selling_price || 7490) * 1.2),
                        stock_qty: Number(r.stock_qty ?? 20),
                        image: 'img/products/prod-ergonomic.webp',
                    }],
                });
                created++;
            }
        });
        writeStore(STORAGE_KEYS.ADMIN_PRODUCTS, products);
        return { ok: true, created, updated, message: `Committed ${created} created and ${updated} updated SKU(s).` };
    }

    if (/^\/admin\/orders\/([^/]+)\/status$/.test(path) && method === 'POST') {
        const orderNo = decodeURIComponent(path.match(/^\/admin\/orders\/([^/]+)\/status$/)[1]);
        const orders = getOrdersStore();
        const ord = orders.find((o) => o.order_number.toLowerCase() === orderNo.toLowerCase());
        const nextStatus = String(body.status || 'confirmed').toLowerCase();
        const labelMap = {
            pending_payment: ['Pending Payment', 'red'],
            confirmed: ['Confirmed', 'green'],
            processing: ['Processing', 'blue'],
            dispatched: ['Dispatched', 'blue'],
            delivered: ['Delivered', 'green'],
            cancelled: ['Cancelled', 'red'],
        };
        const [label, variant] = labelMap[nextStatus] || ['Updated', 'blue'];
        if (ord) {
            ord.order_status = nextStatus;
            ord.status_label = label;
            ord.status_variant = variant;
            if (body.tracking_code) ord.tracking_code = body.tracking_code;
            const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
            ord.timeline = ord.timeline || [];
            ord.timeline.push({
                step: label,
                date: nowStr,
                done: true,
                detail: body.note || `Updated to ${label} (${ord.tracking_code || 'ANG Direct'}).`,
            });
            writeStore(STORAGE_KEYS.ORDERS, orders);
        }
        return { ok: true, order: ord || null, message: `Order ${orderNo} updated to ${label}.` };
    }

    if (/^\/admin\/quotations\/([^/]+)\/status$/.test(path) && method === 'POST') {
        const qNo = decodeURIComponent(path.match(/^\/admin\/quotations\/([^/]+)\/status$/)[1]);
        const quotes = getQuotationsStore();
        const q = quotes.find((item) => item.quote_number.toLowerCase() === qNo.toLowerCase());
        const nextStatus = String(body.status || 'sent').toLowerCase();
        if (q) {
            q.status = nextStatus;
            if (body.valid_until) q.valid_until = body.valid_until;
            writeStore(STORAGE_KEYS.QUOTATIONS, quotes);
        }
        return { ok: true, quotation: q || null, message: `Quotation ${qNo} updated to ${nextStatus.toUpperCase()}.` };
    }

    if (path === '/api/newsletter' && method === 'POST') {
        const email = String(body.email || '').trim().toLowerCase();
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            throw makeOrderError(422, 'Please enter a valid email address.');
        }
        const subs = getNewsletterSubscribers();
        if (!subs.some((s) => s.email === email)) {
            subs.push({ email, subscribed_at: new Date().toISOString() });
            writeStore(STORAGE_KEYS.NEWSLETTER, subs);
        }
        return { ok: true, message: 'Subscribed for catalogue alerts and seasonal institutional offers.' };
    }

    if (path === '/admin/resources/save' && method === 'POST') {
        const resourceKey = String(body.resource || '').trim().toLowerCase();
        if (resourceKey && Array.isArray(body.rows)) {
            const all = readStore(STORAGE_KEYS.ADMIN_RESOURCES, {});
            all[resourceKey] = body.rows;
            writeStore(STORAGE_KEYS.ADMIN_RESOURCES, all);
            return { ok: true, resource: resourceKey, rows: body.rows, message: body.message || 'Resource list saved cleanly.' };
        }
        return { ok: true, message: 'Resource updated cleanly.' };
    }

    if ((path === '/admin/users' || path === '/admin/users/invite') && method === 'POST') {
        const fullName = String(body.full_name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const roleSlug = String(body.role_slug || 'catalog_manager').trim();
        if (fullName.length < 2) throw makeOrderError(422, 'Enter the staff member full name (min 2 chars).');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw makeOrderError(422, 'Enter a valid staff email address.');
        if (password.length < 8) throw makeOrderError(422, 'Password must be at least 8 characters.');

        const roleMap = {
            super_admin: 'Super Admin',
            catalog_manager: 'Catalog Manager',
            sales_ops: 'Sales & Order Ops',
        };
        const staff = getAdminStaff();
        if (staff.some((u) => String(u.email).toLowerCase() === email)) {
            throw makeOrderError(422, `An admin user with ${email} already exists.`);
        }
        const maxId = Math.max(0, ...staff.map((u) => Number(u.id) || 0));
        const newUser = {
            id: maxId + 1,
            full_name: fullName,
            email,
            role_slug: roleSlug,
            role_name: roleMap[roleSlug] || 'Catalog Manager',
            status: 'active',
            last_login_at: 'Invited just now',
        };
        staff.push(newUser);
        writeStore(STORAGE_KEYS.ADMIN_STAFF, staff);
        return { ok: true, user: newUser, staff, message: `Invited ${fullName} (${newUser.role_name}).` };
    }

    if (/^\/admin\/users\/([^/]+)\/update$/.test(path) && method === 'POST') {
        const uid = Number(path.match(/^\/admin\/users\/([^/]+)\/update$/)[1]);
        const roleMap = {
            super_admin: 'Super Admin',
            catalog_manager: 'Catalog Manager',
            sales_ops: 'Sales & Order Ops',
        };
        const staff = getAdminStaff();
        const idx = staff.findIndex((u) => Number(u.id) === uid);
        if (idx >= 0) {
            const roleSlug = String(body.role_slug || staff[idx].role_slug);
            const status = String(body.status || staff[idx].status);
            staff[idx] = {
                ...staff[idx],
                role_slug: roleSlug,
                role_name: roleMap[roleSlug] || staff[idx].role_name,
                status,
            };
            writeStore(STORAGE_KEYS.ADMIN_STAFF, staff);
        }
        return { ok: true, user: idx >= 0 ? staff[idx] : null, staff, message: 'Admin user access updated cleanly.' };
    }

    if (path === '/admin/roles/permissions' && method === 'POST') {
        const matrix = body.matrix && typeof body.matrix === 'object' ? body.matrix : {};
        writeStore(STORAGE_KEYS.ADMIN_PERMISSIONS, matrix);
        return { ok: true, permissions: matrix, message: 'Role permissions matrix saved cleanly.' };
    }

    if (path === '/admin/shipping/pincodes/save' && method === 'POST') {
        const pin = String(body.pincode || '').trim();
        const district = String(body.district || '').trim();
        if (!/^\d{6}$/.test(pin) || district.length < 2) {
            throw makeOrderError(422, 'Enter a valid 6-digit PIN code and district name.');
        }
        const zoneMap = { '1': 'Chennai Metro', '2': 'TN Tier-1', '3': 'Rest of TN', '4': 'Showroom Pickup' };
        const zoneLabel = zoneMap[String(body.zone_id || '1')] || 'Chennai Metro';
        const serviceable = String(body.is_serviceable ?? '1') !== '0';
        const store = getAdminShippingStore();
        const existingIdx = store.pincodes.findIndex((p) => p.pincode === pin);
        const rule = { pincode: pin, district, zone: zoneLabel, serviceable };
        if (existingIdx >= 0) store.pincodes[existingIdx] = rule;
        else store.pincodes.unshift(rule);
        writeStore(STORAGE_KEYS.ADMIN_SHIPPING, store);
        return { ok: true, rule, shipping: store, message: `Saved PIN rule ${pin} (${district}).` };
    }

    if (path === '/admin/shipping/pincodes/delete' && method === 'POST') {
        const pin = String(body.pincode || '').trim();
        const store = getAdminShippingStore();
        store.pincodes = store.pincodes.filter((p) => p.pincode !== pin);
        writeStore(STORAGE_KEYS.ADMIN_SHIPPING, store);
        return { ok: true, shipping: store, message: `Removed PIN rule ${pin}.` };
    }

    if (path === '/admin/shipping/methods/save' && method === 'POST') {
        const store = getAdminShippingStore();
        store.methods = {
            default_carrier: String(body.default_carrier || store.methods.default_carrier).trim(),
            warehouse_pickup_enabled: body.warehouse_pickup_enabled ? '1' : '0',
            express_chennai_enabled: body.express_chennai_enabled ? '1' : '0',
            express_chennai_fee: String(body.express_chennai_fee || '550'),
        };
        writeStore(STORAGE_KEYS.ADMIN_SHIPPING, store);
        return { ok: true, shipping: store, message: 'Shipping carriers & dispatch methods saved.' };
    }

    if (path === '/admin/shipping/shipments/update' && method === 'POST') {
        const orderNo = String(body.order_number || '').trim();
        const trackingCode = String(body.tracking_code || '').trim();
        const nextStatus = String(body.status || 'dispatched').toLowerCase();
        const labelMap = {
            processing: ['Processing', 'blue'],
            dispatched: ['Dispatched', 'blue'],
            delivered: ['Delivered', 'green'],
            confirmed: ['Confirmed', 'green'],
        };
        const [label, variant] = labelMap[nextStatus] || ['Dispatched', 'blue'];
        const store = getAdminShippingStore();
        if (orderNo) {
            store.shipments[orderNo] = { tracking_code: trackingCode, status: nextStatus, status_label: label };
            writeStore(STORAGE_KEYS.ADMIN_SHIPPING, store);

            const orders = getOrdersStore();
            const ord = orders.find((o) => o.order_number.toLowerCase() === orderNo.toLowerCase());
            if (ord) {
                ord.order_status = nextStatus;
                ord.status_label = label;
                ord.status_variant = variant;
                if (trackingCode) ord.tracking_code = trackingCode;
                const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
                ord.timeline = ord.timeline || [];
                ord.timeline.push({
                    step: label,
                    date: nowStr,
                    done: true,
                    detail: `Shipment updated (${trackingCode || 'ANG Direct'}).`,
                });
                writeStore(STORAGE_KEYS.ORDERS, orders);
            }
        }
        return { ok: true, order_number: orderNo, tracking_code: trackingCode, status: nextStatus, status_label: label, shipping: store, message: `Updated shipment ${orderNo} to ${label}.` };
    }

    return { ok: true, message: 'Saved cleanly (Static Demo).' };
}
