/**
 * Client-side page hydration for static HTML pages:
 * - Syncs header, mobile drawer, & account auth state + logout interception
 * - Powers dynamic query-param filtering/sorting/pagination on chairs.html
 * - Hydrates product-detail.html?slug=...
 * - Hydrates checkout.html saved addresses & customer session
 * - Hydrates order-confirmation.html, invoice.html, track-order.html
 * - Hydrates account/* pages (dashboard, profile, addresses, orders, order-detail, quotations, quotation-detail, track-order)
 */
import { apiRequest, appUrl, assetUrl } from '../core/api.js';
import { formatInr } from '../core/currency.js';
import { lucideSvg } from '../core/dom.js';
import { setButtonLoading } from './ui.js';
import {
    BRAND,
    DEMO_CUSTOMER,
    getCatalogCategories,
    getCatalogProducts,
    getCustomProductReviews,
    getCustomerAddresses,
    getCustomerSession,
    getOrdersStore,
    getQuotationsStore,
    sanitizeRelativeRedirect,
} from '../core/global-data.js';

function esc(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function quoteBadgeVariant(status) {
    const s = String(status || '').toLowerCase();
    if (s === 'accepted' || s === 'approved') return 'green';
    if (s === 'rejected' || s === 'declined' || s === 'expired') return 'red';
    return 'blue';
}

function renderAddressLines(addr, includePhone = true) {
    if (!addr) return '<span class="form-hint">No address recorded.</span>';
    return `
        <strong>${esc(addr.recipient_name || '')}</strong><br>
        ${esc(addr.address_line1 || '')}<br>
        ${addr.address_line2 ? `${esc(addr.address_line2)}<br>` : ''}
        ${esc(addr.city || '')}${addr.district ? `, ${esc(addr.district)}` : ''}, ${esc(addr.state || 'Tamil Nadu')} &ndash; ${esc(addr.pincode || '')}
        ${includePhone && addr.phone ? `<br>+91 ${esc(addr.phone)}` : ''}`;
}

function renderProductCardHtml(p) {
    const badgeHtml = p.badge
        ? `<span class="badge badge--${esc(p.badge_variant || 'navy')}">${esc(p.badge)}</span>`
        : '';
    const discBadgeHtml = p.discount_percent > 0
        ? `<span class="badge badge--red-solid">-${esc(p.discount_percent)}%</span>`
        : '';
    const badgesBlock = (badgeHtml || discBadgeHtml)
        ? `<div class="product-card__badges">${badgeHtml}${discBadgeHtml}</div>`
        : '';

    const swatchesHtml = (p.swatches || []).slice(0, 5).map(
        (hex) => `<span class="swatch-dot" style="background-color: ${esc(hex)};" title="Color finish"></span>`
    ).join('');

    const stockClass = !p.in_stock ? 'is-out' : (p.stock_qty <= 5 ? 'is-low' : 'is-in');
    const mrpHtml = p.compare_at_price > p.price
        ? `<span class="product-card__mrp">${esc(formatInr(p.compare_at_price))}</span>`
        : '';
    const saveHtml = p.discount_percent > 0
        ? `<span class="product-card__save">${esc(p.discount_percent)}% off</span>`
        : '';

    return `
        <article class="product-card" data-product-slug="${esc(p.slug)}">
            <div class="product-card__media">
                <a href="${esc(p.url)}" tabindex="-1">
                    <img src="${esc(p.image)}" alt="${esc(p.name)}" class="product-card__img" width="400" height="420" loading="lazy">
                </a>
                ${badgesBlock}
                <div class="product-card__media-actions">
                    <button type="button" class="product-card__icon-btn product-card__wishlist" aria-label="Save ${esc(p.name)} to wishlist" title="Save to Wishlist" data-wishlist-toggle="${esc(p.variant_id)}">
                        ${lucideSvg('heart', 16)}
                    </button>
                    <button type="button" class="product-card__icon-btn" aria-label="Quick view ${esc(p.name)}" title="Quick View" data-quick-view="${esc(p.variant_id)}">
                        ${lucideSvg('eye', 16)}
                    </button>
                </div>
            </div>
            <div class="product-card__body">
                <div class="product-card__meta-top">
                    <span class="product-card__category">${esc(p.category)}</span>
                    <span class="product-card__rating" aria-label="Rated ${esc(Number(p.rating).toFixed(1))} out of 5">
                        ${lucideSvg('star', 13, '', true)}
                        <strong>${esc(Number(p.rating).toFixed(1))}</strong>
                        ${p.review_count > 0 ? `<span>(${esc(p.review_count)})</span>` : ''}
                    </span>
                </div>
                <h3 class="product-card__title"><a href="${esc(p.url)}">${esc(p.name)}</a></h3>
                <div class="product-card__submeta">
                    <span class="product-card__sku text-mono">SKU: ${esc(p.sku)}</span>
                    <span class="product-card__stock ${stockClass}">
                        <span class="stock-dot" aria-hidden="true"></span>
                        ${esc(p.availability_label)}
                    </span>
                </div>
                <p class="product-card__excerpt">${esc(p.description)}${p.material ? ` Material: ${esc(p.material)}.` : ''}</p>
                ${swatchesHtml ? `<div class="product-card__swatches" aria-label="Available finishes">${swatchesHtml}</div>` : ''}
                <div class="product-card__footer">
                    <div class="product-card__pricing">
                        <span class="product-card__price">${esc(formatInr(p.price))}</span>
                        ${mrpHtml}
                        ${saveHtml}
                    </div>
                    <button type="button" class="btn btn--primary btn--icon product-card__cart-btn" data-add-to-cart="${esc(p.variant_id)}" aria-label="${p.in_stock ? `Add ${esc(p.name)} to cart` : `${esc(p.name)} is out of stock`}" title="${p.in_stock ? 'Add to Cart' : 'Out of Stock'}" ${p.in_stock ? '' : 'disabled'}>
                        ${lucideSvg('shopping-cart', 17)}
                    </button>
                </div>
                <div class="product-card__actions">
                    <button type="button" class="btn btn--primary btn--sm" data-add-to-cart="${esc(p.variant_id)}" ${p.in_stock ? '' : 'disabled'}>
                        ${p.in_stock ? 'Add to Cart' : 'Out of Stock'}
                    </button>
                    <button type="button" class="btn btn--outline btn--sm product-card__qv-inline" data-quick-view="${esc(p.variant_id)}">Quick View</button>
                    <a href="${esc(p.whatsapp_url)}" target="_blank" rel="noopener noreferrer" class="btn btn--outline btn--icon btn--sm" aria-label="Enquire about ${esc(p.name)} on WhatsApp" title="WhatsApp Enquiry">
                        ${lucideSvg('message-circle', 16)}
                    </a>
                </div>
            </div>
        </article>`;
}

function syncHeaderAccountUi() {
    const customer = getCustomerSession();
    const trigger = document.querySelector('[data-lnd-account-trigger]');
    const label = trigger?.querySelector('.lnd-account__label');
    const menu = document.querySelector('[data-lnd-account-menu]');

    if (trigger && label && menu) {
        if (customer) {
            trigger.classList.add('is-authenticated');
            trigger.setAttribute('aria-label', `Account menu for ${customer.full_name}`);
            trigger.setAttribute('title', customer.full_name);
            label.textContent = customer.full_name;
            menu.innerHTML = `
                <a href="${esc(appUrl('/account/dashboard'))}" class="lnd-account__item" role="menuitem">Account Dashboard</a>
                <a href="${esc(appUrl('/account/profile'))}" class="lnd-account__item" role="menuitem">My Profile</a>
                <a href="${esc(appUrl('/account/orders'))}" class="lnd-account__item" role="menuitem">My Orders</a>
                <a href="${esc(appUrl('/account/addresses'))}" class="lnd-account__item" role="menuitem">My Addresses</a>
                <a href="${esc(appUrl('/account/quotations'))}" class="lnd-account__item" role="menuitem">B2B Quotations</a>
                <a href="${esc(appUrl('/wishlist'))}" class="lnd-account__item" role="menuitem">Saved Chairs</a>
                <a href="${esc(appUrl('/cart'))}" class="lnd-account__item" role="menuitem">Shopping Cart</a>
                <form action="/logout" method="POST" class="lnd-account__logout-form" data-static-logout-form>
                    <button type="submit" class="lnd-account__item lnd-account__item--logout" role="menuitem">Logout</button>
                </form>`;
        } else {
            trigger.classList.remove('is-authenticated');
            trigger.setAttribute('aria-label', 'My Account');
            trigger.setAttribute('title', 'My Account');
            label.textContent = 'My Account';
            menu.innerHTML = `
                <a href="${esc(appUrl('/login'))}" class="lnd-account__item" role="menuitem">Sign In</a>
                <a href="${esc(appUrl('/register'))}" class="lnd-account__item" role="menuitem">Create Account</a>
                <a href="${esc(appUrl('/wholesale'))}" class="lnd-account__item" role="menuitem">Wholesale RFQ Desk</a>
                <a href="${esc(appUrl('/wishlist'))}" class="lnd-account__item" role="menuitem">Saved Chairs</a>
                <a href="${esc(appUrl('/cart'))}" class="lnd-account__item" role="menuitem">Shopping Cart</a>`;
        }
    }

    const mobileList = document.querySelector('#mobile-nav-drawer .mobile-cat-list');
    if (mobileList) {
        if (customer) {
            mobileList.innerHTML = `
                <li><a href="${esc(appUrl('/account/dashboard'))}" class="mobile-cat-link"><span>Hi, ${esc(customer.full_name)} (Dashboard)</span>${lucideSvg('user-check', 16)}</a></li>
                <li><a href="${esc(appUrl('/account/orders'))}" class="mobile-cat-link"><span>My Orders</span>${lucideSvg('chevron-right', 16)}</a></li>
                <li><a href="${esc(appUrl('/track-order'))}" class="mobile-cat-link"><span>Track Order</span>${lucideSvg('truck', 16)}</a></li>
                <li>
                    <form action="/logout" method="POST" class="lnd-account__logout-form" data-static-logout-form>
                        <button type="submit" class="mobile-cat-link mobile-cat-link--danger" style="width:100%;border:0;background:transparent;cursor:pointer;"><span>Sign Out</span>${lucideSvg('x', 16)}</button>
                    </form>
                </li>`;
        } else {
            mobileList.innerHTML = `
                <li><a href="${esc(appUrl('/login'))}" class="mobile-cat-link"><span>Sign In</span>${lucideSvg('user-check', 16)}</a></li>
                <li><a href="${esc(appUrl('/register'))}" class="mobile-cat-link"><span>Create an Account</span>${lucideSvg('plus', 16)}</a></li>
                <li><a href="${esc(appUrl('/track-order'))}" class="mobile-cat-link"><span>Track Order</span>${lucideSvg('truck', 16)}</a></li>`;
        }
    }
}

function initGlobalAuthAndLogout() {
    syncHeaderAccountUi();

    const params = new URLSearchParams(window.location.search);
    const rawRedir = params.get('redirect');
    if (rawRedir) {
        const safeRedir = sanitizeRelativeRedirect(rawRedir, '');
        if (safeRedir) {
            document.querySelectorAll('main a[href*="login.html"], main a[href*="register.html"]').forEach((link) => {
                const rawHref = link.getAttribute('href') || '';
                try {
                    const u = new URL(rawHref, window.location.href);
                    if (!u.searchParams.has('redirect')) {
                        u.searchParams.set('redirect', safeRedir);
                        link.setAttribute('href', `${u.pathname.split('/').pop()}?${u.searchParams.toString()}`);
                    }
                } catch {
                    // Ignore malformed href
                }
            });
        }
    }

    document.addEventListener('submit', async (event) => {
        const form = event.target instanceof HTMLFormElement ? event.target : null;
        if (!form) return;
        const actionAttr = form.getAttribute('action') || '';
        const isCustomerLogout = !actionAttr.includes('admin/logout')
            && (form.hasAttribute('data-static-logout-form') || /(?:^|\/)logout(?:\.html)?$/i.test(actionAttr));
        if (isCustomerLogout) {
            event.preventDefault();
            if (form.dataset.submitting === '1') return;
            form.dataset.submitting = '1';
            const btn = form.querySelector('button[type="submit"]');
            setButtonLoading(btn, true);
            try {
                const res = await apiRequest('/logout', { method: 'POST' });
                window.location.href = appUrl(res.redirect || '/');
            } catch {
                window.location.href = appUrl('/');
            } finally {
                delete form.dataset.submitting;
                setButtonLoading(btn, false);
            }
        }
    });
}

function buildCatalogPageUrl(baseParams, overrides = {}) {
    const next = new URLSearchParams(baseParams.toString());
    Object.entries(overrides).forEach(([k, v]) => {
        if (v === null || v === undefined || v === '') next.delete(k);
        else next.set(k, String(v));
    });
    const qs = next.toString();
    const base = appUrl('/chairs');
    return qs ? `${base}${base.includes('?') ? '&' : '?'}${qs}` : base;
}

function initCatalogPage() {
    const resultsContainer = document.querySelector('[data-catalog-results]');
    const filterForms = document.querySelectorAll('[data-plp-filter-form]');
    if (!resultsContainer || filterForms.length === 0) return;

    const params = new URLSearchParams(window.location.search);
    const categorySlug = (params.get('category') || '').trim();
    const q = (params.get('q') || '').trim();
    const sort = (params.get('sort') || 'featured').trim();
    const minPrice = params.get('min_price') ? Number(params.get('min_price')) : null;
    const maxPrice = params.get('max_price') ? Number(params.get('max_price')) : null;
    const colors = params.getAll('color[]').concat(params.getAll('color')).map((s) => s.toLowerCase()).filter(Boolean);
    const materials = params.getAll('material[]').concat(params.getAll('material')).map((s) => s.toLowerCase()).filter(Boolean);
    const brands = params.getAll('brand[]').concat(params.getAll('brand')).map((s) => s.toLowerCase()).filter(Boolean);
    const availability = (params.get('availability') || 'all').trim();
    const ratingMin = params.get('rating') ? Number(params.get('rating')) : 0;
    const offerOnly = params.get('offer') === '1';
    const currentPage = Math.max(1, Number(params.get('page') || 1));
    const perPage = 9;

    const categories = getCatalogCategories();
    const activeCat = categories.find((c) => c.slug === categorySlug) || null;

    let filtered = getCatalogProducts().filter((p) => {
        if (String(p.status || 'published').toLowerCase() === 'archived') return false;
        if (categorySlug && p.category_slug !== categorySlug) return false;
        if (q) {
            const hay = `${p.name} ${p.sku} ${p.category} ${p.material} ${p.brand} ${p.description}`.toLowerCase();
            if (!hay.includes(q.toLowerCase())) return false;
        }
        if (minPrice !== null && !Number.isNaN(minPrice) && p.price < minPrice) return false;
        if (maxPrice !== null && !Number.isNaN(maxPrice) && p.price > maxPrice) return false;
        if (colors.length > 0) {
            const pColors = (p.color_names || []).map((c) => c.toLowerCase());
            if (!colors.some((c) => pColors.includes(c))) return false;
        }
        if (materials.length > 0 && !materials.includes((p.material || '').toLowerCase())) return false;
        if (brands.length > 0 && !brands.includes((p.brand || '').toLowerCase())) return false;
        if (availability === 'in_stock' && !p.in_stock) return false;
        if (ratingMin > 0 && Number(p.rating) < ratingMin) return false;
        if (offerOnly && Number(p.discount_percent) <= 0) return false;
        return true;
    });

    const sortFns = {
        featured: (a, b) => Number((b.sections || []).includes('featured')) - Number((a.sections || []).includes('featured')) || a.id - b.id,
        bestseller: (a, b) => Number((b.sections || []).includes('bestseller')) - Number((a.sections || []).includes('bestseller')) || b.review_count - a.review_count,
        newest: (a, b) => Number((b.sections || []).includes('new_arrival')) - Number((a.sections || []).includes('new_arrival')) || b.id - a.id,
        trending: (a, b) => Number((b.sections || []).includes('trending')) - Number((a.sections || []).includes('trending')) || b.rating - a.rating,
        price_asc: (a, b) => a.price - b.price,
        price_desc: (a, b) => b.price - a.price,
        rating_desc: (a, b) => b.rating - a.rating,
        discount_desc: (a, b) => b.discount_percent - a.discount_percent,
    };
    filtered.sort(sortFns[sort] || sortFns.featured);

    const totalProducts = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalProducts / perPage));
    const safePage = Math.min(currentPage, totalPages);
    const startIdx = (safePage - 1) * perPage;
    const pageItems = filtered.slice(startIdx, startIdx + perPage);

    const headingEl = document.querySelector('[data-catalog-heading]');
    const descEl = document.querySelector('[data-catalog-description]');
    const badgeEl = document.querySelector('[data-catalog-count-badge]');
    const countTextEl = document.querySelector('.catalog-count-text');

    const titleLabel = activeCat
        ? activeCat.name
        : (q ? `Search Results for "${q}"` : (offerOnly ? 'Special Value Chair Offers' : 'All LND Chairs'));
    if (headingEl) headingEl.textContent = titleLabel;
    document.title = `${titleLabel} — ${BRAND.brand_name}`;

    if (descEl) {
        descEl.textContent = activeCat
            ? `${activeCat.tagline} — available for single retail purchase and Tamil Nadu B2B wholesale supply.`
            : 'Explore executive, staff, ergonomic mesh, waiting, visitor, conference, training, cafeteria, and gaming chairs.';
    }
    if (badgeEl) {
        badgeEl.textContent = `${totalProducts} Chair${totalProducts === 1 ? '' : 's'} Found`;
    }
    if (countTextEl) {
        const sNum = totalProducts === 0 ? 0 : startIdx + 1;
        const eNum = Math.min(totalProducts, startIdx + perPage);
        countTextEl.innerHTML = `Showing <strong>${sNum}&ndash;${eNum}</strong> of <strong>${totalProducts}</strong> chairs`;
    }

    document.querySelectorAll('a[data-catalog-pill]').forEach((pill) => {
        const pSlug = pill.getAttribute('data-catalog-pill') || '';
        pill.classList.toggle('is-active', pSlug === categorySlug && !q && !offerOnly);
    });

    const sortLabels = {
        featured: 'Sort: Featured',
        bestseller: 'Best Sellers',
        newest: 'Newest Arrivals',
        trending: 'Trending Chairs',
        price_asc: 'Price: Low to High',
        price_desc: 'Price: High to Low',
        rating_desc: 'Customer Rating',
        discount_desc: 'Biggest Discount',
    };
    const sortLabelEl = document.querySelector('[data-catalog-sort-label]');
    if (sortLabelEl) sortLabelEl.textContent = sortLabels[sort] || 'Sort: Featured';
    document.querySelectorAll('[data-catalog-sort-item]').forEach((item) => {
        const key = item.getAttribute('data-catalog-sort-item');
        item.classList.toggle('is-selected', key === sort);
        item.setAttribute('href', buildCatalogPageUrl(params, { sort: key, page: 1 }));
    });

    filterForms.forEach((form) => {
        const setVal = (name, val) => {
            const el = form.elements.namedItem(name);
            if (el && 'value' in el) el.value = val ?? '';
        };
        setVal('q', q);
        setVal('category', categorySlug);
        setVal('sort', sort);
        setVal('min_price', params.get('min_price') || '');
        setVal('max_price', params.get('max_price') || '');
        form.querySelectorAll('input[name="color[]"]').forEach((cb) => {
            cb.checked = colors.includes(cb.value.toLowerCase());
        });
        form.querySelectorAll('input[name="material[]"]').forEach((cb) => {
            cb.checked = materials.includes(cb.value.toLowerCase());
        });
        form.querySelectorAll('input[name="brand[]"]').forEach((cb) => {
            cb.checked = brands.includes(cb.value.toLowerCase());
        });
        form.querySelectorAll('input[name="availability"]').forEach((r) => {
            r.checked = r.value === availability;
        });
        form.querySelectorAll('input[name="rating"]').forEach((r) => {
            r.checked = r.value === (params.get('rating') || '');
        });
        const offerCb = form.elements.namedItem('offer');
        if (offerCb && 'checked' in offerCb) offerCb.checked = offerOnly;
    });

    if (pageItems.length === 0) {
        resultsContainer.className = '';
        resultsContainer.innerHTML = `
            <div class="panel empty-state">
                <h3 class="empty-state__title">No matching chairs found</h3>
                <p class="empty-state__text">Try clearing one or more filters (price, colour, material, or rating) to view all available chairs.</p>
                <a href="chairs.html" class="btn btn--primary">Show All Chairs</a>
            </div>`;
    } else {
        resultsContainer.classList.add('catalog-results');
        if (!resultsContainer.classList.contains('catalog-results--list')) {
            resultsContainer.classList.add('catalog-results--grid');
        }
        resultsContainer.innerHTML = pageItems.map(renderProductCardHtml).join('');
    }

    // Dynamic pagination
    const pagNav = document.querySelector('[data-catalog-pagination]');
    if (pagNav) {
        if (totalPages <= 1) {
            pagNav.classList.add('is-hidden');
            pagNav.innerHTML = '';
        } else {
            pagNav.classList.remove('is-hidden');
            const prevUrl = buildCatalogPageUrl(params, { page: Math.max(1, safePage - 1) });
            const nextUrl = buildCatalogPageUrl(params, { page: Math.min(totalPages, safePage + 1) });
            const pageLis = [];
            for (let pNum = 1; pNum <= totalPages; pNum++) {
                pageLis.push(`
                    <li>
                        <a href="${esc(buildCatalogPageUrl(params, { page: pNum }))}" class="pagination__link${pNum === safePage ? ' is-active' : ''}" ${pNum === safePage ? 'aria-current="page"' : ''}>${pNum}</a>
                    </li>`);
            }
            pagNav.innerHTML = `
                <ul class="pagination__list">
                    <li>
                        <a href="${esc(prevUrl)}" class="pagination__link${safePage <= 1 ? ' is-disabled' : ''}" ${safePage <= 1 ? 'aria-disabled="true" tabindex="-1"' : 'rel="prev"'}>
                            ${lucideSvg('chevron-left', 15)} <span>Prev</span>
                        </a>
                    </li>
                    ${pageLis.join('')}
                    <li>
                        <a href="${esc(nextUrl)}" class="pagination__link${safePage >= totalPages ? ' is-disabled' : ''}" ${safePage >= totalPages ? 'aria-disabled="true" tabindex="-1"' : 'rel="next"'}>
                            <span>Next</span> ${lucideSvg('chevron-right', 15)}
                        </a>
                    </li>
                </ul>`;
        }
    }

    const hInput = document.querySelector('[data-lnd-search-input]');
    const hCat = document.querySelector('[data-lnd-search-cat]');
    if (hInput && q) hInput.value = q;
    if (hCat && categorySlug) hCat.value = categorySlug;
}

