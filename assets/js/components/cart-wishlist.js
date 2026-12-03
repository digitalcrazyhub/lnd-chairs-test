import { apiRequest, appUrl } from '../core/api.js';
import { formatInr } from '../core/currency.js';
import { lucideSvg } from '../core/dom.js';
import { openDrawer } from './drawers.js';

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

let currentCart = {
    items: [],
    total_qty: 0,
    subtotal: 0,
    discount: 0,
    shipping: 0,
    taxIncluded: 0,
    total: 0,
    coupon: null,
    warnings: [],
};

let currentWishlist = {
    items: [],
    variant_ids: [],
};

let sharedAddToCart = null;

export async function addToCartItem(variantId, qty = 1, openPanel = true) {
    if (sharedAddToCart) {
        return await sharedAddToCart(variantId, qty, openPanel);
    }
    return { ok: false, error: 'Cart is not initialized yet.' };
}

export function getCartSnapshot(shippingOverride = null) {
    const snap = { ...currentCart };
    if (shippingOverride !== null && snap.items.length > 0) {
        const discountedSubtotal = Math.max(0, Number(snap.subtotal) - Number(snap.discount));
        snap.shipping = Number(shippingOverride) || 0;
        snap.total = discountedSubtotal + snap.shipping;
    }
    return snap;
}

/**
 * Connects Cart & Wishlist drawers, header counters, coupon logic, variant switching,
 * and stock validation cleanly to stateful PHP/MySQL APIs.
 */
