import { appUrl, assetUrl, APP_ROOT_PATH } from './url.js';

function cleanHtmlRoute(pathname) {
    let path = pathname || '/';
    if (APP_ROOT_PATH && path.startsWith(APP_ROOT_PATH)) path = path.slice(APP_ROOT_PATH.length) || '/';
    if (path === '/index.html' || path === '/') return '/';
    if (path.endsWith('.html')) path = path.slice(0, -5);
    return path;
}

export function normalizeGlobalLinks(root = document) {
    root.querySelectorAll('a[href]').forEach((link) => {
        const raw = link.getAttribute('href');
        if (!raw || raw.startsWith('#') || /^(?:https?:|mailto:|tel:|javascript:|data:)/i.test(raw)) return;
        try {
            const resolved = new URL(raw, window.location.href);
            if (resolved.origin !== window.location.origin) return;
            const path = cleanHtmlRoute(resolved.pathname);
            link.setAttribute('href', appUrl(path + resolved.search + resolved.hash));
        } catch {
            // Leave malformed values untouched for error visibility.
        }
    });

    root.querySelectorAll('form[action]').forEach((form) => {
        const raw = form.getAttribute('action');
        if (!raw || /^(?:https?:|javascript:|data:)/i.test(raw)) return;
        try {
            const resolved = new URL(raw, window.location.href);
            if (resolved.origin === window.location.origin) {
                form.setAttribute('action', appUrl(cleanHtmlRoute(resolved.pathname) + resolved.search));
            }
        } catch {
            // Leave malformed actions untouched for server-side validation.
        }
    });
}

export function initGlobalInteractions() {
    normalizeGlobalLinks();

    document.addEventListener('click', (event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (!target) return;

        const toggle = target.closest('[data-toggle], [aria-controls][aria-haspopup]');
        if (toggle && !toggle.hasAttribute('data-dropdown-trigger')) {
            const targetId = toggle.getAttribute('data-toggle') || toggle.getAttribute('aria-controls');
            const panel = targetId ? document.getElementById(targetId) : null;
            if (panel) {
                const open = panel.classList.toggle('is-open');
                toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
                panel.setAttribute('aria-hidden', open ? 'false' : 'true');
            }
        }

        const close = target.closest('[data-close]');
        if (close) {
            const targetId = close.getAttribute('data-close');
            if (targetId) {
                const panel = document.getElementById(targetId);
                panel?.classList.remove('is-open');
                panel?.setAttribute('aria-hidden', 'true');
            }
        }
    });
}