function initPdpPage() {
    const root = document.querySelector('[data-pdp-root]');
    if (!root) return;

    const params = new URLSearchParams(window.location.search);
    const slug = (params.get('slug') || '').trim();
    const products = getCatalogProducts();
    const product = products.find((p) => p.slug === slug) || products[1] || products[0];
    if (!product) return;

    const variants = product.variants || [];
    const defVar = variants[0] || {
        variant_id: product.variant_id,
        sku: product.sku,
        color_name: 'Standard',
        color_hex: '#061A3A',
        model_name: 'Standard',
        price: product.price,
        compare_at_price: product.compare_at_price,
        discount_percent: product.discount_percent,
        stock_qty: product.stock_qty,
        in_stock: product.in_stock,
        image_url: product.image,
    };

    document.title = `${product.name} — ${BRAND.brand_name}`;

    const catCrumb = document.querySelector('[data-pdp-cat-crumb]');
    const nameCrumb = document.querySelector('[data-pdp-name-crumb]');
    if (catCrumb) {
        catCrumb.textContent = product.category;
        catCrumb.setAttribute('href', appUrl(`/chairs/${product.category_slug}`));
    }
    if (nameCrumb) nameCrumb.textContent = product.name;

    const mainImg = root.querySelector('[data-pdp-main-img]');
    const thumbsWrap = root.querySelector('.pdp-gallery__thumbs');
    if (mainImg) {
        mainImg.src = product.image;
        mainImg.alt = product.name;
    }
    if (thumbsWrap && product.images) {
        thumbsWrap.innerHTML = product.images.map((img, idx) => `
            <button type="button" class="pdp-thumb${idx === 0 ? ' is-active' : ''}" data-pdp-thumb data-thumb-src="${esc(img.src)}" data-thumb-alt="${esc(img.alt)}" aria-label="View ${esc(img.label)}" aria-pressed="${idx === 0 ? 'true' : 'false'}">
                <img src="${esc(img.src)}" alt="${esc(img.alt)}" width="76" height="80">
                <span>${esc(img.label)}</span>
            </button>`).join('');
    }

    const setText = (sel, txt) => {
        const el = root.querySelector(sel);
        if (el) el.textContent = txt;
    };
    setText('[data-pdp-cat-badge]', product.category);
    setText('[data-pdp-brand-badge]', product.brand || 'LND Chairs');
    setText('[data-pdp-title]', product.name);
    setText('[data-pdp-sku]', defVar.sku);
    setText('[data-pdp-rating-val]', Number(product.rating).toFixed(1));
    setText('[data-pdp-price]', formatInr(defVar.price));
    setText('[data-pdp-selected-label]', `${defVar.color_name} — ${defVar.model_name}`);

    const stockBadge = root.querySelector('[data-pdp-stock-badge]');
    if (stockBadge) {
        stockBadge.className = `badge ${defVar.in_stock ? 'badge--green' : 'badge--red'}`;
        stockBadge.textContent = defVar.in_stock ? `In Stock (${defVar.stock_qty} units ready)` : 'Out of Stock';
    }

    const mrpEl = root.querySelector('[data-pdp-mrp]');
    if (mrpEl) {
        mrpEl.textContent = formatInr(defVar.compare_at_price);
        mrpEl.style.display = defVar.compare_at_price > defVar.price ? '' : 'none';
    }
    const discEl = root.querySelector('[data-pdp-discount]');
    if (discEl) {
        discEl.textContent = `Save ${defVar.discount_percent}%`;
        discEl.style.display = defVar.discount_percent > 0 ? '' : 'none';
    }

    const varGrid = root.querySelector('.pdp-variant-grid');
    if (varGrid) {
        varGrid.innerHTML = variants.map((v, idx) => `
            <button type="button" class="pdp-variant-btn${idx === 0 ? ' is-selected' : ''}" data-pdp-variant-btn data-variant-id="${esc(v.variant_id)}" aria-pressed="${idx === 0 ? 'true' : 'false'}">
                <span class="swatch-dot" style="background-color: ${esc(v.color_hex)};"></span>
                <span>${esc(v.color_name)} &bull; ${esc(v.model_name)}</span>
            </button>`).join('');
    }

    const addBtn = root.querySelector('[data-pdp-add-btn]');
    const buyBtn = root.querySelector('[data-pdp-buy-now]');
    const wishBtn = root.querySelector('[data-pdp-wish-btn]');
    const waBtn = root.querySelector('[data-pdp-whatsapp-btn]');
    const qtyInput = root.querySelector('[data-pdp-qty-input]');
    if (qtyInput) qtyInput.max = String(Math.max(1, defVar.stock_qty || 1));
    if (addBtn) {
        addBtn.setAttribute('data-add-to-cart', String(defVar.variant_id));
        addBtn.disabled = !defVar.in_stock;
        addBtn.innerHTML = `${lucideSvg('shopping-cart', 18)} <span>${defVar.in_stock ? 'Add to Cart' : 'Out of Stock'}</span>`;
    }
    if (buyBtn) {
        buyBtn.setAttribute('data-pdp-buy-now', String(defVar.variant_id));
        buyBtn.disabled = !defVar.in_stock;
    }
    if (wishBtn) wishBtn.setAttribute('data-wishlist-toggle', String(defVar.variant_id));
    if (waBtn) waBtn.setAttribute('href', product.whatsapp_url);

    const payBox = root.querySelector('[data-pdp-payment-eligibility]');
    if (payBox) {
        const methods = Array.isArray(product.allowed_payment_methods) ? product.allowed_payment_methods : ['razorpay', 'cod'];
        const labels = [];
        if (methods.includes('razorpay')) labels.push('Online via Razorpay');
        if (methods.includes('cod')) labels.push('Cash on Delivery (COD)');
        const span = payBox.querySelector('span');
        if (span) span.textContent = labels.join(' • ') || 'Contact ANG Enterprises for payment terms';
    }

    setText('[data-pdp-description]', product.description);
    const specsBody = root.querySelector('[data-pdp-specs-body]');
    if (specsBody) {
        const rows = [];
        if (product.material) rows.push(`<tr><th>Primary Material</th><td>${esc(product.material)}</td></tr>`);
        Object.entries(product.specs || {}).forEach(([k, v]) => {
            rows.push(`<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`);
        });
        specsBody.innerHTML = rows.join('');
    }

    const wd = product.warranty_details || {};
    setText('[data-pdp-warranty-badge]', `${wd.months || 24} Months Warranty`);
    setText('[data-pdp-warranty-summary]', wd.summary || product.warranty || 'Standard Warranty');
    setText('[data-pdp-warranty-coverage]', wd.coverage || '');
    setText('[data-pdp-warranty-care]', wd.care || '');

    const renderReviews = () => {
        const allReviews = [...getCustomProductReviews(product.slug), ...(product.reviews || [])];
        const revGrid = root.querySelector('[data-pdp-reviews-grid]');
        const revSummary = root.querySelector('[data-pdp-reviews-summary]');
        const revCountLink = root.querySelector('[data-pdp-review-count]');
        const totalCount = Math.max(allReviews.length, Number(product.review_count || 0) + getCustomProductReviews(product.slug).length);
        if (revCountLink) revCountLink.textContent = `(${totalCount} reviews)`;
        if (revSummary) {
            revSummary.innerHTML = `Average rating <strong>${esc(Number(product.rating).toFixed(1))} / 5.0</strong> across ${esc(totalCount)} verified customer reviews.`;
        }
        if (revGrid) {
            revGrid.innerHTML = allReviews.map((rev) => `
                <article class="testimonial-card">
                    <div class="stack-sm">
                        <div class="component-demo-row">
                            <span class="badge badge--green" aria-label="${esc(rev.rating)} out of 5 stars">${lucideSvg('star', 12, '', true)} <span>${esc(rev.rating)}.0</span></span>
                            <span class="text-muted">${esc(rev.date)}</span>
                        </div>
                        <h3>${esc(rev.title || 'Verified Review')}</h3>
                        <p class="testimonial-card__quote">${esc(rev.comment)}</p>
                    </div>
                    <div class="text-muted"><strong>${esc(rev.author)}</strong> &bull; ${esc(rev.city || 'Tamil Nadu')}</div>
                </article>`).join('');
        }
    };
    renderReviews();
    if (window.__lndPdpReviewsListener) {
        document.removeEventListener('lnd:reviews-updated', window.__lndPdpReviewsListener);
    }
    window.__lndPdpReviewsListener = renderReviews;
    document.addEventListener('lnd:reviews-updated', renderReviews);

    const relatedGrid = root.querySelector('[data-pdp-related-grid]');
    const relatedLink = root.querySelector('[data-pdp-related-link]');
    if (relatedLink) relatedLink.setAttribute('href', appUrl(`/chairs/${product.category_slug}`));
    if (relatedGrid) {
        const related = products.filter((p) => p.slug !== product.slug).slice(0, 4);
        relatedGrid.innerHTML = related.map(renderProductCardHtml).join('');
    }

    const revForm = document.querySelector('[data-pdp-review-form]');
    if (revForm) revForm.setAttribute('action', `/api/products/${product.slug}/reviews`);
    const jsonEl = document.getElementById('lnd-pdp-data');
    if (jsonEl) {
        jsonEl.textContent = JSON.stringify({
            id: product.id,
            name: product.name,
            whatsapp_base: product.whatsapp_base,
            variants,
        });
    }
}