export function initCartAndWishlist() {
    const cartDrawerBodies = document.querySelectorAll('[data-cart-drawer-body]');
    const cartDrawerFooters = document.querySelectorAll('[data-cart-drawer-footer]');
    const wishlistBodies = document.querySelectorAll('[data-wishlist-drawer-body]');
    const cartPageItemsEl = document.querySelector('[data-cart-page-items]');
    const cartFeedbackEl = document.querySelector('[data-cart-feedback]');
    const couponForm = document.querySelector('[data-coupon-form]');
    const couponInput = document.querySelector('[data-coupon-input]');
    const couponFeedback = document.querySelector('[data-coupon-feedback]');

    function showCartFeedback(message, type = 'error') {
        if (!message) {
            if (cartFeedbackEl) cartFeedbackEl.innerHTML = '';
            return;
        }
        const cls = type === 'success' ? 'alert--success' : (type === 'info' ? 'alert--info' : 'alert--error');
        if (cartFeedbackEl) {
            cartFeedbackEl.innerHTML = `<div class="alert ${cls}" role="alert">${escapeHtml(message)}</div>`;
        }
    }

    function syncBadges() {
        const totalQty = Number(currentCart.total_qty ?? currentCart.items.reduce((s, it) => s + Number(it.qty || 0), 0));
        document.querySelectorAll('[data-cart-count]').forEach((el) => {
            el.textContent = String(totalQty);
        });

        const wishIds = Array.isArray(currentWishlist.variant_ids) ? currentWishlist.variant_ids.map(Number) : [];
        document.querySelectorAll('[data-wishlist-count]').forEach((el) => {
            el.textContent = String(wishIds.length);
        });

        document.querySelectorAll('[data-wishlist-toggle]').forEach((btn) => {
            const vid = Number(btn.getAttribute('data-wishlist-toggle'));
            const active = wishIds.includes(vid);
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
            if (btn.hasAttribute('data-pdp-wish-btn')) {
                btn.innerHTML = `${lucideSvg('heart', 16, '', active)} <span>${active ? 'Saved in Wishlist' : 'Save to Wishlist'}</span>`;
            }
        });
    }

    function renderCouponBanner() {
        if (!couponInput || !couponFeedback) {
            return;
        }
        if (currentCart.coupon && currentCart.coupon.code) {
            couponInput.value = currentCart.coupon.code;
            couponFeedback.innerHTML = `<div class="form-success">Applied <strong>${escapeHtml(currentCart.coupon.code)}</strong> (${escapeHtml(currentCart.coupon.label)}). <button type="button" class="btn btn--ghost btn--sm" data-clear-coupon>Remove</button></div>`;
        } else {
            couponFeedback.innerHTML = '';
        }
    }

    function renderCartDrawers() {
        if (cartDrawerBodies.length === 0) {
            return;
        }

        if (!currentCart.items || currentCart.items.length === 0) {
            const emptyHtml = `
                <div class="empty-state">
                    <h3 class="empty-state__title">Your cart is empty</h3>
                    <p class="empty-state__text">Add executive, ergonomic, or commercial chairs to see live delivery totals.</p>
                </div>`;
            cartDrawerBodies.forEach((el) => { el.innerHTML = emptyHtml; });
            cartDrawerFooters.forEach((el) => { el.innerHTML = ''; });
            return;
        }

        const itemsHtml = currentCart.items.map((item) => `
            <div class="drawer-item">
                <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" class="drawer-item__img" width="64" height="64">
                <div>
                    <a href="${escapeHtml(item.url)}" class="drawer-item__title">${escapeHtml(item.name)}</a>
                    <div class="form-hint">${escapeHtml(item.variant_label)} &bull; <span class="text-mono">${escapeHtml(item.sku)}</span></div>
                    <div class="text-muted">${escapeHtml(formatInr(item.price))} each</div>
                    <div class="drawer-item__qty">
                        <button type="button" class="btn btn--outline btn--sm" data-cart-qty="${item.variant_id}" data-qty-target="${item.qty - 1}" aria-label="Decrease quantity">${lucideSvg('minus', 14)}</button>
                        <span>${item.qty}</span>
                        <button type="button" class="btn btn--outline btn--sm" data-cart-qty="${item.variant_id}" data-qty-target="${item.qty + 1}" aria-label="Increase quantity">${lucideSvg('plus', 14)}</button>
                    </div>
                </div>
                <button type="button" class="btn btn--ghost btn--sm" data-cart-remove="${item.variant_id}" aria-label="Remove item">${lucideSvg('x', 16)}</button>
            </div>`).join('');

        cartDrawerBodies.forEach((el) => { el.innerHTML = itemsHtml; });
        cartDrawerFooters.forEach((footerEl) => {
            footerEl.innerHTML = `
                <div class="stack-sm">
                    <div class="summary-line">
                        <strong>Subtotal</strong>
                        <strong>${escapeHtml(formatInr(currentCart.subtotal))}</strong>
                    </div>
                    <p class="form-hint">Taxes and Tamil Nadu shipping calculate in Cart &amp; Checkout.</p>
                    <a href="${escapeHtml(footerEl.getAttribute('data-cart-url') || appUrl('/cart'))}" class="btn btn--primary btn--block">Open Shopping Cart</a>
                </div>`;
        });
    }

    function renderFullCartPage() {
        if (!cartPageItemsEl) {
            return;
        }

        if (Array.isArray(currentCart.warnings) && currentCart.warnings.length > 0) {
            showCartFeedback(currentCart.warnings.join(' '), 'error');
        } else if (currentCart.items && currentCart.items.length > 0 && currentCart.payment_eligibility && !currentCart.payment_eligibility.any_allowed) {
            showCartFeedback(currentCart.payment_eligibility.conflict_message || 'Cart items have no common eligible payment method.', 'error');
        } else if (cartFeedbackEl) {
            cartFeedbackEl.innerHTML = '';
        }

        if (!currentCart.items || currentCart.items.length === 0) {
            cartPageItemsEl.innerHTML = `
                <div class="empty-state">
                    <h2 class="empty-state__title">Your Shopping Cart is Empty</h2>
                    <p class="empty-state__text">Explore our executive, ergonomic, and commercial seating range to add chairs.</p>
                    <div class="component-demo-row" style="justify-content: center;">
                        <a href="${escapeHtml(appUrl('/chairs'))}" class="btn btn--primary">Browse All Chairs</a>
                    </div>
                </div>`;
        } else {
            cartPageItemsEl.innerHTML = `
                <div class="section-header" style="margin-bottom: 0;">
                    <h2>Cart Items (${currentCart.items.length})</h2>
                </div>
                ${currentCart.items.map((item) => {
                    const variants = Array.isArray(item.available_variants) ? item.available_variants : [];
                    const variantSelectHtml = variants.length > 1
                        ? `<div class="select-wrap" style="margin-top: var(--space-2); max-width: 260px;">
                               <select class="form-select" data-cart-variant-select="${item.variant_id}" aria-label="Change chair variation">
                                   ${variants.map((v) => `
                                       <option value="${v.variant_id}" ${Number(v.variant_id) === Number(item.variant_id) ? 'selected' : ''} ${v.in_stock ? '' : 'disabled'}>
                                           ${escapeHtml(v.label)} (${escapeHtml(formatInr(v.price))})${v.in_stock ? '' : ' — Out of Stock'}
                                       </option>
                                   `).join('')}
                               </select>
                           </div>`
                        : '';
                    const stockNote = !item.in_stock
                        ? '<div class="form-error">Requested quantity exceeds available stock (' + escapeHtml(item.stock_qty) + ' left).</div>'
                        : (item.stock_qty <= 5
                            ? '<div class="form-hint">Only ' + escapeHtml(item.stock_qty) + ' units left in stock</div>'
                            : '<div class="form-success">In Stock (' + escapeHtml(item.stock_qty) + ' ready)</div>');

                    const payMethods = Array.isArray(item.allowed_payment_methods) ? item.allowed_payment_methods : ['razorpay', 'cod'];
                    const payNote = payMethods.length === 2
                        ? 'Razorpay &bull; COD eligible'
                        : (payMethods[0] === 'razorpay'
                            ? 'Online Payment (Razorpay) only'
                            : (payMethods[0] === 'cod'
                                ? 'Cash on Delivery (COD) only'
                                : '<span class="form-error">No payment method enabled</span>'));

                    return `
                        <article class="cart-line-item">
                            <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" class="cart-line-item__img" width="84" height="84">
                            <div class="stack-sm">
                                <a href="${escapeHtml(item.url)}" class="drawer-item__title">${escapeHtml(item.name)}</a>
                                <div class="form-hint">
                                    Variation: <strong>${escapeHtml(item.variant_label)}</strong><br>
                                    SKU: <span class="text-mono">${escapeHtml(item.sku)}</span> &bull; Unit Price: ${escapeHtml(formatInr(item.price))} &bull; ${payNote}
                                    ${item.wholesale_applied ? ' <span class="badge badge--green">Bulk Tier Applied</span>' : ''}
                                </div>
                                ${variantSelectHtml}
                                ${stockNote}
                            </div>
                            <div class="drawer-item__qty">
                                <button type="button" class="btn btn--outline btn--sm" data-cart-qty="${item.variant_id}" data-qty-target="${item.qty - 1}" aria-label="Decrease quantity">${lucideSvg('minus', 14)}</button>
                                <span>${item.qty}</span>
                                <button type="button" class="btn btn--outline btn--sm" data-cart-qty="${item.variant_id}" data-qty-target="${item.qty + 1}" aria-label="Increase quantity">${lucideSvg('plus', 14)}</button>
                            </div>
                            <div class="stack-sm" style="text-align: right;">
                                <strong>${escapeHtml(formatInr(item.lineTotal))}</strong>
                                <button type="button" class="btn btn--ghost btn--sm" data-cart-remove="${item.variant_id}">Remove</button>
                            </div>
                        </article>`;
                }).join('')}`;
        }

        const setEl = (sel, text) => {
            const el = document.querySelector(sel);
            if (el) el.textContent = text;
        };
        setEl('[data-summary-subtotal]', formatInr(currentCart.subtotal));
        setEl('[data-summary-discount]', currentCart.discount > 0 ? '-' + formatInr(currentCart.discount) : '₹0');
        setEl('[data-summary-shipping]', !currentCart.items || currentCart.items.length === 0 ? '₹0' : (currentCart.shipping === 0 ? 'Free' : formatInr(currentCart.shipping)));
        setEl('[data-summary-tax]', formatInr(currentCart.taxIncluded));
        setEl('[data-summary-total]', formatInr(currentCart.total));

        const checkoutBtn = document.querySelector('[data-proceed-checkout-btn]');
        if (checkoutBtn) {
            const empty = !currentCart.items || currentCart.items.length === 0;
            const payBlocked = !empty && currentCart.payment_eligibility && !currentCart.payment_eligibility.any_allowed;
            const disabled = empty || payBlocked;
            checkoutBtn.classList.toggle('is-disabled', disabled);
            checkoutBtn.setAttribute('aria-disabled', disabled ? 'true' : 'false');
        }
    }

    function renderWishlist() {
        if (wishlistBodies.length === 0) {
            return;
        }

        const items = Array.isArray(currentWishlist.items) ? currentWishlist.items : [];
        if (items.length === 0) {
            const emptyHtml = `
                <div class="empty-state">
                    <h3 class="empty-state__title">No saved chairs yet</h3>
                    <p class="empty-state__text">Tap the heart icon on any chair card to save models for later comparison.</p>
                </div>`;
            wishlistBodies.forEach((el) => { el.innerHTML = emptyHtml; });
            return;
        }

        const html = items.map((item) => `
            <div class="drawer-item">
                <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" class="drawer-item__img" width="64" height="64">
                <div>
                    <a href="${escapeHtml(item.url)}" class="drawer-item__title">${escapeHtml(item.name)}</a>
                    <div class="form-hint">${escapeHtml(item.variant_label)} &bull; ${item.in_stock ? 'In Stock' : 'Out of Stock'}</div>
                    <div class="text-muted">${escapeHtml(formatInr(item.price))}</div>
                    <button type="button" class="btn btn--primary btn--sm" data-move-to-cart="${item.variant_id}" ${item.in_stock ? '' : 'disabled'}>
                        ${item.in_stock ? 'Move to Cart' : 'Out of Stock'}
                    </button>
                </div>
                <button type="button" class="btn btn--ghost btn--sm" data-wishlist-toggle="${item.variant_id}" aria-label="Remove from wishlist">${lucideSvg('x', 16)}</button>
            </div>`).join('');
        wishlistBodies.forEach((el) => { el.innerHTML = html; });
    }

    function applyCartPayload(cartData) {
        if (cartData && typeof cartData === 'object') {
            currentCart = cartData;
        }
        syncBadges();
        renderCartDrawers();
        renderFullCartPage();
        renderCouponBanner();
        document.dispatchEvent(new CustomEvent('lnd:cart-updated', { detail: currentCart }));
    }

    async function hydrateInitialState() {
        const [cartRes, wlRes] = await Promise.allSettled([
            apiRequest(appUrl('/api/cart')),
            apiRequest(appUrl('/api/wishlist')),
        ]);

        if (cartRes.status === 'fulfilled' && cartRes.value && cartRes.value.cart) {
            applyCartPayload(cartRes.value.cart);
        }
        if (wlRes.status === 'fulfilled' && wlRes.value) {
            currentWishlist = {
                items: wlRes.value.items || [],
                variant_ids: wlRes.value.variant_ids || [],
            };
            syncBadges();
            renderWishlist();
        }
    }

    async function addToCart(variantId, qty = 1, openPanel = true) {
        const id = Number(variantId);
        if (!id) {
            return { ok: false, error: 'Invalid variant.' };
        }
        try {
            const data = await apiRequest(appUrl('/api/cart/items'), {
                method: 'POST',
                body: JSON.stringify({ variation_id: id, quantity: Math.max(1, Number(qty) || 1) }),
            });
            showCartFeedback('');
            applyCartPayload(data.cart);
            if (openPanel) {
                openDrawer('cart-drawer');
            }
            return { ok: true, cart: data.cart };
        } catch (err) {
            if (err.payload && err.payload.cart) {
                applyCartPayload(err.payload.cart);
            }
            showCartFeedback(err.message, 'error');
            if (openPanel) {
                openDrawer('cart-drawer');
            }
            return { ok: false, error: err.message };
        }
    }

    sharedAddToCart = addToCart;

    async function toggleWishlist(variantId) {
        const id = Number(variantId);
        if (!id) {
            return;
        }
        try {
            const data = await apiRequest(appUrl('/api/wishlist/toggle'), {
                method: 'POST',
                body: JSON.stringify({ variation_id: id }),
            });
            currentWishlist = {
                items: data.items || [],
                variant_ids: data.variant_ids || [],
            };
            syncBadges();
            renderWishlist();
        } catch (err) {
            showCartFeedback(err.message, 'error');
        }
    }

    couponForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const code = couponInput ? couponInput.value.trim().toUpperCase() : '';
        try {
            const data = await apiRequest(appUrl('/api/cart/coupon'), {
                method: 'POST',
                body: JSON.stringify({ code }),
            });
            showCartFeedback('');
            applyCartPayload(data.cart);
        } catch (err) {
            if (couponFeedback) {
                couponFeedback.innerHTML = `<div class="form-error">${escapeHtml(err.message)}</div>`;
            }
        }
    });

    document.addEventListener('change', async (event) => {
        const target = event.target instanceof HTMLSelectElement ? event.target : null;
        if (!target || !target.hasAttribute('data-cart-variant-select')) {
            return;
        }
        const oldVid = Number(target.getAttribute('data-cart-variant-select'));
        const newVid = Number(target.value);
        if (!oldVid || !newVid || oldVid === newVid) {
            return;
        }
        try {
            const data = await apiRequest(appUrl('/api/cart/items/variant'), {
                method: 'POST',
                body: JSON.stringify({ old_variation_id: oldVid, new_variation_id: newVid }),
            });
            showCartFeedback('');
            applyCartPayload(data.cart);
        } catch (err) {
            if (err.payload && err.payload.cart) {
                applyCartPayload(err.payload.cart);
            }
            showCartFeedback(err.message, 'error');
        }
    });

    document.addEventListener('click', async (event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (!target) {
            return;
        }

        const proceedBtn = target.closest('[data-proceed-checkout-btn]');
        if (proceedBtn && proceedBtn.getAttribute('aria-disabled') === 'true') {
            event.preventDefault();
            showCartFeedback('Add at least one available chair (with compatible payment method) before checking out.', 'info');
            return;
        }

        if (target.closest('[data-clear-coupon]')) {
            try {
                const data = await apiRequest(appUrl('/api/cart/coupon/remove'), { method: 'POST' });
                if (couponInput) couponInput.value = '';
                applyCartPayload(data.cart);
            } catch (err) {
                showCartFeedback(err.message, 'error');
            }
            return;
        }

        const addBtn = target.closest('[data-add-to-cart]');
        if (addBtn) {
            const qtyInput = document.querySelector('[data-pdp-qty-input]');
            const qty = qtyInput ? Math.max(1, Number(qtyInput.value) || 1) : 1;
            await addToCart(addBtn.getAttribute('data-add-to-cart'), qty, true);
            return;
        }

        const wishBtn = target.closest('[data-wishlist-toggle]');
        if (wishBtn) {
            await toggleWishlist(wishBtn.getAttribute('data-wishlist-toggle'));
            return;
        }

        const moveBtn = target.closest('[data-move-to-cart]');
        if (moveBtn) {
            const vid = Number(moveBtn.getAttribute('data-move-to-cart'));
            try {
                const data = await apiRequest(appUrl('/api/wishlist/move-to-cart'), {
                    method: 'POST',
                    body: JSON.stringify({ variation_id: vid }),
                });
                currentWishlist = data.wishlist || currentWishlist;
                applyCartPayload(data.cart);
                syncBadges();
                renderWishlist();
                openDrawer('cart-drawer');
            } catch (err) {
                showCartFeedback(err.message, 'error');
            }
            return;
        }

        const qtyBtn = target.closest('[data-cart-qty]');
        if (qtyBtn) {
            const vid = Number(qtyBtn.getAttribute('data-cart-qty'));
            const nextQty = Number(qtyBtn.getAttribute('data-qty-target'));
            try {
                const data = await apiRequest(appUrl('/api/cart/items/update'), {
                    method: 'POST',
                    body: JSON.stringify({ variation_id: vid, quantity: nextQty }),
                });
                showCartFeedback('');
                applyCartPayload(data.cart);
            } catch (err) {
                if (err.payload && err.payload.cart) {
                    applyCartPayload(err.payload.cart);
                }
                showCartFeedback(err.message, 'error');
            }
            return;
        }

        const remBtn = target.closest('[data-cart-remove]');
        if (remBtn) {
            const vid = Number(remBtn.getAttribute('data-cart-remove'));
            try {
                const data = await apiRequest(appUrl('/api/cart/items/remove'), {
                    method: 'POST',
                    body: JSON.stringify({ variation_id: vid }),
                });
                showCartFeedback('');
                applyCartPayload(data.cart);
            } catch (err) {
                showCartFeedback(err.message, 'error');
            }
        }
    });

    hydrateInitialState();
}
