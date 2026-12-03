import { CANONICAL_BASE_URL, APP_ROOT_PATH } from './url.js';

function absoluteCanonical(pathname) {
    const base = CANONICAL_BASE_URL.replace(/\/+$/, '');
    let path = pathname || '/';
    if (APP_ROOT_PATH && path.startsWith(APP_ROOT_PATH)) {
        path = path.slice(APP_ROOT_PATH.length) || '/';
    }
    const cleanMap = [
        ['/index.html', '/'],
        ['/terms.html', '/terms'],
    ];
    for (const [from, to] of cleanMap) if (path === from) path = to;
    if (path.endsWith('.html')) path = path.slice(0, -5);
    return `${base}${path === '/' ? '/' : path.replace(/\/+$/, '')}`;
}

function setMeta(selector, attribute, value) {
    let element = document.head.querySelector(selector);
    if (!element) {
        element = document.createElement('meta');
        document.head.appendChild(element);
    }
    element.setAttribute(attribute, value);
}

export function initSeo() {
    const path = window.location.pathname;
    if (!document.querySelector('meta[name="robots"]')) {
        setMeta('meta[name="robots"]', 'name', 'index,follow');
    }
    if (/^\/(?:account|admin|cart|checkout|wishlist|login|register|forgot-password|reset-password|invoice|order-confirmation)(?:\/|$)/.test(path.replace(APP_ROOT_PATH, '') || '/')) {
        document.querySelector('meta[name="robots"]')?.setAttribute('content', 'noindex,nofollow');
    }

    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
        canonical = document.createElement('link');
        canonical.setAttribute('rel', 'canonical');
        document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', absoluteCanonical(path));

    setMeta('meta[property="og:url"]', 'property', 'og:url');
    document.querySelector('meta[property="og:url"]')?.setAttribute('content', absoluteCanonical(path));
}