function hydrateCheckoutConfig() {
    const configEl = document.getElementById('lnd-checkout-config');
    const root = document.querySelector('[data-checkout-root]');
    if (!configEl || !root) return;

    const customer = getCustomerSession();
    const addresses = getCustomerAddresses();
    let cfg = {};
    try {
        cfg = JSON.parse(configEl.textContent || '{}');
    } catch {
        cfg = {};
    }

    if (customer) {
        cfg.is_logged_in = true;
        cfg.profile = {
            full_name: customer.full_name,
            phone: customer.phone,
            email: customer.email,
            company_name: customer.company_name || '',
            gstin: customer.gstin || '',
        };
        cfg.addresses = addresses;
        configEl.textContent = JSON.stringify(cfg);

        const modeInput = root.querySelector('[data-customer-mode-input]');
        if (modeInput) modeInput.value = 'registered';
        const authSlot = root.querySelector('[data-checkout-auth-slot]');
        if (authSlot) {
            authSlot.innerHTML = `<span class="badge badge--green">Signed in: ${esc(customer.full_name)}</span>`;
        }

        const savedWrap = root.querySelector('[data-checkout-saved-addresses]');
        if (savedWrap && addresses.length > 0) {
            const defAddr = addresses.find((a) => a.is_default_shipping) || addresses[0];
            savedWrap.classList.remove('is-hidden');
            savedWrap.innerHTML = `
                <span class="form-label">Choose a Saved Tamil Nadu Address</span>
                ${addresses.map((addr) => `
                    <label class="choice-card">
                        <input type="radio" name="saved_address_id" value="${esc(addr.id)}" ${defAddr && Number(defAddr.id) === Number(addr.id) ? 'checked' : ''} data-saved-address-pick>
                        <span class="choice-card__content">
                            <span class="summary-line">
                                <strong>${esc(addr.label)} &bull; ${esc(addr.recipient_name)}</strong>
                                <button type="button" class="btn btn--ghost btn--sm" data-edit-saved-address="${esc(addr.id)}">Edit</button>
                            </span>
                            <span class="form-hint" data-addr-card-summary="${esc(addr.id)}">${esc(addr.address_line1)}, ${esc(addr.city)}, ${esc(addr.district)} - ${esc(addr.pincode)}<br>Phone: +91 ${esc(addr.phone)}</span>
                        </span>
                    </label>
                `).join('')}
                <label class="choice-card">
                    <input type="radio" name="saved_address_id" value="" data-saved-address-pick>
                    <span class="choice-card__content">
                        <strong>Use a New Delivery Address Below</strong><br>
                        <span class="form-hint">Enter a different Chennai or Tamil Nadu delivery location.</span>
                    </span>
                </label>`;
        }

        const form = root.querySelector('[data-checkout-form]');
        if (form) {
            const setVal = (n, v) => {
                const el = form.elements.namedItem(n);
                if (el && 'value' in el && (!el.value || el.name === 'ship_pincode')) el.value = v || el.value || '';
            };
            setVal('customer_name', customer.full_name);
            setVal('customer_phone', customer.phone);
            setVal('customer_email', customer.email);
            if (customer.company_name) setVal('company_name', customer.company_name);
            if (customer.gstin) setVal('buyer_gstin', customer.gstin);

            const defAddr = addresses.find((a) => a.is_default_shipping) || addresses[0];
            if (defAddr) {
                setVal('ship_name', defAddr.recipient_name);
                setVal('ship_phone', defAddr.phone);
                setVal('ship_line1', defAddr.address_line1);
                setVal('ship_line2', defAddr.address_line2);
                setVal('ship_city', defAddr.city);
                setVal('ship_district', defAddr.district);
                setVal('ship_pincode', defAddr.pincode);
            }
        }
    }
}

