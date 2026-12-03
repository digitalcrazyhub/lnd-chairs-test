/**
 * Central URL resolver for root-domain and subdirectory installations.
 * Project root is derived from this module's URL, not from the current HTML page.
 */

export const CURRENT_ENVIRONMENT = window.location.protocol === 'file:' ||
    window.location.hostname === 'localhost'
    ? 'local'
    : 'production';

const moduleRoot = new URL('../../../', import.meta.url);
export const APP_ROOT_PATH = moduleRoot.pathname.replace(/\/+$/, '') || '';
export const APP_BASE_URL = `${window.location.origin}${APP_ROOT_PATH}`;
export const ASSET_BASE_URL = `${APP_BASE_URL}/assets`;
export const API_BASE_URL = `${APP_BASE_URL}/api`;
export const CANONICAL_BASE_URL = window.location.hostname === 'lndchairs.com'
    ? 'https://lndchairs.com'
    : APP_BASE_URL;

export function appBase() {
    return APP_ROOT_PATH || '';
}

export function assetUrl(relativePath = '') {
    const clean = String(relativePath).replace(/^\/+/, '').replace(/^assets\//, '');
    return `${ASSET_BASE_URL}/${clean}`;
}

export function apiUrl(path = '') {
    const clean = String(path).replace(/^\/+/, '');
    return `${API_BASE_URL}${clean ? '/' + clean : ''}`;
}

function withAppRoot(path) {
    const clean = '/' + String(path || '').replace(/^\/+/, '');
    return `${APP_ROOT_PATH}${clean === '/' ? '/' : clean}`;
}

export function normalizeRoutePath(path = '/') {
    const str = String(path || '/').trim();
    if (/^(javascript|vbscript|data):/i.test(str)) return withAppRoot('/');
    if (/^(https?:|mailto:|tel:|#)/i.test(str)) return str;

    const [rawPath, hashPart] = str.split('#');
    const [pathnameRaw, queryRaw] = rawPath.split('?');
    let pathname = '/' + String(pathnameRaw || '').replace(/^\/+/, '').replace(/\/+$/, '');
    if (pathname.startsWith(`${APP_ROOT_PATH}/`) && APP_ROOT_PATH) {
        pathname = pathname.slice(APP_ROOT_PATH.length) || '/';
    }
    const params = new URLSearchParams(queryRaw || '');

    if (pathname.startsWith('/api/')) return `${withAppRoot(pathname)}${params.toString() ? '?' + params : ''}${hashPart ? '#' + hashPart : ''}`;

    const cleanAliases = new Map([
        ['/index.html', '/'],
        ['/terms-and-conditions', '/terms'],
        ['/terms', '/terms'],
        ['/wholesale-enquiry', '/wholesale'],
        ['/about-us', '/about'],
        ['/contact-us', '/contact'],
        ['/return-refund-policy', '/return-policy'],
    ]);
    if (cleanAliases.has(pathname)) pathname = cleanAliases.get(pathname);

    if (/^\/chairs\/([^/]+)\/([^/]+)$/.test(pathname)) {
        const match = pathname.match(/^\/chairs\/([^/]+)\/([^/]+)$/);
        params.set('category', match[1]); params.set('sub', match[2]);
        pathname = '/chairs';
    } else if (/^\/chairs\/([^/]+)$/.test(pathname)) {
        const match = pathname.match(/^\/chairs\/([^/]+)$/);
        params.set('category', match[1]); pathname = '/chairs';
    } else if (/^\/product\/([^/]+)$/.test(pathname)) {
        const match = pathname.match(/^\/product\/([^/]+)$/);
        params.set('slug', decodeURIComponent(match[1]));
        pathname = '/product';
    } else if (/^\/orders\/([^/]+)\/confirmation$/.test(pathname)) {
        const match = pathname.match(/^\/orders\/([^/]+)\/confirmation$/);
        params.set('order', decodeURIComponent(match[1])); pathname = '/order-confirmation';
    } else if (/^\/orders\/([^/]+)\/invoice$/.test(pathname)) {
        const match = pathname.match(/^\/orders\/([^/]+)\/invoice$/);
        params.set('order', decodeURIComponent(match[1])); pathname = '/invoice';
    } else if (/^\/account\/orders\/([^/]+)$/.test(pathname)) {
        const match = pathname.match(/^\/account\/orders\/([^/]+)$/);
        params.set('order', decodeURIComponent(match[1]));
        pathname = '/account/order-detail';
    } else if (/^\/account\/quotations\/([^/]+)$/.test(pathname)) {
        const match = pathname.match(/^\/account\/quotations\/([^/]+)$/);
        params.set('quote', decodeURIComponent(match[1]));
        pathname = '/account/quotation-detail';
    } else if (/^\/admin\/products\/([^/]+)\/edit$/.test(pathname)) {
        const match = pathname.match(/^\/admin\/products\/([^/]+)\/edit$/);
        params.set('id', decodeURIComponent(match[1]));
        pathname = '/admin/product-form';
    } else if (/^\/admin\/orders\/([^/]+)$/.test(pathname)) {
        const match = pathname.match(/^\/admin\/orders\/([^/]+)$/);
        params.set('order', decodeURIComponent(match[1]));
        pathname = '/admin/order-detail';
    }

    if (pathname.endsWith('.html')) {
        pathname = pathname.slice(0, -5);
    }
    const qs = params.toString();
    return `${withAppRoot(pathname)}${qs ? '?' + qs : ''}${hashPart ? '#' + hashPart : ''}`;
}

export function appUrl(path = '/') {
    return normalizeRoutePath(path);
}

export function safeRedirect(rawTarget, fallback = '/') {
    const raw = String(rawTarget || '').trim();
    if (!raw || raw.startsWith('//') || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) {
        return appUrl(fallback);
    }
    try {
        const parsed = new URL(raw, window.location.href);
        if (parsed.origin !== window.location.origin) return appUrl(fallback);
        return appUrl(parsed.pathname + parsed.search + parsed.hash);
    } catch {
        return appUrl(fallback);
    }
}
