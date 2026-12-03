/**
 * Global Storefront & Customer Account Layout Shell
 * Injects shared topbar, navbar (with mega menu, live search, account menu),
 * footer, off-canvas drawers (mobile nav, wishlist, cart), and WhatsApp FAB
 * synchronously so every storefront/account HTML page manages these in one place.
 */
import { lucideSvg } from '../core/dom.js';
import { appUrl, assetUrl } from '../core/url.js';
import { BRAND, getGlobalCategories, getGlobalSettings } from '../core/global-data.js';

function esc(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

const MEGA_GROUPS = [
    { key: 'Office & Executive', title: 'Office & Executive' },
    { key: 'Ergonomic & Gaming', title: 'Ergonomic & Gaming' },
    { key: 'Waiting & Reception', title: 'Waiting & Reception' },
    { key: 'Conference & Training', title: 'Conference, Training & Dining' },
];

const PRIMARY_NAV_ITEMS = [
    { label: 'Executive Chairs', category: 'executive-office-chairs', href: '/chairs/executive-office-chairs' },
    { label: 'Office Chairs', category: 'staff-office-chairs', href: '/chairs/staff-office-chairs' },
    { label: 'Ergonomic Chairs', category: 'ergonomic-work-chairs', href: '/chairs/ergonomic-work-chairs' },
    { label: 'Visitor Chairs', category: 'visitor-guest-chairs', href: '/chairs/visitor-guest-chairs' },
    { label: 'Conference Chairs', category: 'conference-room-chairs', href: '/chairs/conference-room-chairs' },
    { label: 'Gaming Chairs', category: 'gaming-office-chairs', href: '/chairs/gaming-office-chairs' },
];

function renderStorefrontHeaderHtml(brandName, waPrimary, categories) {
    const params = new URLSearchParams(window.location.search);
    const curCat = (params.get('category') || '').trim();
    const curQ = (params.get('q') || '').trim();
    const fileName = (window.location.pathname.split('/').pop() || '').toLowerCase();
    const isWholesale = fileName === 'wholesale.html';

    const catOptions = categories.map((cat) => (
        `<option value="${esc(cat.slug)}"${curCat === cat.slug ? ' selected' : ''}>${esc(cat.name)}</option>`
    )).join('');

    const navLinksHtml = PRIMARY_NAV_ITEMS.map((item) => {
        const active = fileName === 'chairs.html' && curCat === item.category ? ' is-active' : '';
        return `<a href="${esc(appUrl(item.href))}" class="lnd-nav__link${active}">${esc(item.label)}</a>`;
    }).join('');

    const megaColsHtml = MEGA_GROUPS.map((grp) => {
        const items = categories.filter((c) => c.group === grp.key);
        const listHtml = items.map((c) => `
            <li>
                <a href="${esc(appUrl(`/chairs/${c.slug}`))}" class="lnd-mega-item">
                    <span class="lnd-mega-item__name">${esc(c.name)}</span>
                    <span class="lnd-mega-item__sub">${esc(c.tagline)}</span>
                </a>
            </li>`).join('');
        return `
            <div>
                <div class="lnd-mega-col__title">${esc(grp.title)}</div>
                <ul class="lnd-mega-list">${listHtml}</ul>
            </div>`;
    }).join('');

    return `
<div class="lnd-topbar">
    <div class="container lnd-topbar__inner">
        <div class="lnd-topbar__lead">
            ${lucideSvg('truck', 14)}
            <span>Quality Chairs | Retail &amp; Wholesale | Delivery Across Tamil Nadu</span>
        </div>
        <nav class="lnd-topbar__links" aria-label="Quick Support Links">
            <a href="${esc(appUrl('/track-order'))}" class="lnd-topbar__link">Track Order</a>
            <span class="lnd-topbar__sep" aria-hidden="true"></span>
            <a href="${esc(appUrl('/contact'))}" class="lnd-topbar__link">Help Center</a>
            <span class="lnd-topbar__sep" aria-hidden="true"></span>
            <a href="${esc(appUrl('/wholesale'))}" class="lnd-topbar__link">Wholesale Enquiry</a>
        </nav>
    </div>
</div>

<header class="lnd-header" data-lnd-header>
    <div class="container lnd-header__main">
        <a href="${esc(appUrl('/'))}" class="lnd-brand" aria-label="${esc(brandName)} Home">
            <img
                src="${esc(assetUrl('img/brand/logo.png'))}"
                alt="${esc(brandName)} — ${esc(BRAND.tagline)}"
                class="brand-logo-img"
                width="545"
                height="591"
            >
        </a>

        <div class="lnd-search" data-lnd-search-wrap>
            <form action="${esc(appUrl('/chairs'))}" method="GET" class="lnd-search__form" data-lnd-search-form role="search">
                <label for="lnd-search-cat" class="sr-only">Filter search by category</label>
                <select id="lnd-search-cat" name="category" class="lnd-search__cat" data-lnd-search-cat>
                    <option value="">All Categories</option>
                    ${catOptions}
                </select>
                <label for="lnd-search-input" class="sr-only">Search chairs</label>
                <input
                    id="lnd-search-input"
                    type="search"
                    name="q"
                    value="${esc(curQ)}"
                    class="lnd-search__input"
                    placeholder="Search executive, ergonomic, waiting chairs or SKU..."
                    autocomplete="off"
                    data-lnd-search-input
                >
                <button type="submit" class="btn btn--primary lnd-search__btn" aria-label="Search chairs">
                    ${lucideSvg('search', 18)}
                </button>
            </form>
            <div class="lnd-search__popover" data-lnd-search-popover aria-live="polite"></div>
        </div>

        <div class="lnd-actions">
            <div class="lnd-account" data-lnd-account>
                <button
                    type="button"
                    class="lnd-account__trigger"
                    data-lnd-account-trigger
                    aria-expanded="false"
                    aria-haspopup="menu"
                    aria-controls="lnd-account-menu"
                    aria-label="My Account"
                    title="My Account"
                >
                    ${lucideSvg('user-round', 19)}
                    <span class="lnd-account__label">My Account</span>
                </button>
                <div class="lnd-account__menu" id="lnd-account-menu" data-lnd-account-menu role="menu" aria-hidden="true">
                    <a href="${esc(appUrl('/login'))}" class="lnd-account__item" role="menuitem">Sign In</a>
                    <a href="${esc(appUrl('/register'))}" class="lnd-account__item" role="menuitem">Create Account</a>
                    <a href="${esc(appUrl('/wholesale'))}" class="lnd-account__item" role="menuitem">Wholesale RFQ Desk</a>
                    <a href="${esc(appUrl('/wishlist'))}" class="lnd-account__item" role="menuitem">Saved Chairs</a>
                    <a href="${esc(appUrl('/cart'))}" class="lnd-account__item" role="menuitem">Shopping Cart</a>
                </div>
            </div>

            <button
                type="button"
                class="lnd-action-btn"
                data-drawer-open="wishlist-drawer"
                aria-label="Open wishlist"
            >
                ${lucideSvg('heart', 20)}
                <span class="lnd-action-btn__label">Wishlist</span>
                <span class="lnd-badge lnd-badge--blue" data-wishlist-count>0</span>
            </button>

            <button
                type="button"
                class="lnd-action-btn"
                data-drawer-open="cart-drawer"
                aria-label="Open shopping cart"
            >
                ${lucideSvg('shopping-cart', 20)}
                <span class="lnd-action-btn__label">Shopping Cart</span>
                <span class="lnd-badge" data-cart-count>0</span>
            </button>

            <button
                type="button"
                class="btn btn--outline btn--icon lnd-mobile-toggle"
                data-drawer-open="mobile-nav-drawer"
                aria-label="Open navigation menu"
            >
                ${lucideSvg('menu', 20)}
            </button>
        </div>
    </div>

    <div class="lnd-nav" data-lnd-mega-wrapper>
        <div class="container lnd-nav__inner">
            <button
                type="button"
                class="lnd-mega-trigger"
                data-lnd-mega-trigger
                aria-expanded="false"
                aria-controls="lnd-mega-menu"
            >
                ${lucideSvg('menu', 16)}
                <span>All Categories</span>
                ${lucideSvg('chevron-down', 14)}
            </button>

            <nav class="lnd-nav__links" aria-label="Category Navigation">
                ${navLinksHtml}
                <a href="${esc(appUrl('/wholesale'))}" class="lnd-nav__link lnd-nav__link--wholesale${isWholesale ? ' is-active' : ''}">
                    ${lucideSvg('building-2', 14)}
                    <span>Wholesale</span>
                </a>
            </nav>
        </div>

        <div class="lnd-mega-panel" id="lnd-mega-menu" data-lnd-mega-panel aria-label="Chair Categories Mega Menu" aria-hidden="true">
            <div class="container lnd-mega-grid">
                ${megaColsHtml}
                <div class="lnd-mega-promo">
                    <div>
                        <span class="badge badge--green">Tamil Nadu Bulk Supply</span>
                        <h3 class="lnd-mega-promo__title">Need 10+ Chairs?</h3>
                        <p class="lnd-mega-promo__copy">
                            Get custom wholesale pricing from ${esc(BRAND.business_name)} for offices, colleges, clinics, and auditoriums.
                        </p>
                    </div>
                    <div class="stack-sm">
                        <a href="${esc(appUrl('/wholesale'))}" class="btn btn--primary btn--block btn--sm">Request Bulk Quote</a>
                        <a
                            href="https://wa.me/${esc(waPrimary)}?text=Hello%20LND%20Chairs%2C%20I%20need%20bulk%2Fwholesale%20pricing."
                            target="_blank"
                            rel="noopener noreferrer"
                            class="btn btn--outline btn--block btn--sm"
                        >
                            WhatsApp Desk
                        </a>
                    </div>
                </div>
            </div>
        </div>
    </div>
</header>`;
}

function renderStorefrontFooterHtml(brandName, businessEmail, address, waSecondary) {
    return `
<footer class="site-footer" id="contact-chennai">
    <div class="container">
        <div class="footer-grid">
            <div class="stack-sm">
                <a href="${esc(appUrl('/'))}" class="brand-link" aria-label="${esc(brandName)} Home">
                    <img
                        src="${esc(assetUrl('img/brand/logo.png'))}"
                        alt="${esc(brandName)} — ${esc(BRAND.tagline)}"
                        class="brand-logo-img brand-logo-img--light"
                        width="545"
                        height="591"
                    >
                </a>
                <p class="footer-meta">
                    <strong>${esc(BRAND.tagline)}</strong><br>
                    ${esc(BRAND.promise)} Direct single-seller retail &amp; wholesale workspace seating crafted for homes, offices, and institutions across Tamil Nadu.
                </p>
            </div>
            <div>
                <h2 class="footer-heading">Shop Categories</h2>
                <ul class="footer-list footer-meta">
                    <li><a href="${esc(appUrl('/chairs/executive-office-chairs'))}">Executive Office Chairs</a></li>
                    <li><a href="${esc(appUrl('/chairs/staff-office-chairs'))}">Staff Office Chairs</a></li>
                    <li><a href="${esc(appUrl('/chairs/ergonomic-work-chairs'))}">Ergonomic Work Chairs</a></li>
                    <li><a href="${esc(appUrl('/chairs/high-back-chairs'))}">High-Back Chairs</a></li>
                    <li><a href="${esc(appUrl('/chairs/customer-waiting-chairs'))}">Customer Waiting Chairs</a></li>
                    <li><a href="${esc(appUrl('/chairs/visitor-guest-chairs'))}">Visitor &amp; Guest Chairs</a></li>
                    <li>
                        <a href="${esc(appUrl('/chairs'))}" class="section-header__link" style="color: inherit;">
                            <span>View All Categories</span>
                            ${lucideSvg('arrow-right', 14)}
                        </a>
                    </li>
                </ul>
            </div>
            <div>
                <h2 class="footer-heading">Customer Support</h2>
                <ul class="footer-list footer-meta">
                    <li><a href="${esc(appUrl('/account/track-order'))}">Track Order</a></li>
                    <li><a href="#contact-chennai">Help Center</a></li>
                    <li><a href="${esc(appUrl('/account/orders'))}">Orders &amp; Returns</a></li>
                    <li><a href="${esc(appUrl('/account/dashboard'))}">My Account</a></li>
                    <li><a href="${esc(appUrl('/cart'))}">Shopping Cart</a></li>
                    <li><a href="${esc(appUrl('/wishlist'))}">Saved Wishlist</a></li>
                </ul>
            </div>
            <div>
                <h2 class="footer-heading">Company Information</h2>
                <ul class="footer-list footer-meta">
                    <li><strong>${esc(BRAND.business_name)}</strong></li>
                    <li>${esc(BRAND.director)}, Director</li>
                    <li><a href="${esc(appUrl('/chairs'))}">All Chairs Catalogue</a></li>
                    <li><a href="${esc(appUrl('/wholesale'))}">Wholesale Enquiries</a></li>
                    <li><a href="${esc(appUrl('/register'))}">Create Account</a></li>
                </ul>
            </div>
            <div>
                <h2 class="footer-heading">Contact Details</h2>
                <p class="footer-meta">
                    ${lucideSvg('map-pin', 14)}
                    <span>${esc(address)}</span>
                </p>
                <p class="footer-meta">
                    ${lucideSvg('mail', 14)}
                    <a href="mailto:${esc(businessEmail)}">${esc(businessEmail)}</a>
                </p>
                <div class="footer-action-badges">
                    <a href="tel:+919940236353" class="footer-action-pill">
                        ${lucideSvg('phone', 16)}
                        <span>${esc(BRAND.phone_primary)}</span>
                    </a>
                    <a href="https://wa.me/${esc(waSecondary)}" target="_blank" rel="noopener noreferrer" class="footer-action-pill">
                        ${lucideSvg('message-circle', 16)}
                        <span>${esc(BRAND.phone_secondary)}</span>
                    </a>
                </div>
            </div>
        </div>
        <div class="footer-bottom">
            <span>&copy; 2026 ${esc(BRAND.business_name)} (${esc(brandName)}). All rights reserved.</span>
            <span>Delivery Across Tamil Nadu &bull; ${esc(BRAND.domain)}</span>
        </div>
    </div>
</footer>`;
}

function renderStorefrontOverlaysHtml(brandName, waPrimary, waSecondary, showWaFab, categories) {
    const mobileCats = categories.map((c) => `
        <li>
            <a href="${esc(appUrl(`/chairs/${c.slug}`))}" class="mobile-cat-link">
                <span>${esc(c.name)}</span>
                ${lucideSvg('chevron-right', 16)}
            </a>
        </li>`).join('');

    const waFabHtml = showWaFab ? `
<div class="whatsapp-fab-wrap">
    <div class="whatsapp-fab-menu stack-sm" data-whatsapp-fab-menu aria-label="WhatsApp Enquiry Lines">
        <strong>Chat with ${esc(brandName)}</strong>
        <p class="form-hint">Choose retail or wholesale desk for faster support across Tamil Nadu.</p>
        <a
            href="https://wa.me/${esc(waPrimary)}?text=Hello%20LND%20Chairs%2C%20I%20need%20retail%20chair%20details."
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn--primary btn--sm btn--block"
        >
            Retail: ${esc(BRAND.phone_primary)}
        </a>
        <a
            href="https://wa.me/${esc(waSecondary)}?text=Hello%20ANG%20Enterprises%2C%20I%20need%20wholesale%20pricing."
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn--secondary btn--sm btn--block"
        >
            Wholesale: ${esc(BRAND.phone_secondary)}
        </a>
    </div>

    <button
        type="button"
        class="whatsapp-fab-btn"
        data-whatsapp-fab-toggle
        aria-expanded="false"
        aria-label="Contact ${esc(brandName)} on WhatsApp"
    >
        ${lucideSvg('message-circle', 20)}
        <span class="whatsapp-fab-btn__text">WhatsApp Us</span>
    </button>
</div>` : '';

    return `
<div class="drawer-backdrop" data-drawer-backdrop></div>

<aside class="side-drawer side-drawer--left" id="mobile-nav-drawer" aria-label="Mobile Navigation" aria-hidden="true">
    <div class="side-drawer__header">
        <h2 class="side-drawer__title">${esc(brandName)} Menu</h2>
        <button type="button" class="btn btn--ghost btn--icon" data-drawer-close aria-label="Close navigation menu">
            ${lucideSvg('x', 18)}
        </button>
    </div>
    <div class="side-drawer__body stack-md">
        <div>
            <div class="mega-menu-col__title">Welcome to ${esc(brandName)}</div>
            <ul class="mobile-cat-list">
                <li><a href="${esc(appUrl('/login'))}" class="mobile-cat-link"><span>Sign In</span>${lucideSvg('user-check', 16)}</a></li>
                <li><a href="${esc(appUrl('/register'))}" class="mobile-cat-link"><span>Create an Account</span>${lucideSvg('plus', 16)}</a></li>
                <li><a href="${esc(appUrl('/track-order'))}" class="mobile-cat-link"><span>Track Order</span>${lucideSvg('truck', 16)}</a></li>
            </ul>
        </div>
        <div>
            <div class="mega-menu-col__title">Shop by Category (${categories.length})</div>
            <ul class="mobile-cat-list">${mobileCats}</ul>
        </div>
        <div>
            <div class="mega-menu-col__title">Quick Links</div>
            <ul class="mobile-cat-list">
                <li><a href="${esc(appUrl('/chairs'))}" class="mobile-cat-link"><span>All Chairs Catalogue</span>${lucideSvg('chevron-right', 16)}</a></li>
                <li><a href="${esc(appUrl('/wholesale'))}" class="mobile-cat-link"><span>Wholesale &amp; Bulk Quotes</span>${lucideSvg('building-2', 16)}</a></li>
                <li><a href="${esc(appUrl('/cart'))}" class="mobile-cat-link"><span>Shopping Cart</span>${lucideSvg('shopping-cart', 16)}</a></li>
            </ul>
        </div>
    </div>
    <div class="side-drawer__footer stack-sm">
        <a
            href="https://wa.me/${esc(waPrimary)}?text=Hello%20LND%20Chairs%2C%20I%20have%20a%20chair%20enquiry."
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn--primary btn--block btn--sm"
        >
            WhatsApp Retail (${esc(BRAND.phone_primary)})
        </a>
        <a
            href="https://wa.me/${esc(waSecondary)}?text=Hello%20ANG%20Enterprises%2C%20I%20need%20a%20wholesale%20quote."
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn--outline btn--block btn--sm"
        >
            Wholesale Desk (${esc(BRAND.phone_secondary)})
        </a>
    </div>
</aside>

<aside class="side-drawer" id="wishlist-drawer" aria-label="Saved Wishlist" aria-hidden="true">
    <div class="side-drawer__header">
        <h2 class="side-drawer__title">Saved Wishlist (<span data-wishlist-count>0</span>)</h2>
        <button type="button" class="btn btn--ghost btn--icon" data-drawer-close aria-label="Close wishlist">
            ${lucideSvg('x', 18)}
        </button>
    </div>
    <div class="side-drawer__body" data-wishlist-drawer-body></div>
    <div class="side-drawer__footer">
        <a href="${esc(appUrl('/wishlist'))}" class="btn btn--outline btn--block">Open Full Wishlist Page</a>
    </div>
</aside>

<aside class="side-drawer" id="cart-drawer" aria-label="Shopping Cart" aria-hidden="true">
    <div class="side-drawer__header">
        <h2 class="side-drawer__title">Your Cart (<span data-cart-count>0</span>)</h2>
        <button type="button" class="btn btn--ghost btn--icon" data-drawer-close aria-label="Close cart">
            ${lucideSvg('x', 18)}
        </button>
    </div>
    <div class="side-drawer__body" data-cart-drawer-body></div>
    <div class="side-drawer__footer" data-cart-drawer-footer data-cart-url="${esc(appUrl('/cart'))}"></div>
</aside>
${waFabHtml}`;
}

let storefrontShellMounted = false;

export function mountStorefrontShell() {
    if (storefrontShellMounted) {
        return;
    }
    const headerMount = document.querySelector('[data-global-storefront-header]');
    const footerMount = document.querySelector('[data-global-storefront-footer]');
    const overlaysMount = document.querySelector('[data-global-storefront-overlays]');
    if (!headerMount && !footerMount && !overlaysMount) {
        return;
    }
    storefrontShellMounted = true;

    const settings = getGlobalSettings();
    const categories = getGlobalCategories();
    const brandName = settings.brand_name || BRAND.brand_name;
    const businessEmail = settings.business_email || BRAND.email;
    const address = settings.business_address || BRAND.address;
    const waPrimary = settings.whatsapp_primary || BRAND.whatsapp_primary;
    const waSecondary = settings.whatsapp_secondary || BRAND.whatsapp_secondary;
    const showWaFab = String(settings.show_whatsapp_fab ?? '1') !== '0';

    if (headerMount) {
        headerMount.outerHTML = renderStorefrontHeaderHtml(brandName, waPrimary, categories);
    }
    if (footerMount) {
        footerMount.outerHTML = renderStorefrontFooterHtml(brandName, businessEmail, address, waSecondary);
    }
    if (overlaysMount) {
        overlaysMount.outerHTML = renderStorefrontOverlaysHtml(brandName, waPrimary, waSecondary, showWaFab, categories);
    }
}
