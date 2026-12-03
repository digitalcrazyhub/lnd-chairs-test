import { apiRequest, appUrl } from '../core/api.js';
import { formatInr } from '../core/currency.js';
import { lucideSvg } from '../core/dom.js';
import { openModal } from './modal.js';
import { addToCartItem } from './cart-wishlist.js';
import { setButtonLoading } from './ui.js';

const VIEW_MODE_KEY = 'lnd_plp_view_mode';

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function initCatalogViewToggle() {
    const container = document.querySelector('[data-catalog-results]');
    const buttons = document.querySelectorAll('[data-view-mode-btn]');
    if (!container || buttons.length === 0) {
        return;
    }

    function applyMode(mode) {
        const isList = mode === 'list';
        container.classList.toggle('catalog-results--list', isList);
        container.classList.toggle('catalog-results--grid', !isList);
        buttons.forEach((btn) => {
            const active = btn.getAttribute('data-view-mode-btn') === mode;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        try {
            localStorage.setItem(VIEW_MODE_KEY, mode);
        } catch {
            // Ignore private mode errors
        }
    }

    try {
        const saved = localStorage.getItem(VIEW_MODE_KEY);
        if (saved === 'list' || saved === 'grid') {
            applyMode(saved);
        }
    } catch {
        // Ignore storage read errors
    }

    buttons.forEach((btn) => {
        btn.addEventListener('click', () => {
            const mode = btn.getAttribute('data-view-mode-btn') === 'list' ? 'list' : 'grid';
            applyMode(mode);
        });
    });
}

function ensureQuickViewModal() {
    let modal = document.getElementById('lnd-quick-view-modal');
    if (modal) {
        return modal;
    }

    modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.id = 'lnd-quick-view-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'lnd-qv-title');
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML = `
        <div class="modal modal--lg">
            <div class="modal__header">
                <h3 class="modal__title" id="lnd-qv-title">Chair Quick View</h3>
                <button type="button" class="btn btn--ghost btn--icon" data-modal-close aria-label="Close quick view">${lucideSvg('x', 18)}</button>
            </div>
            <div class="modal__body" data-qv-body></div>
        </div>`;
    document.body.appendChild(modal);
    return modal;
}

function initQuickView() {
    document.addEventListener('click', async (event) => {
        const target = event.target instanceof Element ? event.target : null;
        const trigger = target ? target.closest('[data-quick-view]') : null;
        if (!trigger) {
            return;
        }

        const vid = Number(trigger.getAttribute('data-quick-view'));
        if (!vid) {
            return;
        }

        const modal = ensureQuickViewModal();
        const body = modal.querySelector('[data-qv-body]');
        if (!body) {
            return;
        }

        body.innerHTML = '<div class="loading-state"><span class="spinner spinner--sm"></span> Loading chair details...</div>';
        openModal(modal, trigger);

        try {
            const data = await apiRequest(`${appUrl('/api/products/quick-view')}?variant_id=${vid}`);
            const item = data.product;
            if (!item) {
                throw new Error('Chair details unavailable.');
            }

            const discountHtml = item.discount_percent > 0
                ? `<span class="badge badge--red">-${escapeHtml(item.discount_percent)}%</span>`
                : '';
            const mrpHtml = item.compare_at_price && Number(item.compare_at_price) > Number(item.price)
                ? `<span class="product-card__mrp">${escapeHtml(formatInr(item.compare_at_price))}</span>`
                : '';

            body.innerHTML = `
                <div class="quick-view-grid">
                    <div class="pdp-gallery__stage">
                        <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" width="220" height="230">
                    </div>
                    <div class="stack-sm">
                        <div class="component-demo-row">
                            <span class="badge badge--navy">${escapeHtml(item.category)}</span>
                            ${discountHtml}
                            <span class="badge ${item.in_stock ? 'badge--green' : 'badge--red'}">${escapeHtml(item.availability_label || 'In Stock')}</span>
                        </div>
                        <h3>${escapeHtml(item.name)}</h3>
                        <div class="pdp-submeta-row text-muted text-mono"><span>SKU: ${escapeHtml(item.sku)}</span><span class="product-card__rating">${lucideSvg('star', 13, '', true)} <strong>${escapeHtml(Number(item.rating || 4.7).toFixed(1))}</strong></span></div>
                        <div class="product-card__pricing">
                            <span class="product-card__price">${escapeHtml(formatInr(item.price))}</span>
                            ${mrpHtml}
                        </div>
                        <p class="text-muted">${escapeHtml(item.description || '')}</p>
                        <div class="component-demo-row">
                            <button type="button" class="btn btn--primary" data-add-to-cart="${escapeHtml(vid)}" data-modal-close ${item.in_stock ? '' : 'disabled'}>
                                ${item.in_stock ? 'Add to Cart' : 'Out of Stock'}
                            </button>
                            <a href="${escapeHtml(item.url)}" class="btn btn--outline">Full Product Details</a>
                        </div>
                    </div>
                </div>`;
        } catch (err) {
            body.innerHTML = `<div class="alert alert--error" role="alert">${escapeHtml(err.message)}</div>`;
        }
    });
}

function initPdpGallery() {
    const stage = document.querySelector('[data-pdp-zoom-stage]');
    const mainImg = document.querySelector('[data-pdp-main-img]');
    const zoomBtn = document.querySelector('[data-pdp-zoom-toggle]');
    const thumbs = document.querySelectorAll('[data-pdp-thumb]');

    if (!stage || !mainImg) {
        return;
    }

    function setZoom(zoomed) {
        stage.classList.toggle('is-zoomed', zoomed);
        if (zoomBtn) {
            zoomBtn.setAttribute('aria-pressed', zoomed ? 'true' : 'false');
            zoomBtn.textContent = zoomed ? 'Reset Zoom' : 'Zoom Image';
        }
        if (!zoomed) {
            mainImg.style.transformOrigin = 'center center';
        }
    }

    stage.addEventListener('click', (event) => {
        if (event.target instanceof Element && event.target.closest('[data-pdp-zoom-toggle]')) {
            return;
        }
        setZoom(!stage.classList.contains('is-zoomed'));
    });

    zoomBtn?.addEventListener('click', () => {
        setZoom(!stage.classList.contains('is-zoomed'));
    });

    stage.addEventListener('mousemove', (event) => {
        if (!stage.classList.contains('is-zoomed')) {
            return;
        }
        const rect = stage.getBoundingClientRect();
        const x = ((event.clientX - rect.left) / rect.width) * 100;
        const y = ((event.clientY - rect.top) / rect.height) * 100;
        mainImg.style.transformOrigin = `${x.toFixed(1)}% ${y.toFixed(1)}%`;
    });

    thumbs.forEach((btn) => {
        btn.addEventListener('click', () => {
            const src = btn.getAttribute('data-thumb-src');
            const alt = btn.getAttribute('data-thumb-alt') || '';
            if (src) {
                mainImg.src = src;
                mainImg.alt = alt;
                setZoom(false);
            }
            thumbs.forEach((t) => {
                const active = t === btn;
                t.classList.toggle('is-active', active);
                t.setAttribute('aria-pressed', active ? 'true' : 'false');
            });
        });
    });
}

function initPdpVariants() {
    const dataEl = document.getElementById('lnd-pdp-data');
    const root = document.querySelector('[data-pdp-root]');
    if (!dataEl || !root) {
        return;
    }

    let pdpData;
    try {
        pdpData = JSON.parse(dataEl.textContent || '{}');
    } catch {
        return;
    }

    const variants = Array.isArray(pdpData.variants) ? pdpData.variants : [];
    const variantBtns = root.querySelectorAll('[data-pdp-variant-btn]');
    const skuEl = root.querySelector('[data-pdp-sku]');
    const priceEl = root.querySelector('[data-pdp-price]');
    const mrpEl = root.querySelector('[data-pdp-mrp]');
    const discountEl = root.querySelector('[data-pdp-discount]');
    const stockBadgeEl = root.querySelector('[data-pdp-stock-badge]');
    const labelEl = root.querySelector('[data-pdp-selected-label]');
    const addBtn = root.querySelector('[data-pdp-add-btn]');
    const buyBtn = root.querySelector('[data-pdp-buy-now]');
    const wishBtn = root.querySelector('[data-pdp-wish-btn]');
    const waBtn = root.querySelector('[data-pdp-whatsapp-btn]');
    const mainImg = root.querySelector('[data-pdp-main-img]');
    const qtyInput = root.querySelector('[data-pdp-qty-input]');

    variantBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            const vid = Number(btn.getAttribute('data-variant-id'));
            const variant = variants.find((v) => Number(v.variant_id) === vid);
            if (!variant) {
                return;
            }

            variantBtns.forEach((b) => {
                const selected = b === btn;
                b.classList.toggle('is-selected', selected);
                b.setAttribute('aria-pressed', selected ? 'true' : 'false');
            });

            if (skuEl) skuEl.textContent = variant.sku;
            if (priceEl) priceEl.textContent = formatInr(variant.price);
            if (mrpEl) {
                mrpEl.textContent = formatInr(variant.compare_at_price);
                mrpEl.style.display = Number(variant.compare_at_price) > Number(variant.price) ? '' : 'none';
            }
            if (discountEl) {
                const pct = Number(variant.discount_percent || 0);
                discountEl.textContent = `Save ${pct}%`;
                discountEl.style.display = pct > 0 ? '' : 'none';
            }
            if (labelEl) labelEl.textContent = `${variant.color_name} — ${variant.model_name}`;
            if (mainImg && variant.image_url) mainImg.src = variant.image_url;

            const inStock = Boolean(variant.in_stock ?? (Number(variant.stock_qty) > 0));
            if (stockBadgeEl) {
                stockBadgeEl.className = `badge ${inStock ? 'badge--green' : 'badge--red'}`;
                stockBadgeEl.textContent = inStock
                    ? `In Stock (${variant.stock_qty} units ready)`
                    : 'Out of Stock';
            }

            if (qtyInput) {
                qtyInput.max = String(Math.max(1, Number(variant.stock_qty) || 1));
                if (Number(qtyInput.value) > Number(qtyInput.max)) {
                    qtyInput.value = qtyInput.max;
                }
            }

            if (addBtn) {
                addBtn.setAttribute('data-add-to-cart', String(variant.variant_id));
                addBtn.disabled = !inStock;
                addBtn.innerHTML = `${lucideSvg('shopping-cart', 18)} <span>${inStock ? 'Add to Cart' : 'Out of Stock'}</span>`;
            }
            if (buyBtn) {
                buyBtn.setAttribute('data-pdp-buy-now', String(variant.variant_id));
                buyBtn.disabled = !inStock;
            }
            if (wishBtn) {
                wishBtn.setAttribute('data-wishlist-toggle', String(variant.variant_id));
            }
            if (waBtn && pdpData.whatsapp_base) {
                const msg = `Hello LND Chairs, I am interested in ${pdpData.name} (${variant.color_name}, SKU: ${variant.sku}, ₹${variant.price}). Please confirm availability.`;
                waBtn.setAttribute('href', pdpData.whatsapp_base + encodeURIComponent(msg));
            }
        });
    });
}