function findOrderByQuery() {
    const params = new URLSearchParams(window.location.search);
    const num = (params.get('order') || '').trim();
    const orders = getOrdersStore();
    return orders.find((o) => o.order_number.toLowerCase() === num.toLowerCase()) || orders[0];
}

function initOrderConfirmationAndInvoice() {
    const confRoot = document.querySelector('[data-order-confirmation-root]');
    if (confRoot) {
        const order = findOrderByQuery();
        if (!order) return;
        const set = (sel, val) => {
            const el = confRoot.querySelector(sel) || document.querySelector(sel);
            if (el) el.textContent = val;
        };
        set('[data-conf-number]', order.order_number);
        set('[data-conf-placed]', order.placed_at);
        const statusEl = confRoot.querySelector('[data-conf-status]') || document.querySelector('[data-conf-status]');
        if (statusEl) {
            statusEl.textContent = order.status_label || order.order_status;
            statusEl.className = `badge badge--${order.status_variant || 'blue'}`;
        }
        set('[data-conf-subtotal]', formatInr(order.subtotal));
        set('[data-conf-shipping]', order.shipping === 0 ? 'Free' : formatInr(order.shipping));
        set('[data-conf-tax]', formatInr(order.tax_included));
        set('[data-conf-total]', formatInr(order.total));
        set('[data-conf-pay-method]', String(order.payment_method_label || order.payment_method).toUpperCase());
        set('[data-conf-pay-status]', order.payment_status_label || order.payment_status);

        const billEl = confRoot.querySelector('[data-conf-billing]');
        if (billEl) {
            const b = order.billing_address || order.shipping_address || {};
            billEl.innerHTML = `${order.company_name ? `Company: ${esc(order.company_name)}<br>` : ''}${order.buyer_gstin ? `GSTIN: <span class="text-mono">${esc(order.buyer_gstin)}</span><br>` : ''}Billing: ${esc(b.city || '')} &ndash; ${esc(b.pincode || '')}`;
        }

        const invBtn = confRoot.querySelector('[data-conf-invoice-btn]') || document.querySelector('[data-conf-invoice-btn]');
        const trkBtn = confRoot.querySelector('[data-conf-track-btn]') || document.querySelector('[data-conf-track-btn]');
        if (invBtn) invBtn.setAttribute('href', appUrl(`/orders/${order.order_number}/invoice`));
        if (trkBtn) trkBtn.setAttribute('href', appUrl(`/track-order?order=${encodeURIComponent(order.order_number)}`));

        const shipBox = confRoot.querySelector('[data-conf-ship-address]');
        if (shipBox) shipBox.innerHTML = renderAddressLines(order.shipping_address);

        const tbody = confRoot.querySelector('[data-conf-items-body]');
        if (tbody) {
            tbody.innerHTML = (order.items || []).map((it) => `
                <tr>
                    <td><strong>${esc(it.name)}</strong></td>
                    <td>${esc(it.variant)}</td>
                    <td class="text-mono">${esc(it.sku)}</td>
                    <td>${esc(it.qty)}</td>
                    <td>${esc(formatInr(it.unit_price))}</td>
                    <td><strong>${esc(formatInr(it.line_total))}</strong></td>
                </tr>`).join('');
        }
        const cancelForm = confRoot.querySelector('[data-conf-cancel-form]');
        if (cancelForm) {
            cancelForm.classList.toggle('is-hidden', !order.can_cancel || order.order_status === 'cancelled');
            cancelForm.setAttribute('action', `/orders/${order.order_number}/cancel`);
            cancelForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                if (cancelForm.dataset.submitting === '1') return;
                cancelForm.dataset.submitting = '1';
                const btn = cancelForm.querySelector('button[type="submit"]');
                const fb = confRoot.querySelector('[data-order-action-feedback]');
                setButtonLoading(btn, true);
                try {
                    const res = await apiRequest(`/orders/${order.order_number}/cancel`, { method: 'POST' });
                    if (statusEl) {
                        statusEl.textContent = 'Cancelled';
                        statusEl.className = 'badge badge--red';
                    }
                    cancelForm.classList.add('is-hidden');
                    if (fb) fb.innerHTML = `<div class="alert alert--success" role="status">${esc(res.message)}</div>`;
                } catch (err) {
                    if (fb) fb.innerHTML = `<div class="alert alert--error" role="alert">${esc(err.message)}</div>`;
                } finally {
                    delete cancelForm.dataset.submitting;
                    setButtonLoading(btn, false);
                }
            });
        }
    }

    const invRoot = document.querySelector('[data-invoice-root]');
    if (invRoot) {
        const order = findOrderByQuery();
        if (!order) return;
        const set = (sel, val) => {
            const el = invRoot.querySelector(sel);
            if (el) el.textContent = val;
        };
        set('[data-inv-number]', order.order_number);
        set('[data-inv-date]', String(order.created_at || order.placed_at).slice(0, 10));
        set('[data-inv-payment]', `${String(order.payment_method_label || order.payment_method).toUpperCase()} (${order.payment_status_label || order.payment_status})`);

        const billedEl = invRoot.querySelector('[data-inv-billed]');
        if (billedEl) {
            const b = order.billing_address || order.shipping_address || {};
            billedEl.innerHTML = `
                <strong>${esc(order.company_name || b.recipient_name || order.customer_name || 'Customer')}</strong><br>
                ${order.buyer_gstin ? `Buyer GSTIN: <strong class="text-mono">${esc(order.buyer_gstin)}</strong><br>` : ''}
                ${esc(b.address_line1 || '')}<br>
                ${esc(b.city || '')}, ${esc(b.state || 'Tamil Nadu')} &ndash; ${esc(b.pincode || '')}<br>
                ${order.customer_email ? `Email: ${esc(order.customer_email)} &bull; ` : ''}+91 ${esc(b.phone || order.customer_phone || '')}`;
        }
        const shippedEl = invRoot.querySelector('[data-inv-shipped]');
        if (shippedEl) shippedEl.innerHTML = renderAddressLines(order.shipping_address, false);

        set('[data-inv-subtotal]', formatInr(order.subtotal, true));
        set('[data-inv-shipping]', formatInr(order.shipping, true));
        const halfTax = Math.round((Number(order.tax_included || 0) / 2) * 100) / 100;
        set('[data-inv-cgst]', formatInr(halfTax, true));
        set('[data-inv-sgst]', formatInr(Number(order.tax_included || 0) - halfTax, true));
        set('[data-inv-total]', formatInr(order.total, true));
        const backBtn = invRoot.querySelector('[data-inv-back-btn]');
        if (backBtn) backBtn.setAttribute('href', appUrl(`/orders/${order.order_number}/confirmation`));
        const tbody = invRoot.querySelector('[data-inv-items-body]');
        if (tbody) {
            tbody.innerHTML = (order.items || []).map((it) => `
                <tr>
                    <td><strong>${esc(it.name)}</strong><br><span class="form-hint">${esc(it.variant)}</span></td>
                    <td class="text-mono">${esc(it.hsn || '94013000')}</td>
                    <td class="text-mono">${esc(it.sku)}</td>
                    <td>${esc(it.qty)}</td>
                    <td>${esc(formatInr(it.unit_price, true))}</td>
                    <td>${esc(formatInr(it.tax_amount || 0, true))} (${esc(it.gst_rate || '18')}%)</td>
                    <td><strong>${esc(formatInr(it.line_total, true))}</strong></td>
                </tr>`).join('');
        }
    }
}

