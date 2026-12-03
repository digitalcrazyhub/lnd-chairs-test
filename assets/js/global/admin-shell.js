/**
 * Global Admin Portal Shell
 * Injects shared sidebar, mobile navigation drawer, topbar (breadcrumbs, search,
 * notifications, profile menu), confirm modal, and toast region in one place.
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

const ADMIN_NAV_GROUPS = [
    {
        id: 'overview',
        title: 'Overview',
        items: [
            { page: 'dashboard', label: 'Dashboard', href: '/admin/dashboard', icon: 'layout-dashboard' },
            { page: 'reports', label: 'Reports & Analytics', href: '/admin/reports', icon: 'bar-chart-3' },
        ],
    },
    {
        id: 'catalogue',
        title: 'Catalogue (500+ Ready)',
        items: [
            { page: 'products', label: 'Products', href: '/admin/products', icon: 'package' },
            { page: 'product-form', label: 'Add Product', href: '/admin/product-form', icon: 'plus' },
            { page: 'imports', label: 'Bulk CSV / Excel Import', href: '/admin/imports', icon: 'upload-cloud' },
            { page: 'categories', label: 'Categories', href: '/admin/categories', icon: 'layout-grid' },
            { page: 'subcategories', label: 'Subcategories', href: '/admin/subcategories', icon: 'layers' },
            { page: 'brands', label: 'Brands', href: '/admin/brands', icon: 'award' },
            { page: 'attributes', label: 'Attributes', href: '/admin/attributes', icon: 'tags' },
            { page: 'variations', label: 'Variations', href: '/admin/variations', icon: 'sliders-horizontal' },
            { page: 'inventory', label: 'Inventory', href: '/admin/inventory', icon: 'boxes' },
        ],
    },
    {
        id: 'sales',
        title: 'Sales, B2B & Fulfillment',
        items: [
            { page: 'orders', label: 'Orders', href: '/admin/orders', icon: 'shopping-bag' },
            { page: 'customers', label: 'Customers', href: '/admin/customers', icon: 'users' },
            { page: 'wholesale-enquiries', label: 'Wholesale Enquiries', href: '/admin/wholesale-enquiries', icon: 'building-2' },
            { page: 'quotations', label: 'Quotations', href: '/admin/quotations', icon: 'file-text' },
            { page: 'coupons', label: 'Coupons', href: '/admin/coupons', icon: 'ticket' },
            { page: 'payments', label: 'Payments', href: '/admin/payments', icon: 'credit-card' },
            { page: 'shipping', label: 'Shipping (Tamil Nadu)', href: '/admin/shipping', icon: 'truck' },
            { page: 'returns', label: 'Returns & Refunds', href: '/admin/returns', icon: 'rotate-ccw' },
        ],
    },
    {
        id: 'storefront',
        title: 'Storefront & System',
        items: [
            { page: 'banners', label: 'Homepage Banners', href: '/admin/banners', icon: 'image' },
            { page: 'reviews', label: 'Reviews', href: '/admin/reviews', icon: 'star' },
            { page: 'users', label: 'Admin Users & Permissions', href: '/admin/users', icon: 'shield-check' },
            { page: 'settings', label: 'Website Settings', href: '/admin/settings', icon: 'settings' },
        ],
    },
];

const ROUTE_PAGE_ALIAS = {
    'index': 'dashboard',
    'order-detail': 'orders',
    'quotation-detail': 'quotations',
};

const DEFAULT_CRUMBS = {
    dashboard: [{ label: 'Dashboard' }],
    reports: [{ label: 'Reports' }],
    products: [{ label: 'Products' }],
    'product-form': [{ label: 'Products', href: '/admin/products' }, { label: 'Product Editor' }],
    imports: [{ label: 'Bulk Import' }],
    categories: [{ label: 'Categories' }],
    subcategories: [{ label: 'Subcategories' }],
    brands: [{ label: 'Brands & Product Lines' }],
    attributes: [{ label: 'Attributes' }],
    variations: [{ label: 'Variations Matrix' }],
    inventory: [{ label: 'Inventory Management' }],
    orders: [{ label: 'Orders Management' }],
    'order-detail': [{ label: 'Orders', href: '/admin/orders' }, { label: 'LND-2026-00108' }],
    customers: [{ label: 'Customers' }],
    'wholesale-enquiries': [{ label: 'Wholesale Enquiries' }],
    quotations: [{ label: 'Quotations' }],
    'quotation-detail': [{ label: 'Quotations', href: '/admin/quotations' }, { label: 'LND-RFQ-2026-042' }],
    coupons: [{ label: 'Coupons & Discounts' }],
    payments: [{ label: 'Payments & Transactions' }],
    shipping: [{ label: 'Shipping Zones & Dispatch (Tamil Nadu)' }],
    returns: [{ label: 'Returns & Refunds' }],
    banners: [{ label: 'Homepage Banners' }],
    reviews: [{ label: 'Customer Reviews Moderation' }],
    users: [{ label: 'Admin Users' }],
    settings: [{ label: 'Website Settings' }],
};

function currentAdminPageKey() {
    const file = (window.location.pathname.split('/').pop() || 'dashboard.html').replace(/\.html$/i, '').toLowerCase();
    return ROUTE_PAGE_ALIAS[file] || file;
}

function renderSidebarInnerHtml(activePageKey, isMobile = false) {
    const groupsHtml = ADMIN_NAV_GROUPS.map((grp) => {
        const hasActive = grp.items.some((it) => it.page === activePageKey);
        const isOpen = grp.id !== 'storefront' || hasActive;
        const listId = `${isMobile ? 'mob-' : ''}nav-grp-${grp.id}`;
        const itemsHtml = grp.items.map((it) => {
            const isActive = it.page === activePageKey;
            return `
                <li>
                    <a
                        href="${esc(appUrl(it.href))}"
                        class="admin-nav-link${isActive ? ' is-active' : ''}"
                        title="${esc(it.label)}"
                        ${isActive ? 'aria-current="page"' : ''}
                    >
                        <span class="admin-nav-link__icon" aria-hidden="true">${lucideSvg(it.icon, 17)}</span>
                        <span class="admin-nav-link__label">${esc(it.label)}</span>
                    </a>
                </li>`;
        }).join('');
        return `
            <div class="admin-nav-group${isOpen ? ' is-open' : ''}" data-nav-group="${esc(grp.id)}">
                <button
                    type="button"
                    class="admin-nav-group__toggle"
                    data-nav-group-toggle="${esc(grp.id)}"
                    aria-expanded="${isOpen ? 'true' : 'false'}"
                >
                    <span class="admin-nav-group__title">${esc(grp.title)}</span>
                    <span class="admin-nav-group__chev" aria-hidden="true">${lucideSvg('chevron-down', 14)}</span>
                </button>
                <ul class="admin-nav-list" id="${esc(listId)}">${itemsHtml}</ul>
            </div>`;
    }).join('');

    return `
        <div class="admin-sidebar__brand">
            <a href="${esc(appUrl('/admin/dashboard'))}" class="brand-link" aria-label="${esc(BRAND.brand_name)} Admin Dashboard">
                <img
                    src="${esc(assetUrl('img/brand/logo.png'))}"
                    alt="${esc(BRAND.brand_name)} — ${esc(BRAND.tagline)}"
                    class="brand-logo-img brand-logo-img--light"
                    width="545"
                    height="591"
                >
            </a>
            <span class="admin-sidebar__tag">Admin</span>
        </div>
        <nav class="admin-sidebar__nav" aria-label="Admin Navigation">${groupsHtml}</nav>
        <div class="admin-sidebar__footer">
            <form action="${esc(appUrl('/admin/logout'))}" method="POST">
                <button type="submit" class="admin-nav-link admin-nav-link--logout" title="Sign Out">
                    <span class="admin-nav-link__icon" aria-hidden="true">${lucideSvg('log-out', 17)}</span>
                    <span class="admin-nav-link__label">Logout</span>
                </button>
            </form>
        </div>`;
}

function renderAdminTopbarHtml(rawFileKey, adminUser, crumbOverride = '') {
    const crumbs = DEFAULT_CRUMBS[rawFileKey] || [{ label: 'Dashboard' }];
    const effectiveCrumbs = crumbOverride
        ? [{ label: crumbs[0]?.label || 'Admin', href: crumbs[0]?.href || appUrl('/admin/dashboard') }, { label: crumbOverride }]
        : crumbs;

    const crumbHtml = [
        `<span class="admin-crumb-current">Admin</span>`,
        ...effectiveCrumbs.map((c) => `
            <span class="admin-crumb-sep" aria-hidden="true">${lucideSvg('chevron-right', 13)}</span>
            ${c.href
                ? `<a href="${esc(c.href.startsWith('/') ? appUrl(c.href) : c.href)}" class="admin-crumb-link">${esc(c.label)}</a>`
                : `<span class="admin-crumb-current">${esc(c.label)}</span>`}`),
    ].join('');

    const initials = String(adminUser.full_name || 'SD')
        .split(/\s+/)
        .map((p) => p[0] || '')
        .join('')
        .slice(0, 2)
        .toUpperCase() || 'SD';

    return `
<header class="admin-topbar">
    <div class="admin-topbar__left">
        <button
            type="button"
            class="btn btn--outline btn--icon admin-sidebar-toggle"
            data-drawer-open="admin-mobile-sidebar"
            aria-label="Open admin navigation"
        >
            ${lucideSvg('menu', 18)}
        </button>
        <button
            type="button"
            class="btn btn--outline btn--icon admin-collapse-btn"
            data-sidebar-collapse
            aria-label="Toggle sidebar rail"
            title="Collapse or expand sidebar"
        >
            ${lucideSvg('panel-left', 18)}
        </button>
        <nav class="admin-topbar__crumbs" aria-label="Breadcrumb">${crumbHtml}</nav>
    </div>

    <div class="admin-topbar__right">
        <div class="admin-quick-search">
            <span class="admin-quick-search__icon" aria-hidden="true">${lucideSvg('search', 15)}</span>
            <label for="admin-global-filter" class="sr-only">Filter current table</label>
            <input
                id="admin-global-filter"
                type="search"
                class="form-input admin-quick-search__input"
                placeholder="Quick search SKU, order, customer..."
                data-admin-table-filter
            >
        </div>

        <a href="${esc(appUrl('/'))}" class="btn btn--outline btn--sm admin-storefront-link" target="_blank" rel="noopener noreferrer" title="Open Customer Storefront">
            ${lucideSvg('external-link', 14)}
            <span class="admin-hide-sm">Storefront</span>
        </a>

        <div class="dropdown">
            <button
                type="button"
                class="btn btn--outline btn--sm admin-notif-btn"
                data-dropdown-trigger
                aria-expanded="false"
                aria-label="Notifications"
            >
                ${lucideSvg('bell', 16)}
                <span class="admin-notif-dot">2</span>
            </button>
            <div class="dropdown__menu dropdown__menu--right admin-notif-menu" role="menu">
                <div class="admin-notif-head">
                    <strong>Operational Alerts</strong>
                    <span class="badge badge--navy">2</span>
                </div>
                <div class="admin-notif-item">
                    <strong>Low Stock:</strong>
                    <span>Apex Gaming Chair (LND-GM-502-RED) has 3 units remaining.</span>
                </div>
                <div class="admin-notif-item">
                    <strong>New RFQ:</strong>
                    <span>Sri Sai Engineering College requested 120 Training Chairs.</span>
                </div>
            </div>
        </div>

        <div class="dropdown">
            <button type="button" class="admin-profile-btn" data-dropdown-trigger aria-expanded="false" aria-label="Admin profile menu">
                <span class="admin-avatar" aria-hidden="true">${esc(initials)}</span>
                <span class="admin-profile-meta admin-hide-sm">
                    <strong>${esc(adminUser.full_name || 'S. Durai')}</strong>
                    <span>Super Admin</span>
                </span>
                ${lucideSvg('chevron-down', 14)}
            </button>
            <div class="dropdown__menu dropdown__menu--right admin-profile-menu" role="menu">
                <div class="admin-profile-summary">
                    <strong>${esc(adminUser.full_name || 'S. Durai')}</strong>
                    <span class="badge badge--green">Super Admin</span>
                </div>
                <div class="dropdown__divider"></div>
                <a href="${esc(appUrl('/admin/dashboard'))}" class="dropdown__item" role="menuitem">${lucideSvg('layout-dashboard', 15)} <span>Dashboard</span></a>
                <a href="${esc(appUrl('/admin/users'))}" class="dropdown__item" role="menuitem">${lucideSvg('shield-check', 15)} <span>Admin Users &amp; Roles</span></a>
                <a href="${esc(appUrl('/admin/settings'))}" class="dropdown__item" role="menuitem">${lucideSvg('settings', 15)} <span>Website Settings</span></a>
                <div class="dropdown__divider"></div>
                <form action="${esc(appUrl('/admin/logout'))}" method="POST">
                    <button type="submit" class="dropdown__item admin-logout-item" role="menuitem">
                        ${lucideSvg('log-out', 15)}
                        <span>Sign Out</span>
                    </button>
                </form>
            </div>
        </div>
    </div>
</header>`;
}

function renderAdminChromeHtml(activePageKey) {
    return `
<aside class="side-drawer side-drawer--left admin-mobile-drawer" id="admin-mobile-sidebar" aria-label="Mobile Admin Navigation" aria-hidden="true">
    <div class="side-drawer__header">
        <span class="side-drawer__title">${esc(BRAND.brand_name)} Admin</span>
        <button type="button" class="btn btn--ghost btn--icon" data-drawer-close aria-label="Close admin menu">
            ${lucideSvg('x', 18)}
        </button>
    </div>
    <div class="side-drawer__body">
        ${renderSidebarInnerHtml(activePageKey, true)}
    </div>
</aside>

<div class="modal-backdrop" id="admin-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="admin-confirm-title" aria-hidden="true">
    <div class="modal modal--sm">
        <div class="modal__header">
            <h2 class="modal__title" id="admin-confirm-title">Confirm Action</h2>
            <button type="button" class="btn btn--ghost btn--icon" data-modal-close aria-label="Cancel action">
                ${lucideSvg('x', 18)}
            </button>
        </div>
        <div class="modal__body stack-md">
            <div class="admin-confirm-body">
                <span class="admin-confirm-icon" aria-hidden="true">${lucideSvg('alert-triangle', 20)}</span>
                <p class="text-sm" data-confirm-copy>Are you sure you want to continue with this action?</p>
            </div>
            <div class="admin-confirm-actions">
                <button type="button" class="btn btn--outline btn--sm" data-modal-close>Cancel</button>
                <button type="button" class="btn btn--danger btn--sm" data-confirm-accept>Confirm</button>
            </div>
        </div>
    </div>
</div>

<div class="admin-toast-region" data-admin-toast-region aria-live="polite" aria-atomic="true"></div>`;
}

let adminShellMounted = false;

export function mountAdminShell() {
    if (adminShellMounted) {
        return;
    }
    const sideMount = document.querySelector('[data-global-admin-sidebar]');
    const topMount = document.querySelector('[data-global-admin-topbar]');
    const chromeMount = document.querySelector('[data-global-admin-chrome]');
    if (!sideMount && !topMount && !chromeMount) {
        return;
    }
    adminShellMounted = true;

    const rawFileKey = (window.location.pathname.split('/').pop() || 'dashboard.html').replace(/\.html$/i, '').toLowerCase();
    const activePageKey = currentAdminPageKey();
    const adminUser = { full_name: BRAND.director, email: BRAND.email };

    if (sideMount) {
        sideMount.outerHTML = `<aside class="admin-sidebar" aria-label="Admin Sidebar">${renderSidebarInnerHtml(activePageKey, false)}</aside>`;
    }
    if (topMount) {
        const crumbOverride = topMount.getAttribute('data-admin-crumb-detail') || '';
        topMount.outerHTML = renderAdminTopbarHtml(rawFileKey, adminUser, crumbOverride);
    }
    if (chromeMount) {
        const backdropEl = document.querySelector('[data-drawer-backdrop]')
            ? ''
            : '<div class="drawer-backdrop" data-drawer-backdrop></div>\n';
        chromeMount.outerHTML = `${backdropEl}${renderAdminChromeHtml(activePageKey)}`;
    }
}