function initPdpQuantityAndBuyNow() {
    const qtyInput = document.querySelector('[data-pdp-qty-input]');
    document.querySelectorAll('[data-pdp-qty-step]').forEach((btn) => {
        btn.addEventListener('click', () => {
            if (!qtyInput) {
                return;
            }
            const delta = Number(btn.getAttribute('data-pdp-qty-step')) || 0;
            const max = Number(qtyInput.max) || 99;
            const next = Math.min(max, Math.max(1, (Number(qtyInput.value) || 1) + delta));
            qtyInput.value = String(next);
        });
    });

    const buyBtn = document.querySelector('[data-pdp-buy-now]');
    if (buyBtn) {
        buyBtn.addEventListener('click', async () => {
            const vid = Number(buyBtn.getAttribute('data-pdp-buy-now'));
            const qty = qtyInput ? Math.max(1, Number(qtyInput.value) || 1) : 1;
            const redirectUrl = buyBtn.getAttribute('data-cart-redirect');
            setButtonLoading(buyBtn, true);
            const result = await addToCartItem(vid, qty, false);
            setButtonLoading(buyBtn, false);
            if (result && result.ok && redirectUrl) {
                window.location.href = appUrl(redirectUrl);
            }
        });
    }
}

function initPdpReviewForm() {
    const form = document.querySelector('[data-pdp-review-form]');
    if (!form) {
        return;
    }

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (form.dataset.submitting === '1') {
            return;
        }
        const author = form.querySelector('#rev-author')?.value.trim() || '';
        const rating = form.querySelector('#rev-rating')?.value || '5';
        const city = form.querySelector('#rev-city')?.value.trim() || '';
        const comment = form.querySelector('#rev-comment')?.value.trim() || '';
        const feedback = form.querySelector('[data-pdp-review-feedback]');
        const submitBtn = form.querySelector('button[type="submit"]');

        if (author.length < 2 || comment.length < 5) {
            if (feedback) {
                feedback.innerHTML = '<div class="alert alert--error" role="alert">Please enter your name and review comment (min 5 characters).</div>';
            }
            return;
        }

        form.dataset.submitting = '1';
        setButtonLoading(submitBtn, true);
        try {
            const slug = new URLSearchParams(window.location.search).get('slug') || 'default';
            const endpoint = form.getAttribute('action') || `/api/products/${encodeURIComponent(slug)}/reviews`;
            const res = await apiRequest(endpoint, {
                method: 'POST',
                body: JSON.stringify({ author_name: author, rating: Number(rating), city, comment }),
            });
            if (feedback) {
                feedback.innerHTML = `<div class="alert alert--success" role="status">${escapeHtml(res.message || 'Review submitted for moderation.')}</div>`;
            }
            form.reset();
        } catch (err) {
            if (feedback) {
                feedback.innerHTML = `<div class="alert alert--error" role="alert">${escapeHtml(err.message)}</div>`;
            }
        } finally {
            delete form.dataset.submitting;
            setButtonLoading(submitBtn, false);
        }
    });
}

export function initCatalogAndPdp() {
    initCatalogViewToggle();
    initQuickView();
    initPdpGallery();
    initPdpVariants();
    initPdpQuantityAndBuyNow();
    initPdpReviewForm();
}
