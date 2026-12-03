/**
 * Global Authentication Layout Shell
 * Injects shared topbar and footer for login, register, forgot-password, and reset-password pages.
 */
import { lucideSvg } from '../core/dom.js';
import { appUrl, assetUrl } from '../core/url.js';
import { BRAND } from '../core/global-data.js';

function esc(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function mountAuthShell() {
    const topMount = document.querySelector('[data-global-auth-topbar]');
    const footMount = document.querySelector('[data-global-auth-footer]');
    if (topMount) {
        topMount.outerHTML = `
<header class="auth-topbar">
    <div class="auth-topbar__inner">
        <a href="${esc(appUrl('/'))}" class="brand-link" aria-label="${esc(BRAND.brand_name)} Home">
            <img
                src="${esc(assetUrl('img/brand/logo.png'))}"
                alt="${esc(BRAND.brand_name)} — ${esc(BRAND.tagline)}"
                class="brand-logo-img"
                width="545"
                height="591"
            >
        </a>
        <nav class="auth-topbar__links" aria-label="Authentication Support Links">
            <a href="tel:+919940236353" class="auth-topbar__link auth-topbar__support">
                ${lucideSvg('phone', 15)}
                <span>${esc(BRAND.phone_primary)}</span>
            </a>
            <a href="${esc(appUrl('/track-order'))}" class="auth-topbar__link">
                ${lucideSvg('truck', 15)}
                <span>Track Order</span>
            </a>
            <a href="${esc(appUrl('/chairs'))}" class="btn btn--outline btn--sm">
                ${lucideSvg('arrow-left', 14)}
                <span>Back to Shop</span>
            </a>
        </nav>
    </div>
</header>`;
    }

    if (footMount) {
        footMount.outerHTML = `
<footer class="auth-foot">
    <span>&copy; 2026 ${esc(BRAND.business_name)} &mdash; ${esc(BRAND.brand_name)}. ${esc(BRAND.tagline)}</span>
    <a href="${esc(appUrl('/contact'))}">Customer Support</a>
    <a href="${esc(appUrl('/privacy-policy'))}">Privacy Policy</a>
    <a href="${esc(appUrl('/terms'))}">Terms &amp; Conditions</a>
</footer>`;
    }
}