function initTrackOrderPage() {
    const trackRoot = document.querySelector('[data-track-order-root]');
    if (!trackRoot) return;

    const params = new URLSearchParams(window.location.search);
    const orderParam = (params.get('order') || '').trim();
    const contactParam = (params.get('contact') || '').trim();
    const orderInput = trackRoot.querySelector('#public-track-order, #track-order-input');
    const contactInput = trackRoot.querySelector('#public-track-contact');
    if (orderInput && orderParam) orderInput.value = orderParam;
    if (contactInput && contactParam) contactInput.value = contactParam;

    const resultBox = trackRoot.querySelector('[data-track-result-box]');
    if (!resultBox) return;

    const orders = getOrdersStore();
    const targetNo = orderParam || (orderInput ? orderInput.value.trim() : '');
    if (!targetNo) return;

    const match = orders.find((o) => o.order_number.toLowerCase() === targetNo.toLowerCase());
    if (!match) {
        resultBox.innerHTML = `<div class="alert alert--error" role="alert">No order found matching "${esc(targetNo)}". Try LND-2026-00108 or LND-2026-00094.</div>`;
        return;
    }

    const ship = match.shipping_address || {};
    resultBox.innerHTML = `
        <div class="panel stack-md">
            <div class="plp-header-row">
                <div>
                    <span class="form-hint">Verified Order Reference</span>
                    <h2 class="text-mono">${esc(match.order_number)}</h2>
                    <p class="text-muted mb-0">
                        Destination: <strong>${esc(ship.city)}, ${esc(ship.district)}</strong> &bull;
                        Items: <strong>${(match.items || []).reduce((s, i) => s + Number(i.qty || 0), 0)}</strong> &bull;
                        Payment: <strong>${esc(match.payment_status_label || match.payment_status)}</strong>
                    </p>
                </div>
                <span class="badge badge--${esc(match.status_variant || 'blue')}">${esc(match.status_label || match.order_status)}</span>
            </div>
            <div class="grid-3">
                <div class="panel"><span class="form-hint">Carrier</span><div><strong>${esc(match.courier)}</strong></div></div>
                <div class="panel"><span class="form-hint">Dispatch / AWB Ref</span><div class="text-mono"><strong>${esc(match.tracking_code)}</strong></div></div>
                <div class="panel"><span class="form-hint">Placed Date</span><div><strong>${esc(match.placed_at)}</strong></div></div>
            </div>
            <h3>Status Timeline</h3>
            <ol class="tracking-timeline">
                ${(match.timeline || []).map((ev) => `
                    <li class="tracking-step${ev.done ? ' is-done' : ''}">
                        <div class="tracking-step__dot" aria-hidden="true"></div>
                        <div class="tracking-step__content">
                            <div class="tracking-step__head"><strong>${esc(ev.step)}</strong><span class="form-hint">${esc(ev.date)}</span></div>
                            <p class="text-muted mb-0">${esc(ev.detail)}</p>
                        </div>
                    </li>`).join('')}
            </ol>
        </div>`;
}

