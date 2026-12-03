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
import { apiRequest } from './api.js';

export { BRAND, DEMO_CUSTOMER };

export function getGlobalCategories() {
    return CATEGORIES.map((category) => ({
        ...category,
        is_active: 1,
    }));
}

export function getGlobalSettings() {
    return ADMIN_SETTINGS_DEFAULTS;
}

export async function getLiveCategories() {
    try {
        const data = await apiRequest('/api/categories');
        return Array.isArray(data.items) && data.items.length ? data.items : getGlobalCategories();
    } catch {
        return getGlobalCategories();
    }
}

export async function getAdminSession() {
    try {
        const data = await apiRequest('/api/auth/me');
        return data.admin || data.customer || null;
    } catch {
        return null;
    }
}

export function getCatalogCategories() {
    return CATEGORIES;
}

export function getCatalogProducts() {
    return RAW_PRODUCTS.map((product) => ({
        ...product,
        in_stock: Number(product.stock_qty ?? 0) > 0,
        image_url: product.image,
        variants: Array.isArray(product.variants) ? product.variants : [],
    }));
}

export function getCustomerSession() {
    return null;
}

export function getCustomerAddresses() {
    return [];
}

export function getOrdersStore() {
    return [];
}

export function getQuotationsStore() {
    return [];
}

export function getCustomProductReviews() {
    return [];
}

export function sanitizeRelativeRedirect(rawTarget, fallback = '/') {
    const raw = String(rawTarget || '').trim();
    if (!raw || raw.startsWith('//') || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) return fallback;
    try {
        const parsed = new URL(raw, window.location.href);
        return parsed.origin === window.location.origin ? parsed.pathname + parsed.search + parsed.hash : fallback;
    } catch {
        return fallback;
    }
}

export function getAdminSettings() {
    return ADMIN_SETTINGS_DEFAULTS;
}

export function getAdminStaff() {
    return ADMIN_STAFF_DEFAULTS;
}

export function getAdminPermissionsStore() {
    return null;
}

export function getAdminShippingStore() {
    return { pincodes: [] };
}

export function getAdminResourcesStore(resourceKey = '') {
    return resourceKey ? null : {};
}