function initAccountPages() {
    // Dashboard hydration
    const dashRoot = document.querySelector('[data-account-dashboard-root]');
    if (dashRoot) {
        const cust = getCustomerSession() || DEMO_CUSTOMER;
        const orders = getOrdersStore();
        const addrs = getCustomerAddresses();
        const welcomeEl = dashRoot.querySelector('[data-acc-dash-welcome]');
        const ordCountEl = dashRoot.querySelector('[data-acc-dash-orders-count]');
        const addrCountEl = dashRoot.querySelector('[data-acc-dash-addresses-count]');
        const ordBody = dashRoot.querySelector('[data-acc-dash-orders-body]');
        const defAddrEl = dashRoot.querySelector('[data-acc-dash-default-addr]');

        if (welcomeEl) welcomeEl.textContent = `Welcome Back, ${cust.full_name}`;
        if (ordCountEl) ordCountEl.textContent = String(orders.length);
        if (addrCountEl) addrCountEl.textContent = String(addrs.length);
        if (ordBody) {
            ordBody.innerHTML = orders.slice(0, 5).map((o) => `
                <tr>
                    <td class="text-mono">${esc(o.order_number)}</td>
                    <td>${esc(o.placed_at)}</td>
                    <td>${esc(o.payment_method_label || o.payment_method)}</td>
                    <td><span class="badge badge--${esc(o.status_variant || 'blue')}">${esc(o.status_label || o.order_status)}</span></td>
                    <td><strong>${esc(formatInr(o.total))}</strong></td>
                    <td><a href="${esc(appUrl(`/account/orders/${encodeURIComponent(o.order_number)}`))}" class="text-link">Details</a></td>
                </tr>`).join('');
        }
        if (defAddrEl) {
            const defAddr = addrs.find((a) => a.is_default_shipping) || addrs[0];
            if (defAddr) {
                defAddrEl.innerHTML = `
                    <strong>${esc(defAddr.recipient_name)}</strong> (${esc(defAddr.label)})<br>
                    ${esc(defAddr.address_line1)}${defAddr.address_line2 ? `, ${esc(defAddr.address_line2)}` : ''}<br>
                    ${esc(defAddr.city)}, ${esc(defAddr.state || 'Tamil Nadu')} &ndash; ${esc(defAddr.pincode)}<br>
                    Phone: +91 ${esc(defAddr.phone)}`;
            }
        }
    }

    // Profile page prefill & header refresh after save
    const profForm = document.querySelector('form[action*="account/profile"], form[data-account-profile-form]');
    if (profForm) {
        const cust = getCustomerSession() || DEMO_CUSTOMER;
        ['full_name', 'phone', 'email', 'customer_type', 'company_name', 'gstin'].forEach((k) => {
            const el = profForm.elements.namedItem(k);
            if (el && 'value' in el) el.value = cust[k] || '';
        });
        profForm.addEventListener('submit', () => {
            setTimeout(syncHeaderAccountUi, 120);
        });
        document.addEventListener('lnd:profile-updated', syncHeaderAccountUi);
    }

    // Addresses page hydration & delete/default handlers
    const addrGrid = document.querySelector('[data-account-addresses-grid]');
    if (addrGrid) {
        const renderAddresses = () => {
            const addrs = getCustomerAddresses();
            if (addrs.length === 0) {
                addrGrid.innerHTML = `<div class="panel empty-state"><h3 class="empty-state__title">No saved delivery addresses yet</h3><p class="empty-state__text">Add a Tamil Nadu address for faster checkout.</p></div>`;
                return;
            }
            addrGrid.innerHTML = addrs.map((addr) => {
                const payload = JSON.stringify({
                    id: addr.id,
                    update_url: `/account/addresses/${addr.id}/update`,
                    label: addr.label,
                    recipient_name: addr.recipient_name,
                    phone: addr.phone,
                    address_line1: addr.address_line1,
                    address_line2: addr.address_line2 || '',
                    city: addr.city,
                    district: addr.district,
                    pincode: addr.pincode,
                    is_default_shipping: Boolean(addr.is_default_shipping),
                    is_default_billing: Boolean(addr.is_default_billing),
                });
                return `
                    <article class="panel stack-sm">
                        <div class="component-demo-row">
                            <span class="badge badge--navy">${esc(addr.label)}</span>
                            ${addr.is_default_shipping ? '<span class="badge badge--green">Default Shipping</span>' : ''}
                            ${addr.is_default_billing ? '<span class="badge badge--blue">Default Billing</span>' : ''}
                        </div>
                        <div>
                            <strong>${esc(addr.recipient_name)}</strong>
                            <p class="text-muted">
                                ${esc(addr.address_line1)}<br>
                                ${addr.address_line2 ? `${esc(addr.address_line2)}<br>` : ''}
                                ${esc(addr.city)}, ${esc(addr.district)}, ${esc(addr.state || 'Tamil Nadu')} &ndash; ${esc(addr.pincode)}<br>
                                Mobile: +91 ${esc(addr.phone)}
                            </p>
                        </div>
                        <div class="component-demo-row">
                            <button type="button" class="btn btn--outline btn--sm" data-modal-open="add-address-modal" data-address-edit='${esc(payload)}'>Edit</button>
                            ${(!addr.is_default_shipping || !addr.is_default_billing) ? `<button type="button" class="btn btn--outline btn--sm" data-addr-default="${addr.id}">Set Default</button>` : ''}
                            <button type="button" class="btn btn--ghost btn--sm" data-addr-delete="${addr.id}">Remove</button>
                        </div>
                    </article>`;
            }).join('');
        };
        renderAddresses();
        document.addEventListener('lnd:addresses-updated', renderAddresses);
        addrGrid.addEventListener('click', async (e) => {
            const t = e.target instanceof Element ? e.target : null;
            const defBtn = t?.closest('[data-addr-default]');
            const delBtn = t?.closest('[data-addr-delete]');
            const activeBtn = defBtn || delBtn;
            if (!activeBtn) return;
            const fb = document.querySelector('[data-account-action-feedback]');
            setButtonLoading(activeBtn, true);
            try {
                if (defBtn) {
                    await apiRequest(`/account/addresses/${defBtn.getAttribute('data-addr-default')}/default`, { method: 'POST' });
                } else if (delBtn) {
                    await apiRequest(`/account/addresses/${delBtn.getAttribute('data-addr-delete')}/delete`, { method: 'POST' });
                }
                renderAddresses();
                if (fb) fb.innerHTML = `<div class="alert alert--success" role="status">${defBtn ? 'Default address updated.' : 'Address removed.'}</div>`;
            } catch (err) {
                if (fb) fb.innerHTML = `<div class="alert alert--error" role="alert">${esc(err.message)}</div>`;
            } finally {
                setButtonLoading(activeBtn, false);
            }
        });
    }

    // Account Orders list
    const accOrdersWrap = document.querySelector('[data-account-orders-list]');
    if (accOrdersWrap) {
        const orders = getOrdersStore();
        accOrdersWrap.innerHTML = orders.map((order) => `
            <article class="order-summary-card">
                <div class="order-summary-card__head">
                    <div>
                        <strong class="text-mono">${esc(order.order_number)}</strong>
                        <div class="form-hint">Placed on ${esc(order.placed_at)} &bull; ${esc(order.payment_method_label || order.payment_method)}</div>
                    </div>
                    <div class="component-demo-row">
                        <span class="badge badge--${esc(order.status_variant || 'blue')}">${esc(order.status_label || order.order_status)}</span>
                        <strong>${esc(formatInr(order.total))}</strong>
                    </div>
                </div>
                <div class="order-summary-card__items">
                    ${(order.items || []).map((item) => `
                        <div class="order-mini-item">
                            <img src="${esc(assetUrl(String(item.image || '').replace(/^assets\//, '')))}" alt="${esc(item.name)}" width="48" height="48">
                            <div>
                                <div class="text-sm"><strong>${esc(item.name)}</strong></div>
                                <div class="form-hint">${esc(item.variant)} &bull; Qty ${esc(item.qty)}</div>
                            </div>
                        </div>`).join('')}
                </div>
                <div class="component-demo-row">
                    <a href="order-detail.html?order=${encodeURIComponent(order.order_number)}" class="btn btn--primary btn--sm">View Order Details</a>
                    <a href="track-order.html?order=${encodeURIComponent(order.order_number)}" class="btn btn--outline btn--sm">Track Order</a>
                </div>
            </article>`).join('');
    }

    // Account Order Detail
    const accOrdDetail = document.querySelector('[data-account-order-detail]');
    if (accOrdDetail) {
        const order = findOrderByQuery();
        if (order) {
            const set = (sel, val) => {
                const el = accOrdDetail.querySelector(sel);
                if (el) el.textContent = val;
            };
            set('[data-ord-number]', order.order_number);
            set('[data-ord-meta]', `Placed ${order.placed_at} • ${order.payment_method_label || order.payment_method} (${order.payment_status_label || order.payment_status})`);
            const badge = accOrdDetail.querySelector('[data-ord-badge]');
            if (badge) {
                badge.className = `badge badge--${order.status_variant || 'blue'}`;
                badge.textContent = order.status_label || order.order_status;
            }
            accOrdDetail.querySelector('[data-ord-invoice-link]')?.setAttribute('href', appUrl(`/account/orders/${encodeURIComponent(order.order_number)}/invoice`));
            accOrdDetail.querySelector('[data-ord-track-link]')?.setAttribute('href', appUrl(`/account/track-order?order=${encodeURIComponent(order.order_number)}`));
            const shipEl = accOrdDetail.querySelector('[data-ord-ship-addr]');
            const billEl = accOrdDetail.querySelector('[data-ord-bill-addr]');
            if (shipEl) shipEl.innerHTML = renderAddressLines(order.shipping_address);
            if (billEl) billEl.innerHTML = renderAddressLines(order.billing_address || order.shipping_address, false);
            set('[data-ord-subtotal]', formatInr(order.subtotal));
            set('[data-ord-shipping]', order.shipping === 0 ? 'Free' : formatInr(order.shipping));
            set('[data-ord-tax]', formatInr(order.tax_included));
            set('[data-ord-total]', formatInr(order.total));
            const retForm = accOrdDetail.querySelector('form[action*="/return"]');
            if (retForm) retForm.setAttribute('action', `/account/orders/${order.order_number}/return`);
            const tbody = accOrdDetail.querySelector('[data-ord-items-body]');
            if (tbody) {
                tbody.innerHTML = (order.items || []).map((it) => `
                    <tr>
                        <td>
                            <div class="order-mini-item">
                                <img src="${esc(assetUrl(String(it.image || '').replace(/^assets\//, '')))}" alt="" width="44" height="44">
                                <div>
                                    <a href="${esc(appUrl(`/product/${encodeURIComponent(it.slug || 'posturepro-lumbar-ergonomic-mesh-chair')}`))}" class="text-link"><strong>${esc(it.name)}</strong></a>
                                    <div class="form-hint">${esc(it.variant)}</div>
                                </div>
                            </div>
                        </td>
                        <td class="text-mono">${esc(it.sku)}</td>
                        <td>${esc(it.qty)}</td>
                        <td>${esc(formatInr(it.unit_price))}</td>
                        <td><strong>${esc(formatInr(it.line_total))}</strong></td>
                    </tr>`).join('');
            }
        }
    }

    // Account Quotations List
    const quotesBody = document.querySelector('[data-account-quotes-body]');
    const renderAccountQuotes = () => {
        if (!quotesBody) return;
        const quotes = getQuotationsStore();
        quotesBody.innerHTML = quotes.map((q) => {
            const st = String(q.status || 'sent').toLowerCase();
            const v = quoteBadgeVariant(st);
            const actionForms = st === 'sent'
                ? `
                    <form action="${esc(appUrl(`/account/quotations/${encodeURIComponent(q.quote_number)}/respond`))}" method="POST">
                        <input type="hidden" name="decision" value="accepted">
                        <button type="submit" class="btn btn--primary btn--sm">Approve Quote</button>
                    </form>
                    <form action="${esc(appUrl(`/account/quotations/${encodeURIComponent(q.quote_number)}/respond`))}" method="POST">
                        <input type="hidden" name="decision" value="rejected">
                        <button type="submit" class="btn btn--ghost btn--sm">Decline</button>
                    </form>`
                : '';
            return `
                <tr>
                    <td class="text-mono">
                        <a href="${esc(appUrl(`/account/quotations/${encodeURIComponent(q.quote_number)}`))}" class="text-link">
                            <strong>${esc(q.quote_number)}</strong>
                        </a>
                    </td>
                    <td>${esc(q.company_name || q.contact_name)}</td>
                    <td><strong>${esc(formatInr(q.total_amount))}</strong></td>
                    <td>${esc(q.valid_until || 'N/A')}</td>
                    <td><span class="badge badge--${esc(v)}">${esc(st.toUpperCase())}</span></td>
                    <td>
                        <div class="component-demo-row">
                            <a href="${esc(appUrl(`/account/quotations/${encodeURIComponent(q.quote_number)}`))}" class="btn btn--primary btn--sm">View Quote</a>
                            <a href="${esc(appUrl(`/account/quotations/${encodeURIComponent(q.quote_number)}/pdf`))}" class="btn btn--outline btn--sm">${lucideSvg('file-text', 14)} <span>PDF</span></a>
                            ${actionForms}
                        </div>
                    </td>
                </tr>`;
        }).join('');
    };
    if (quotesBody) renderAccountQuotes();

    // Account Quotation Detail
    const quoteDetail = document.querySelector('[data-account-quote-detail]');
    const renderAccountQuoteDetail = () => {
        if (!quoteDetail) return;
        const params = new URLSearchParams(window.location.search);
        const qNum = (params.get('quote') || '').trim();
        const quotes = getQuotationsStore();
        const q = quotes.find((item) => item.quote_number.toLowerCase() === qNum.toLowerCase()) || quotes[0];
        if (!q) return;

        const set = (sel, val) => {
            const el = quoteDetail.querySelector(sel);
            if (el) el.textContent = val;
        };
        const st = String(q.status || 'sent').toLowerCase();
        set('[data-q-number]', q.quote_number);
        set('[data-q-enq]', q.enquiry_number || 'Direct B2B');
        set('[data-q-valid]', q.valid_until || 'N/A');
        set('[data-q-subtotal]', formatInr(q.subtotal_amount));
        set('[data-q-gst]', formatInr(q.tax_amount));
        set('[data-q-total]', formatInr(q.total_amount));
        set('[data-q-remarks]', q.notes || 'Includes standard Tamil Nadu commercial freight terms.');

        const qBadge = quoteDetail.querySelector('[data-q-badge]');
        if (qBadge) {
            qBadge.textContent = st.toUpperCase();
            qBadge.className = `badge badge--${quoteBadgeVariant(st)}`;
        }
        quoteDetail.querySelector('[data-q-pdf-link]')?.setAttribute('href', appUrl(`/account/quotations/${encodeURIComponent(q.quote_number)}/pdf`));
        const buyerEl = quoteDetail.querySelector('[data-q-buyer]');
        if (buyerEl) {
            buyerEl.innerHTML = `
                <strong>${esc(q.contact_name)}</strong><br>
                ${q.company_name ? `Company: ${esc(q.company_name)}<br>` : ''}
                ${q.gstin ? `GSTIN: <span class="text-mono">${esc(q.gstin)}</span><br>` : ''}
                ${q.phone ? `Phone: ${esc(q.phone)}<br>` : ''}
                ${q.email ? `Email: ${esc(q.email)}` : ''}`;
        }
        const destEl = quoteDetail.querySelector('[data-q-dest]');
        if (destEl) {
            destEl.innerHTML = `
                District: <strong>${esc(q.delivery_district || 'Tamil Nadu')}</strong><br>
                PIN Code: <span class="text-mono">${esc(q.delivery_pincode || '600060')}</span><br>
                State: Tamil Nadu<br>
                Prepared by: ANG Enterprises (LND Chairs, Chennai)`;
        }
        const itemsBody = quoteDetail.querySelector('[data-q-items-body]');
        if (itemsBody) {
            itemsBody.innerHTML = (q.items || []).map((it) => `
                <tr>
                    <td><strong>${esc(it.item_name || it.product_name)}</strong>${it.variant ? `<div class="form-hint">${esc(it.variant)}</div>` : ''}</td>
                    <td class="text-mono">${esc(it.sku_snapshot || it.sku || '—')}</td>
                    <td class="text-mono">${esc(it.hsn || '94013000')}</td>
                    <td>${esc(it.quantity)}</td>
                    <td>${esc(formatInr(it.unit_price))}</td>
                    <td><strong>${esc(formatInr(it.line_total))}</strong></td>
                </tr>`).join('');
        }
        const actionsWrap = quoteDetail.querySelector('[data-q-actions]');
        if (actionsWrap) {
            actionsWrap.querySelectorAll('form[action*="/respond"]').forEach((f) => {
                f.setAttribute('action', `/account/quotations/${q.quote_number}/respond`);
                f.classList.toggle('is-hidden', st !== 'sent');
            });
        }
    };
    if (quoteDetail) {
        renderAccountQuoteDetail();
        const params = new URLSearchParams(window.location.search);
        if (params.get('print') === '1') {
            setTimeout(() => window.print(), 250);
        }
    }

    // Account quotation response / cancel / return POST handler
    document.addEventListener('submit', async (e) => {
        const form = e.target instanceof HTMLFormElement ? e.target : null;
        if (!form || e.defaultPrevented) return;
        const action = form.getAttribute('action') || '';
        if (action.includes('/respond') || action.includes('/cancel') || action.includes('/return')) {
            e.preventDefault();
            if (form.dataset.submitting === '1') return;
            form.dataset.submitting = '1';
            const btn = form.querySelector('button[type="submit"]');
            const fb = document.querySelector('[data-account-action-feedback], [data-order-action-feedback]');
            setButtonLoading(btn, true);
            try {
                const fd = new FormData(form);
                const payload = {};
                fd.forEach((v, k) => { payload[k] = v; });
                const res = await apiRequest(action, { method: 'POST', body: JSON.stringify(payload) });
                if (fb) {
                    fb.innerHTML = `<div class="alert alert--success" role="status">${esc(res.message || 'Updated cleanly.')}</div>`;
                }
                if (quotesBody) renderAccountQuotes();
                if (quoteDetail) renderAccountQuoteDetail();
            } catch (err) {
                if (fb) {
                    fb.innerHTML = `<div class="alert alert--error" role="alert">${esc(err.message)}</div>`;
                }
            } finally {
                delete form.dataset.submitting;
                setButtonLoading(btn, false);
            }
        }
    });
}

export function initPages() {
    initGlobalAuthAndLogout();
    initCatalogPage();
    initPdpPage();
    hydrateCheckoutConfig();
    initOrderConfirmationAndInvoice();
    initTrackOrderPage();
    initAccountPages();
}
