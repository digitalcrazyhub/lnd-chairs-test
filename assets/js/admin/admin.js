import { initDrawersAndFab } from '../components/drawers.js';
import { closeModal, openModal } from '../components/modal.js';
import { initUi, setButtonLoading } from '../components/ui.js';
import { apiRequest, appUrl, assetUrl } from '../core/api.js';
import { formatInr } from '../core/currency.js';
import { lucideSvg } from '../core/dom.js';
import {
    getAdminPermissionsStore,
    getAdminResourcesStore,
    getAdminSettings,
    getAdminShippingStore,
    getAdminStaff,
    getCatalogCategories,
    getCatalogProducts,
    getOrdersStore,
    getQuotationsStore,
} from '../core/global-data.js';
import { mountAdminShell } from '../global/admin-shell.js';

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function showAdminToast(message, type = 'success') {
    const region = document.querySelector('[data-admin-toast-region]');
    if (!region || !message) {
        return;
    }
    const toast = document.createElement('div');
    toast.className = `admin-toast admin-toast--${type === 'error' ? 'error' : 'success'}`;
    toast.setAttribute('role', 'status');
    toast.innerHTML = `<span>${escapeHtml(message)}</span><button type="button" class="btn btn--ghost btn--icon" aria-label="Dismiss">${lucideSvg('x', 14)}</button>`;
    toast.querySelector('button')?.addEventListener('click', () => toast.remove());
    region.appendChild(toast);
    setTimeout(() => toast.remove(), 4200);
}

function downloadBlob(filename, content, mimeType = 'text/csv;charset=utf-8;') {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function initAdminShellAndSidebar() {
    const shell = document.querySelector('[data-admin-shell]');
    const collapseBtn = document.querySelector('[data-sidebar-collapse]');
    if (shell && localStorage.getItem('lnd_admin_sidebar_collapsed') === '1') {
        shell.classList.add('is-sidebar-collapsed');
    }
    collapseBtn?.addEventListener('click', () => {
        if (!shell) {
            return;
        }
        const collapsed = shell.classList.toggle('is-sidebar-collapsed');
        localStorage.setItem('lnd_admin_sidebar_collapsed', collapsed ? '1' : '0');
    });

    document.querySelectorAll('[data-nav-group-toggle]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const grp = btn.closest('.admin-nav-group');
            if (!grp) {
                return;
            }
            const open = grp.classList.toggle('is-open');
            btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        });
    });

    initDrawersAndFab();
}

function initConfirmDialog() {
    const modal = document.getElementById('admin-confirm-modal');
    if (!modal) {
        return;
    }
    const copyEl = modal.querySelector('[data-confirm-copy]');
    const acceptBtn = modal.querySelector('[data-confirm-accept]');
    let pendingForm = null;

    document.addEventListener('submit', (e) => {
        const form = e.target instanceof HTMLFormElement ? e.target : null;
        if (!form) {
            return;
        }
        const msg = form.getAttribute('data-confirm-message');
        if (!msg || form.dataset.confirmed === '1') {
            return;
        }
        e.preventDefault();
        pendingForm = form;
        if (copyEl) {
            copyEl.textContent = msg;
        }
        openModal(modal, e.submitter || form);
    });

    acceptBtn?.addEventListener('click', () => {
        const form = pendingForm;
        pendingForm = null;
        closeModal(modal);
        if (form) {
            form.dataset.confirmed = '1';
            if (typeof form.requestSubmit === 'function') {
                form.requestSubmit();
            } else {
                form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
            }
        }
    });
}

function syncDynamicProductsTable(table) {
    const isProductsPage = Boolean(document.getElementById('admin-bulk-products-form'));
    const tbody = table?.querySelector('tbody');
    if (!isProductsPage || !tbody) return;

    const allProducts = getCatalogProducts();
    const existingRows = new Map();
    tbody.querySelectorAll('tr[data-filter-row]').forEach((tr) => {
        const cb = tr.querySelector('[data-bulk-row-check]');
        if (cb) existingRows.set(Number(cb.value), tr);
    });

    allProducts.forEach((p) => {
        const row = existingRows.get(Number(p.id));
        const st = String(p.status || 'published').toLowerCase();
        const stLabel = st.charAt(0).toUpperCase() + st.slice(1);
        const stBadgeClass = `badge badge--${st === 'published' ? 'green' : (st === 'archived' ? 'red' : 'navy')}`;
        const stockBadgeClass = `badge badge--${p.stock_qty > 5 ? 'green' : (p.stock_qty > 0 ? 'blue' : 'red')}`;

        if (row) {
            row.setAttribute('data-category', p.category);
            row.setAttribute('data-status', st);
            row.setAttribute('data-price', String(p.price));
            row.setAttribute('data-stock', String(p.stock_qty));
            row.setAttribute('data-name', p.name.toLowerCase());
            const cells = row.querySelectorAll('td');
            if (cells[1]) {
                const strongEl = cells[1].querySelector('strong');
                if (strongEl) strongEl.textContent = p.name;
            }
            if (cells[2]) cells[2].textContent = p.sku;
            if (cells[3]) cells[3].textContent = p.category;
            if (cells[4]) {
                cells[4].innerHTML = `<strong>${escapeHtml(formatInr(p.price))}</strong><div class="form-hint">B2B: ${escapeHtml(formatInr(p.wholesale_price || Math.round(p.price * 0.85)))}</div>`;
            }
            if (cells[5]) {
                cells[5].innerHTML = `<span class="${stockBadgeClass}">${p.stock_qty} units</span>`;
            }
            if (cells[6]) {
                cells[6].innerHTML = `<span class="${stBadgeClass}">${stLabel}</span>`;
            }
        } else {
            const imgSrc = String(p.image || '').startsWith('.') || String(p.image || '').startsWith('http')
                ? p.image
                : assetUrl(String(p.image || 'img/products/prod-ergonomic.webp').replace(/^assets\//, ''));
            const tr = document.createElement('tr');
            tr.setAttribute('data-filter-row', '');
            tr.setAttribute('data-category', p.category);
            tr.setAttribute('data-status', st);
            tr.setAttribute('data-price', String(p.price));
            tr.setAttribute('data-stock', String(p.stock_qty));
            tr.setAttribute('data-name', p.name.toLowerCase());
            tr.innerHTML = `
                <td class="admin-col-check">
                    <input type="checkbox" form="admin-bulk-products-form" name="product_ids[]" value="${escapeHtml(p.id)}" aria-label="Select ${escapeHtml(p.name)}" data-bulk-row-check>
                </td>
                <td>
                    <div class="table-item-cell">
                        <img src="${escapeHtml(imgSrc)}" alt="" class="table-thumb" width="44" height="44">
                        <div>
                            <strong>${escapeHtml(p.name)}</strong>
                            <div class="form-hint">${escapeHtml(p.brand)} &bull; ${(p.variants || []).length} variant(s)</div>
                        </div>
                    </div>
                </td>
                <td class="text-mono">${escapeHtml(p.sku)}</td>
                <td>${escapeHtml(p.category)}</td>
                <td>
                    <strong>${escapeHtml(formatInr(p.price))}</strong>
                    <div class="form-hint">B2B: ${escapeHtml(formatInr(p.wholesale_price || Math.round(p.price * 0.85)))}</div>
                </td>
                <td><span class="${stockBadgeClass}">${escapeHtml(p.stock_qty)} units</span></td>
                <td><span class="${stBadgeClass}">${escapeHtml(stLabel)}</span></td>
                <td>
                    <div class="admin-btn-group">
                        <a href="../admin/product-form.html?id=${escapeHtml(p.id)}" class="btn btn--outline btn--sm" title="Edit product">${lucideSvg('edit-3', 14)} <span>Edit</span></a>
                        <a href="../product-detail.html?slug=${encodeURIComponent(p.slug)}" target="_blank" rel="noopener noreferrer" class="btn btn--ghost btn--sm" title="Preview on storefront">${lucideSvg('eye', 14)}</a>
                        <form action="../admin/products/${escapeHtml(p.id)}/delete.html" method="POST" data-confirm-message="Archive chair model '${escapeHtml(p.name)}' (${escapeHtml(p.sku)})?">
                            <button type="submit" class="btn btn--ghost btn--sm admin-text-danger" title="Archive product">${lucideSvg('trash-2', 14)}</button>
                        </form>
                    </div>
                </td>`;
            tbody.prepend(tr);
        }
    });
}

function initTableFilteringAndBulk() {
    const searchInputs = Array.from(document.querySelectorAll('[data-admin-table-filter]'));
    const table = document.querySelector('[data-admin-filterable-table]');
    const catSelect = document.querySelector('[data-admin-category-filter]');
    const statusSelect = document.querySelector('.admin-filter-bar select[name="status"]');
    const sortSelect = document.querySelector('.admin-filter-bar select[name="sort"]');
    const metaBadge = document.querySelector('.admin-filter-bar__meta .badge');

    if (table) {
        syncDynamicProductsTable(table);
        const tbody = table.querySelector('tbody');
        let rows = Array.from(table.querySelectorAll('[data-filter-row]'));

        const params = new URLSearchParams(window.location.search);
        const urlQ = (params.get('q') || '').trim();
        const urlCat = (params.get('category') || '').trim();
        const urlStatus = (params.get('status') || '').trim().toLowerCase();
        const urlSort = (params.get('sort') || '').trim();

        if (urlQ && searchInputs.length > 0) searchInputs.forEach((inp) => { inp.value = urlQ; });
        if (urlCat && catSelect) catSelect.value = urlCat;
        if (urlStatus && statusSelect) statusSelect.value = urlStatus;
        if (urlSort && sortSelect) sortSelect.value = urlSort;

        // Sync status pills on orders.html etc.
        document.querySelectorAll('.admin-pill-nav .admin-filter-pill').forEach((pill) => {
            const href = pill.getAttribute('href') || '';
            const pillStatus = (new URLSearchParams(href.split('?')[1] || '').get('status') || '').toLowerCase();
            pill.classList.toggle('is-active', pillStatus === urlStatus);
        });

        function applySort() {
            if (!sortSelect || !tbody) return;
            const mode = sortSelect.value;
            rows.sort((a, b) => {
                if (mode === 'price_asc') return Number(a.dataset.price || 0) - Number(b.dataset.price || 0);
                if (mode === 'price_desc') return Number(b.dataset.price || 0) - Number(a.dataset.price || 0);
                if (mode === 'stock_asc') return Number(a.dataset.stock || 0) - Number(b.dataset.stock || 0);
                if (mode === 'name_asc') return (a.dataset.name || '').localeCompare(b.dataset.name || '');
                const idA = Number(a.querySelector('[data-bulk-row-check]')?.value || 0);
                const idB = Number(b.querySelector('[data-bulk-row-check]')?.value || 0);
                return idB - idA;
            });
            rows.forEach((r) => tbody.appendChild(r));
        }

        function applyFilter(sourceInput) {
            const val = sourceInput ? sourceInput.value : (searchInputs[0]?.value || '');
            if (sourceInput) {
                searchInputs.forEach((inp) => {
                    if (inp !== sourceInput) inp.value = val;
                });
            }
            const query = val.trim().toLowerCase();
            const cat = catSelect ? catSelect.value.toLowerCase() : '';
            const st = statusSelect ? statusSelect.value.toLowerCase() : urlStatus;
            let visible = 0;

            rows.forEach((row) => {
                const text = row.textContent?.toLowerCase() || '';
                const rowCat = (row.getAttribute('data-category') || '').toLowerCase();
                const rowStatus = (row.getAttribute('data-status') || text).toLowerCase();
                const matchQ = query === '' || text.includes(query);
                const matchCat = cat === '' || rowCat === cat;
                const matchSt = st === '' || rowStatus.includes(st);
                const show = matchQ && matchCat && matchSt;
                row.classList.toggle('is-hidden', !show);
                if (show) visible++;
            });

            if (metaBadge) {
                const isModels = metaBadge.textContent.includes('Model');
                metaBadge.textContent = `${visible} ${isModels ? 'Model' : 'Record'}${visible === 1 ? '' : 's'}`;
            }
        }

        searchInputs.forEach((inp) => inp.addEventListener('input', () => applyFilter(inp)));
        catSelect?.addEventListener('change', () => applyFilter(searchInputs[0] || null));
        statusSelect?.addEventListener('change', () => applyFilter(searchInputs[0] || null));
        sortSelect?.addEventListener('change', () => { applySort(); applyFilter(searchInputs[0] || null); });

        if (urlSort) applySort();
        if (urlQ || urlCat || urlStatus) applyFilter(searchInputs[0] || null);
    }

    const selectAll = document.querySelector('[data-bulk-select-all]');
    const getRowChecks = () => Array.from(document.querySelectorAll('[data-bulk-row-check]'));
    const bulkBar = document.querySelector('[data-bulk-bar]');
    const bulkCount = document.querySelector('[data-bulk-count]');

    function syncBulkBar() {
        const checks = getRowChecks();
        const checked = checks.filter((cb) => cb.checked).length;
        if (bulkCount) bulkCount.textContent = String(checked);
        bulkBar?.classList.toggle('is-hidden', checked === 0);
        if (selectAll && checks.length > 0) {
            selectAll.checked = checked === checks.length;
        }
    }

    selectAll?.addEventListener('change', () => {
        getRowChecks().forEach((cb) => { cb.checked = selectAll.checked; });
        syncBulkBar();
    });
    document.addEventListener('change', (e) => {
        if (e.target instanceof Element && e.target.matches('[data-bulk-row-check]')) {
            syncBulkBar();
        }
    });

    const bulkForm = document.getElementById('admin-bulk-products-form');
    bulkForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const actionSel = bulkForm.querySelector('select[name="bulk_action"]');
        const actionVal = actionSel ? actionSel.value : '';
        const selected = getRowChecks().filter((cb) => cb.checked);
        if (!actionVal || selected.length === 0) {
            showAdminToast('Choose a bulk action and at least one product.', 'error');
            return;
        }
        const ids = selected.map((cb) => Number(cb.value));
        const submitBtn = bulkForm.querySelector('button[type="submit"]');
        setButtonLoading(submitBtn, true);
        try {
            await apiRequest('/admin/products/bulk', {
                method: 'POST',
                body: JSON.stringify({ bulk_action: actionVal, product_ids: ids }),
            });
            selected.forEach((cb) => {
                const tr = cb.closest('tr');
                if (tr) tr.setAttribute('data-status', actionVal);
                const badge = tr?.querySelector('td:nth-child(7) .badge');
                if (badge) {
                    badge.textContent = actionVal.charAt(0).toUpperCase() + actionVal.slice(1);
                    badge.className = `badge badge--${actionVal === 'published' ? 'green' : (actionVal === 'archived' ? 'red' : 'navy')}`;
                }
                cb.checked = false;
            });
            syncBulkBar();
            showAdminToast(`Updated ${selected.length} product(s) to "${actionVal}".`);
        } catch (err) {
            showAdminToast(err.message || 'Bulk update failed.', 'error');
        } finally {
            setButtonLoading(submitBtn, false);
        }
    });
}

function initProductEditor() {
    const form = document.querySelector('[data-admin-product-form]');
    if (!form) {
        return;
    }

    const params = new URLSearchParams(window.location.search);
    const editId = params.get('id') ? Number(params.get('id')) : null;
    if (editId) {
        const product = getCatalogProducts().find((p) => Number(p.id) === editId);
        if (product) {
            const h1 = document.querySelector('.admin-page-head h1');
            if (h1) h1.textContent = `Edit Product: ${product.name}`;
            const setVal = (sel, v) => {
                const el = form.querySelector(sel);
                if (el) el.value = v ?? '';
            };
            setVal('#prod-name', product.name);
            setVal('#prod-slug', product.slug);
            setVal('#prod-sku', product.sku);
            setVal('#prod-desc', product.description);
            setVal('#prod-mrp', product.compare_at_price);
            setVal('#prod-price', product.price);
            setVal('#prod-wholesale', product.wholesale_price || '');
            setVal('#prod-moq', product.wholesale_min_qty || 10);
            setVal('#prod-stock', product.stock_qty);
            setVal('#prod-cat', product.category_slug);
            setVal('#prod-brand', product.brand);
            setVal('#prod-material', product.material);
            setVal('#prod-status', product.status || 'published');
            setVal('#prod-meta-title', `${product.name} | LND Chairs Chennai`);
            setVal('#prod-meta-desc', product.description);

            const allowRzp = form.querySelector('#prod-allow-razorpay');
            const allowCod = form.querySelector('#prod-allow-cod');
            const methods = Array.isArray(product.allowed_payment_methods) ? product.allowed_payment_methods : ['razorpay', 'cod'];
            if (allowRzp) allowRzp.checked = methods.includes('razorpay');
            if (allowCod) allowCod.checked = methods.includes('cod');

            const submitSpan = form.querySelector('button[type="submit"] span');
            if (submitSpan) submitSpan.textContent = 'Update Product';

            const previewGrid = form.querySelector('[data-upload-preview-grid]');
            if (previewGrid && product.images) {
                previewGrid.innerHTML = product.images.map((img, idx) => `
                    <div class="upload-preview-card" data-preview-card>
                        <img src="${escapeHtml(img.src)}" alt="${escapeHtml(img.alt)}">
                        <div class="pdp-submeta-row">
                            <span class="badge ${idx === 0 ? 'badge--green' : 'badge--neutral'}">${idx === 0 ? 'Primary' : 'Angle'}</span>
                            <button type="button" class="btn btn--ghost btn--sm" data-remove-preview aria-label="Remove preview">${lucideSvg('x', 15)}</button>
                        </div>
                    </div>`).join('');
            }
            const matrixBody = form.querySelector('[data-variant-matrix-body]');
            if (matrixBody && product.variants) {
                matrixBody.innerHTML = product.variants.map((v) => {
                    const label = `${v.color_name} / ${v.model_name}`;
                    return `
                        <tr>
                            <td><input name="variant_skus[]" type="text" class="form-input text-mono" aria-label="Variant SKU for ${escapeHtml(label)}" value="${escapeHtml(v.sku)}"></td>
                            <td><input name="variant_labels[]" type="hidden" value="${escapeHtml(label)}">${escapeHtml(label)}</td>
                            <td><input name="variant_prices[]" type="number" class="form-input" aria-label="Variant price for ${escapeHtml(label)}" value="${escapeHtml(v.price)}"></td>
                            <td><input name="variant_stocks[]" type="number" class="form-input" aria-label="Variant stock for ${escapeHtml(label)}" value="${escapeHtml(v.stock_qty)}"></td>
                            <td><button type="button" class="btn btn--ghost btn--sm" data-remove-variant aria-label="Remove variant">${lucideSvg('x', 15)}</button></td>
                        </tr>`;
                }).join('');
            }
        }
    }

    const slugSource = form.querySelector('[data-slug-source]');
    const slugTarget = form.querySelector('[data-slug-target]');
    let slugTouched = slugTarget ? slugTarget.value.trim() !== '' : false;
    slugTarget?.addEventListener('input', () => { slugTouched = true; });
    slugSource?.addEventListener('input', () => {
        if (slugTouched || !slugTarget) {
            return;
        }
        slugTarget.value = slugSource.value
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '');
    });

    const descArea = form.querySelector('[data-editor-target]');
    form.querySelectorAll('[data-editor-insert]').forEach((btn) => {
        btn.addEventListener('click', () => {
            if (!descArea) {
                return;
            }
            const snippet = (btn.getAttribute('data-editor-insert') || '').replace(/\\n/g, '\n');
            descArea.value = descArea.value + snippet;
            descArea.focus();
        });
    });

    const uploadInput = form.querySelector('[data-upload-input]');
    const dropzone = form.querySelector('[data-upload-dropzone]');
    const previewGrid = form.querySelector('[data-upload-preview-grid]');

    function appendFiles(fileList) {
        if (!previewGrid || !fileList) {
            return;
        }
        for (const file of Array.from(fileList)) {
            if (!file.type.startsWith('image/')) {
                continue;
            }
            const displayUrl = URL.createObjectURL(file);
            const card = document.createElement('div');
            card.className = 'upload-preview-card';
            card.setAttribute('data-preview-card', '1');
            card.innerHTML = `
                <img src="${escapeHtml(displayUrl)}" alt="${escapeHtml(file.name)}">
                <div class="pdp-submeta-row">
                    <span class="badge badge--blue">Queued</span>
                    <button type="button" class="btn btn--ghost btn--sm" data-remove-preview aria-label="Remove preview">${lucideSvg('x', 15)}</button>
                </div>`;
            previewGrid.appendChild(card);
        }
    }

    uploadInput?.addEventListener('change', () => appendFiles(uploadInput.files));
    if (dropzone) {
        dropzone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropzone.classList.add('is-dragover');
        });
        dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
        dropzone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropzone.classList.remove('is-dragover');
            appendFiles(e.dataTransfer?.files);
        });
    }

    previewGrid?.addEventListener('click', (e) => {
        const btn = e.target instanceof Element ? e.target.closest('[data-remove-preview]') : null;
        const card = btn?.closest('[data-preview-card]');
        if (card) {
            const img = card.querySelector('img');
            if (img && img.src.startsWith('blob:')) {
                URL.revokeObjectURL(img.src);
            }
            card.remove();
        }
    });

    const genBtn = form.querySelector('[data-generate-variants]');
    const matrixBody = form.querySelector('[data-variant-matrix-body]');
    genBtn?.addEventListener('click', () => {
        if (!matrixBody) {
            return;
        }
        const colors = Array.from(form.querySelectorAll('[data-attr-color]:checked')).map((c) => c.value);
        const models = Array.from(form.querySelectorAll('[data-attr-model]:checked')).map((m) => m.value);
        const baseSku = (form.querySelector('#prod-sku')?.value.trim() || 'LND-NEW').toUpperCase();
        const basePrice = form.querySelector('#prod-price')?.value.trim() || '7490';
        const baseStock = form.querySelector('#prod-stock')?.value.trim() || '20';

        const cList = colors.length > 0 ? colors : ['Standard'];
        const mList = models.length > 0 ? models : ['Standard'];
        const rows = [];

        cList.forEach((c) => {
            mList.forEach((m) => {
                const code = (c.slice(0, 3) + '-' + m.slice(0, 3)).toUpperCase().replace(/[^A-Z0-9-]/g, '');
                const label = `${c} / ${m}`;
                rows.push(`
                    <tr>
                        <td><input name="variant_skus[]" type="text" class="form-input text-mono" aria-label="Variant SKU for ${escapeHtml(label)}" value="${escapeHtml(baseSku + '-' + code)}"></td>
                        <td><input name="variant_labels[]" type="hidden" value="${escapeHtml(label)}">${escapeHtml(label)}</td>
                        <td><input name="variant_prices[]" type="number" class="form-input" aria-label="Variant price for ${escapeHtml(label)}" value="${escapeHtml(basePrice)}"></td>
                        <td><input name="variant_stocks[]" type="number" class="form-input" aria-label="Variant stock for ${escapeHtml(label)}" value="${escapeHtml(baseStock)}"></td>
                        <td><button type="button" class="btn btn--ghost btn--sm" data-remove-variant aria-label="Remove variant">${lucideSvg('x', 15)}</button></td>
                    </tr>`);
            });
        });
        matrixBody.innerHTML = rows.join('');
        showAdminToast(`Generated ${rows.length} variation SKU row(s).`);
    });

    matrixBody?.addEventListener('click', (e) => {
        const btn = e.target instanceof Element ? e.target.closest('[data-remove-variant]') : null;
        btn?.closest('tr')?.remove();
    });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const feedback = document.querySelector('[data-admin-form-feedback]');
        const title = form.querySelector('#prod-name')?.value.trim() || '';
        const sku = form.querySelector('#prod-sku')?.value.trim() || '';
        const price = form.querySelector('#prod-price')?.value.trim() || '';
        const submitBtn = form.querySelector('button[type="submit"]');

        if (title === '' || sku === '' || price === '') {
            const msg = 'Please complete Product Title, Base SKU, and Selling Price.';
            if (feedback) {
                feedback.innerHTML = `<div class="alert alert--error" role="alert">${msg}</div>`;
            }
            showAdminToast(msg, 'error');
            return;
        }

        setButtonLoading(submitBtn, true);
        try {
            const fd = new FormData(form);
            const payload = {};
            fd.forEach((v, k) => { payload[k] = v; });
            payload.allow_razorpay = form.querySelector('#prod-allow-razorpay')?.checked ? '1' : '0';
            payload.allow_cod = form.querySelector('#prod-allow-cod')?.checked ? '1' : '0';
            if (editId) payload.id = editId;
            const data = await apiRequest('/admin/products', {
                method: 'POST',
                body: JSON.stringify(payload),
            });
            if (feedback) {
                feedback.innerHTML = `<div class="alert alert--success" role="status">${escapeHtml(data.message || 'Product saved.')}</div>`;
            }
            showAdminToast(data.message || 'Product saved.');
        } catch (err) {
            if (feedback) {
                feedback.innerHTML = `<div class="alert alert--error" role="alert">${escapeHtml(err.message)}</div>`;
            }
            showAdminToast(err.message, 'error');
        } finally {
            setButtonLoading(submitBtn, false);
        }
    });
}

function parseCsvLines(text) {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) return [];
    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
    return lines.slice(1).map((line, idx) => {
        const cols = line.split(',').map((c) => c.trim());
        const obj = { row: idx + 2 };
        headers.forEach((h, i) => { obj[h] = cols[i] ?? ''; });
        return obj;
    });
}

function initBulkImportUi() {
    const root = document.querySelector('[data-import-root]');
    const dropzone = document.querySelector('[data-import-dropzone]');
    const fileInput = document.querySelector('[data-import-file-input]');
    const fileLabel = document.querySelector('[data-import-filename]');
    const dupModeSelect = document.querySelector('[data-import-dup-mode]');
    const previewBtn = document.querySelector('[data-run-import-preview]');
    const commitBtn = document.querySelector('[data-simulate-import-commit]');
    const previewBody = document.querySelector('[data-import-preview-body]');
    const resultBody = document.querySelector('[data-import-result-body]');

    if (!root) {
        return;
    }

    let droppedFile = null;

    function selectFile(file) {
        if (!file) return;
        droppedFile = file;
        if (fileLabel) {
            fileLabel.textContent = `Selected: ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`;
        }
    }

    fileInput?.addEventListener('change', () => selectFile(fileInput.files?.[0]));
    if (dropzone) {
        dropzone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropzone.classList.add('is-dragover');
        });
        dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
        dropzone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropzone.classList.remove('is-dragover');
            const f = e.dataTransfer?.files?.[0];
            if (f) selectFile(f);
        });
    }

    async function validateSelectedSheet() {
        const file = droppedFile || fileInput?.files?.[0];
        if (!file) {
            if (resultBody) {
                resultBody.innerHTML = '<div class="alert alert--error" role="alert">Please choose a CSV file first (download the CSV template above to test).</div>';
            }
            return null;
        }
        if (/\.xlsx$/i.test(file.name)) {
            if (resultBody) {
                resultBody.innerHTML = '<div class="alert alert--warning" role="alert">Binary .xlsx files require server parsing. Please export your sheet as <strong>.csv (UTF-8)</strong> or test with the Download CSV Template button above.</div>';
            }
            return null;
        }
        const rawText = await file.text();
        const rows = parseCsvLines(rawText);
        const existingSkus = new Set(getCatalogProducts().map((p) => p.sku.toUpperCase()));
        const validCats = new Set(getCatalogCategories().map((c) => c.slug.toLowerCase()));
        const dupMode = dupModeSelect ? dupModeSelect.value : 'skip';

        const valid_rows = [];
        const update_rows = [];
        const duplicate_rows = [];
        const error_rows = [];

        rows.forEach((r) => {
            const sku = (r.sku || '').toUpperCase();
            const name = r.name || '';
            const cat = (r.category_slug || '').toLowerCase();
            const price = Number(r.selling_price || 0);
            const stock = Number(r.stock_qty || 0);

            if (!sku || !name || price <= 0 || (cat && !validCats.has(cat))) {
                error_rows.push({ row: r.row, sku: sku || '—', name: name || '—', reason: 'Missing SKU/name, invalid price, or unknown category_slug' });
            } else if (existingSkus.has(sku)) {
                if (dupMode === 'update') {
                    update_rows.push({ row: r.row, sku, name, category_slug: cat || 'ergonomic-work-chairs', selling_price: price, stock_qty: stock });
                } else {
                    duplicate_rows.push({ row: r.row, sku, name, reason: 'SKU already exists in catalogue' });
                }
            } else {
                valid_rows.push({ row: r.row, sku, name, category_slug: cat || 'ergonomic-work-chairs', selling_price: price, stock_qty: stock });
            }
        });

        return { total_rows: rows.length, valid_rows, update_rows, duplicate_rows, error_rows };
    }

    previewBtn?.addEventListener('click', async () => {
        setButtonLoading(previewBtn, true);
        try {
            const p = await validateSelectedSheet();
            if (!p) return;
            document.querySelector('[data-import-stat-total]').textContent = String(p.total_rows);
            document.querySelector('[data-import-stat-valid]').textContent = String(p.valid_rows.length + p.update_rows.length);
            document.querySelector('[data-import-stat-issues]').textContent = String(p.duplicate_rows.length + p.error_rows.length);

            if (previewBody) {
                const trs = [];
                p.valid_rows.slice(0, 25).forEach((r) => {
                    trs.push(`<tr><td>${r.row}</td><td class="text-mono">${escapeHtml(r.sku)}</td><td>${escapeHtml(r.name)}</td><td>${escapeHtml(r.category_slug)}</td><td>₹${r.selling_price}</td><td>${r.stock_qty}</td><td><span class="badge badge--green">VALID</span></td><td class="text-muted">Ready to create</td></tr>`);
                });
                p.update_rows.slice(0, 25).forEach((r) => {
                    trs.push(`<tr><td>${r.row}</td><td class="text-mono">${escapeHtml(r.sku)}</td><td>${escapeHtml(r.name)}</td><td>${escapeHtml(r.category_slug)}</td><td>₹${r.selling_price}</td><td>${r.stock_qty}</td><td><span class="badge badge--blue">UPDATE</span></td><td class="text-muted">Update existing SKU</td></tr>`);
                });
                p.duplicate_rows.slice(0, 25).forEach((r) => {
                    trs.push(`<tr><td>${r.row}</td><td class="text-mono">${escapeHtml(r.sku)}</td><td>${escapeHtml(r.name)}</td><td>—</td><td>—</td><td>—</td><td><span class="badge badge--blue">DUPLICATE</span></td><td class="text-muted">${escapeHtml(r.reason)}</td></tr>`);
                });
                p.error_rows.slice(0, 25).forEach((r) => {
                    trs.push(`<tr><td>${r.row}</td><td class="text-mono">${escapeHtml(r.sku)}</td><td>${escapeHtml(r.name)}</td><td>—</td><td>—</td><td>—</td><td><span class="badge badge--red">ERROR</span></td><td class="text-muted">${escapeHtml(r.reason)}</td></tr>`);
                });
                previewBody.innerHTML = trs.join('') || '<tr><td colspan="8" class="text-muted">No rows parsed.</td></tr>';
            }

            if (resultBody) {
                resultBody.innerHTML = `<div class="alert alert--info" role="status">Dry-run validated <strong>${p.total_rows}</strong> row(s). New: ${p.valid_rows.length}, Updates: ${p.update_rows.length}, Duplicates: ${p.duplicate_rows.length}, Errors: ${p.error_rows.length}.</div>`;
            }
            showAdminToast('Dry-run validation complete.');
        } finally {
            setButtonLoading(previewBtn, false);
        }
    });

    commitBtn?.addEventListener('click', async () => {
        setButtonLoading(commitBtn, true);
        try {
            const p = await validateSelectedSheet();
            if (!p) return;
            const res = await apiRequest('/admin/imports/commit', {
                method: 'POST',
                body: JSON.stringify({ rows: [...p.valid_rows, ...p.update_rows] }),
            });
            if (resultBody) {
                resultBody.innerHTML = `
                    <div class="alert alert--success" role="status">
                        <div class="alert__content">
                            <strong class="alert__title">Bulk Import Complete (Job #104 Saved to Catalogue)</strong>
                            <span>Created: <strong>${res.created ?? p.valid_rows.length}</strong> &bull; Updated by SKU: <strong>${res.updated ?? p.update_rows.length}</strong> &bull; Skipped Duplicates: <strong>${p.duplicate_rows.length}</strong> &bull; Errors: <strong>${p.error_rows.length}</strong>.</span>
                        </div>
                    </div>`;
            }
            showAdminToast(`Committed ${p.valid_rows.length + p.update_rows.length} product(s).`);
        } finally {
            setButtonLoading(commitBtn, false);
        }
    });
}

function initAdminTabsAndForms() {
    const tabRoot = document.querySelector('[data-admin-tabs]');
    if (tabRoot) {
        const buttons = tabRoot.querySelectorAll('[data-tab-target]');
        const panels = tabRoot.querySelectorAll('[data-tab-panel]');
        buttons.forEach((btn) => {
            btn.addEventListener('click', () => {
                const targetId = btn.getAttribute('data-tab-target');
                buttons.forEach((b) => {
                    const active = b === btn;
                    b.classList.toggle('is-active', active);
                    b.setAttribute('aria-selected', active ? 'true' : 'false');
                });
                panels.forEach((p) => {
                    p.classList.toggle('is-hidden', p.getAttribute('data-tab-panel') !== targetId);
                });
            });
        });
    }

    const settingsForm = document.querySelector('[data-admin-settings-form]');
    if (settingsForm) {
        const cfg = getAdminSettings();
        Object.entries(cfg).forEach(([k, v]) => {
            const el = settingsForm.querySelector(`[name="${k}"]:not([type="hidden"])`);
            if (!el) return;
            if (el.type === 'checkbox') el.checked = String(v) === '1';
            else el.value = v ?? '';
        });
    }

    document.querySelectorAll('[data-admin-settings-form], [data-admin-login-form]').forEach((form) => {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const feedback = document.querySelector('[data-admin-form-feedback]');
            const btn = form.querySelector('button[type="submit"]');
            if (typeof form.checkValidity === 'function' && !form.checkValidity()) {
                form.querySelectorAll('input, select, textarea').forEach((inp) => {
                    const wrap = inp.closest('.form-field');
                    if (wrap && typeof inp.checkValidity === 'function') {
                        wrap.classList.toggle('is-invalid', !inp.checkValidity());
                    }
                });
                if (feedback) {
                    feedback.innerHTML = '<div class="alert alert--error" role="alert">Please enter all required valid fields before submitting.</div>';
                }
                return;
            }
            setButtonLoading(btn, true);
            try {
                const fd = new FormData(form);
                const payload = {};
                fd.forEach((v, k) => { payload[k] = v; });
                form.querySelectorAll('input[type="checkbox"]').forEach((chk) => {
                    if (chk.name) payload[chk.name] = chk.checked ? '1' : '0';
                });
                const route = form.hasAttribute('data-admin-login-form') ? '/admin/login' : '/admin/settings';
                const data = await apiRequest(route, { method: 'POST', body: JSON.stringify(payload) });
                if (feedback && data.message) {
                    feedback.innerHTML = `<div class="alert alert--success" role="status">${escapeHtml(data.message)}</div>`;
                    showAdminToast(data.message);
                }
                if (data.redirect) {
                    window.location.assign(appUrl(data.redirect || '/admin'));
                }
            } catch (err) {
                if (feedback) {
                    feedback.innerHTML = `<div class="alert alert--error" role="alert">${escapeHtml(err.message)}</div>`;
                }
                showAdminToast(err.message, 'error');
            } finally {
                setButtonLoading(btn, false);
            }
        });
    });

    // Hydrate Admin Users & Permissions (admin/users.html)
    function hydrateAdminUsersPage() {
        const staffTable = document.querySelector('form[action*="admin/users/"]')?.closest('table');
        const staffBody = staffTable?.querySelector('tbody');
        if (staffBody) {
            const staff = getAdminStaff();
            const roleBadgeMap = { super_admin: 'green', catalog_manager: 'navy', sales_ops: 'blue' };
            staffBody.innerHTML = staff.map((u) => {
                const badgeClr = roleBadgeMap[u.role_slug] || 'navy';
                return `
                    <tr>
                        <td><strong>${escapeHtml(u.full_name)}</strong></td>
                        <td>${escapeHtml(u.email)}</td>
                        <td><span class="badge badge--${badgeClr}">${escapeHtml(u.role_name)}</span></td>
                        <td class="text-muted">${escapeHtml(u.last_login_at || 'Recently')}</td>
                        <td>
                            <form action="${escapeHtml(appUrl(`/admin/users/${u.id}/update`))}" method="POST" class="admin-btn-group">
                                <select name="role_slug" class="form-select" aria-label="Role for ${escapeHtml(u.full_name)}">
                                    <option value="super_admin"${u.role_slug === 'super_admin' ? ' selected' : ''}>Super Admin</option>
                                    <option value="catalog_manager"${u.role_slug === 'catalog_manager' ? ' selected' : ''}>Catalog Manager</option>
                                    <option value="sales_ops"${u.role_slug === 'sales_ops' ? ' selected' : ''}>Sales &amp; Order Ops</option>
                                </select>
                                <select name="status" class="form-select" aria-label="Status for ${escapeHtml(u.full_name)}">
                                    <option value="active"${u.status === 'active' ? ' selected' : ''}>Active</option>
                                    <option value="inactive"${u.status === 'inactive' ? ' selected' : ''}>Inactive</option>
                                    <option value="suspended"${u.status === 'suspended' ? ' selected' : ''}>Suspended</option>
                                </select>
                                <button type="submit" class="btn btn--outline btn--sm">Save</button>
                            </form>
                        </td>
                    </tr>`;
            }).join('');
        }

        const permForm = document.querySelector('form[action*="roles/permissions"]');
        const savedPerms = getAdminPermissionsStore();
        if (permForm && savedPerms && typeof savedPerms === 'object') {
            permForm.querySelectorAll('input[type="checkbox"][name^="matrix["]').forEach((chk) => {
                const m = chk.name.match(/^matrix\[([^\]]+)\]/);
                if (!m) return;
                const roleKey = m[1];
                const allowedList = Array.isArray(savedPerms[roleKey]) ? savedPerms[roleKey] : [];
                chk.checked = allowedList.includes(chk.value);
            });
        }
    }
    hydrateAdminUsersPage();

    // Hydrate Admin Shipping PIN Rules, Methods & Shipments (admin/shipping.html)
    function hydrateAdminShippingPage() {
        const pinForm = document.querySelector('form[action*="shipping/pincodes/save"]');
        const methodForm = document.querySelector('form[action*="shipping/methods/save"]');
        if (!pinForm && !methodForm) {
            return;
        }
        const shipStore = getAdminShippingStore();
        if (pinForm) {
            const pinTableBody = pinForm.closest('section')?.querySelector('table.data-table tbody');
            if (pinTableBody && Array.isArray(shipStore.pincodes)) {
                pinTableBody.innerHTML = shipStore.pincodes.map((rule) => `
                    <tr>
                        <td class="text-mono">${escapeHtml(rule.pincode)}</td>
                        <td>${escapeHtml(rule.district)}</td>
                        <td>${escapeHtml(rule.zone)}</td>
                        <td><span class="badge ${rule.serviceable ? 'badge--green' : 'badge--red'}">${rule.serviceable ? 'Serviceable' : 'Non-Serviceable'}</span></td>
                        <td>
                            <form action="${escapeHtml(appUrl('/admin/shipping/pincodes/delete'))}" method="POST" data-confirm-message="Remove PIN rule ${escapeHtml(rule.pincode)}?">
                                <input type="hidden" name="pincode" value="${escapeHtml(rule.pincode)}">
                                <button type="submit" class="btn btn--ghost btn--sm admin-text-danger">Remove</button>
                            </form>
                        </td>
                    </tr>`).join('');
            }
        }
        if (methodForm && shipStore.methods) {
            const carrier = methodForm.querySelector('[name="default_carrier"]');
            const pickup = methodForm.querySelector('[name="warehouse_pickup_enabled"]');
            const express = methodForm.querySelector('[name="express_chennai_enabled"]');
            const expFee = methodForm.querySelector('[name="express_chennai_fee"]');
            if (carrier && shipStore.methods.default_carrier !== undefined) carrier.value = shipStore.methods.default_carrier;
            if (pickup) pickup.checked = String(shipStore.methods.warehouse_pickup_enabled ?? '1') === '1';
            if (express) express.checked = String(shipStore.methods.express_chennai_enabled ?? '1') === '1';
            if (expFee && shipStore.methods.express_chennai_fee !== undefined) expFee.value = shipStore.methods.express_chennai_fee;
        }
        const shipForms = document.querySelectorAll('form[action*="shipping/shipments/update"]');
        if (shipForms.length > 0) {
            const orders = getOrdersStore();
            shipForms.forEach((sForm) => {
                const ordNo = sForm.querySelector('[name="order_number"]')?.value || '';
                const tr = sForm.closest('tr');
                const saved = shipStore.shipments?.[ordNo] || orders.find((o) => o.order_number === ordNo);
                if (!saved) return;
                const stVal = saved.status || saved.order_status || '';
                const stLabel = saved.status_label || (stVal ? stVal.charAt(0).toUpperCase() + stVal.slice(1) : '');
                const trackCode = saved.tracking_code ?? '';
                const trackInp = sForm.querySelector('[name="tracking_code"]');
                const stSel = sForm.querySelector('[name="status"]');
                if (trackInp && trackCode) trackInp.value = trackCode;
                if (stSel && stVal && stSel.querySelector(`option[value="${stVal}"]`)) stSel.value = stVal;
                const badge = tr?.querySelector('td:nth-child(4) .badge');
                if (badge && stLabel) {
                    badge.textContent = stLabel;
                    badge.className = `badge badge--${stVal === 'delivered' ? 'green' : 'blue'}`;
                }
            });
        }
    }
    hydrateAdminShippingPage();

    // Catch all remaining admin POST forms (logout, delete/archive, status updates, users/roles, shipping)
    document.addEventListener('submit', async (e) => {
        const form = e.target instanceof HTMLFormElement ? e.target : null;
        if (!form || e.defaultPrevented) return;
        const method = (form.getAttribute('method') || 'GET').toUpperCase();
        if (method !== 'POST') return;
        if (
            form.hasAttribute('data-admin-product-form')
            || form.hasAttribute('data-admin-settings-form')
            || form.hasAttribute('data-admin-login-form')
            || form.hasAttribute('data-admin-modal-form')
            || form.hasAttribute('data-admin-ord-status-form')
            || form.hasAttribute('data-admin-q-status-form')
            || form.id === 'admin-bulk-products-form'
        ) {
            return;
        }
        e.preventDefault();
        if (form.dataset.submitting === '1') return;

        const action = form.getAttribute('action') || '';
        const btn = form.querySelector('button[type="submit"]');
        const fb = document.querySelector('[data-admin-form-feedback]');
        const modalFb = form.querySelector('[data-admin-modal-feedback]');
        if (modalFb) modalFb.innerHTML = '';
        form.dataset.submitting = '1';
        setButtonLoading(btn, true);

        try {
            if (action.includes('logout')) {
                await apiRequest('/admin/logout', { method: 'POST' });
                window.location.assign(appUrl('/admin/login'));
                return;
            }

            if (action.includes('roles/permissions')) {
                const matrix = {};
                form.querySelectorAll('input[type="checkbox"][name^="matrix["]').forEach((chk) => {
                    const m = chk.name.match(/^matrix\[([^\]]+)\]/);
                    if (!m) return;
                    if (!matrix[m[1]]) matrix[m[1]] = [];
                    if (chk.checked) matrix[m[1]].push(chk.value);
                });
                const res = await apiRequest('/admin/roles/permissions', {
                    method: 'POST',
                    body: JSON.stringify({ matrix }),
                });
                if (fb) fb.innerHTML = `<div class="alert alert--success" role="status">${escapeHtml(res.message)}</div>`;
                showAdminToast(res.message);
                return;
            }

            const fd = new FormData(form);
            const payload = {};
            fd.forEach((v, k) => { payload[k] = v; });
            form.querySelectorAll('input[type="checkbox"]').forEach((chk) => {
                if (chk.name && !chk.name.startsWith('matrix[')) {
                    payload[chk.name] = chk.checked ? '1' : '';
                }
            });

            const res = await apiRequest(action || '/admin/action', {
                method: 'POST',
                body: JSON.stringify(payload),
            });

            if (/products\/\d+\/delete/.test(action)) {
                const tr = form.closest('tr');
                if (tr) {
                    tr.setAttribute('data-status', 'archived');
                    const badge = tr.querySelector('td:nth-child(7) .badge');
                    if (badge) {
                        badge.textContent = 'Archived';
                        badge.className = 'badge badge--red';
                    }
                }
            } else if (/pincodes\/delete/.test(action) || /pincodes\/save/.test(action) || /methods\/save/.test(action) || /shipments\/update/.test(action)) {
                hydrateAdminShippingPage();
                if (/pincodes\/save/.test(action)) form.reset();
            } else if (action.includes('/admin/users')) {
                hydrateAdminUsersPage();
                if (!action.includes('/update')) form.reset();
            }

            const msg = res.message || 'Action processed cleanly.';
            if (fb) fb.innerHTML = `<div class="alert alert--success" role="status">${escapeHtml(msg)}</div>`;
            showAdminToast(msg);
            const modal = form.closest('.modal-backdrop');
            if (modal) {
                closeModal(modal);
            }
        } catch (err) {
            const msg = err.message || 'Unable to complete action.';
            if (modalFb) modalFb.innerHTML = `<div class="alert alert--error" role="alert">${escapeHtml(msg)}</div>`;
            else if (fb) fb.innerHTML = `<div class="alert alert--error" role="alert">${escapeHtml(msg)}</div>`;
            showAdminToast(msg, 'error');
        } finally {
            delete form.dataset.submitting;
            setButtonLoading(btn, false);
        }
    });
}

const RESOURCE_TABLE_SCHEMAS = {
    attributes: {
        prefill: (c) => [c[0], c[1], c[2]],
        applyRow: (tr, vals) => {
            const c = tr.querySelectorAll('td');
            if (c[0]) c[0].innerHTML = `<strong>${escapeHtml(vals[0])}</strong>`;
            if (c[1]) c[1].textContent = vals[1];
            if (c[2]) c[2].textContent = vals[2];
        },
        makeRowCells: (vals) => [
            `<strong>${escapeHtml(vals[0])}</strong>`,
            escapeHtml(vals[1]),
            escapeHtml(vals[2]),
            '<span class="badge badge--green">Yes</span>',
            '<span class="badge badge--green">Active</span>',
        ],
    },
    banners: {
        prefill: (c) => [c[1], c[3], c[2], c[0]],
        applyRow: (tr, vals) => {
            const c = tr.querySelectorAll('td');
            if (c[0]) c[0].textContent = vals[3];
            if (c[1]) c[1].innerHTML = `<strong>${escapeHtml(vals[0])}</strong>`;
            if (c[2]) c[2].innerHTML = `<span class="text-mono">${escapeHtml(vals[2])}</span>`;
            if (c[3]) c[3].textContent = vals[1];
        },
        makeRowCells: (vals) => [
            escapeHtml(vals[3] || '1'),
            `<strong>${escapeHtml(vals[0])}</strong>`,
            `<span class="text-mono">${escapeHtml(vals[2])}</span>`,
            escapeHtml(vals[1]),
            '<span class="badge badge--green">Published</span>',
        ],
    },
    brands: {
        prefill: (c) => [c[0], c[1], c[2]],
        applyRow: (tr, vals) => {
            const c = tr.querySelectorAll('td');
            if (c[0]) c[0].innerHTML = `<strong>${escapeHtml(vals[0])}</strong>`;
            if (c[1]) c[1].innerHTML = `<span class="text-mono">${escapeHtml(vals[1])}</span>`;
            if (c[2]) c[2].textContent = vals[2];
        },
        makeRowCells: (vals) => [
            `<strong>${escapeHtml(vals[0])}</strong>`,
            `<span class="text-mono">${escapeHtml(vals[1])}</span>`,
            escapeHtml(vals[2]),
            '0',
            '<span class="badge badge--green">Active</span>',
        ],
    },
    categories: {
        prefill: (c, tr) => [c[1], c[2], c[3], tr.dataset.description || 'Core office and commercial seating category'],
        applyRow: (tr, vals) => {
            const c = tr.querySelectorAll('td');
            if (c[1]) c[1].innerHTML = `<strong>${escapeHtml(vals[0])}</strong>`;
            if (c[2]) c[2].innerHTML = `<span class="text-mono">${escapeHtml(vals[1])}</span>`;
            if (c[3]) c[3].textContent = vals[2];
            tr.dataset.description = vals[3];
        },
        makeRowCells: (vals, tbody) => [
            `<span class="text-mono">#${tbody.querySelectorAll('tr').length + 1}</span>`,
            `<strong>${escapeHtml(vals[0])}</strong>`,
            `<span class="text-mono">${escapeHtml(vals[1])}</span>`,
            escapeHtml(vals[2]),
            '0 SKUs',
            '<span class="badge badge--green">Active</span>',
        ],
    },
    coupons: {
        prefill: (c, tr) => [c[0], c[1], c[2], c[3], tr.dataset.expiry || '2026-12-31'],
        applyRow: (tr, vals) => {
            const c = tr.querySelectorAll('td');
            if (c[0]) c[0].innerHTML = `<strong class="text-mono">${escapeHtml(vals[0].toUpperCase())}</strong>`;
            if (c[1]) c[1].textContent = vals[1];
            if (c[2]) c[2].textContent = vals[2];
            if (c[3]) c[3].textContent = vals[3];
            tr.dataset.expiry = vals[4];
        },
        makeRowCells: (vals) => [
            `<strong class="text-mono">${escapeHtml(vals[0].toUpperCase())}</strong>`,
            escapeHtml(vals[1]),
            escapeHtml(vals[2]),
            escapeHtml(vals[3]),
            '0 / 200',
            '<span class="badge badge--green">Active</span>',
        ],
    },
    customers: {
        prefill: (c, tr) => [c[0], c[1], c[2], tr.dataset.company || 'Tamil Nadu Buyer'],
        applyRow: (tr, vals) => {
            const c = tr.querySelectorAll('td');
            if (c[0]) c[0].innerHTML = `<strong>${escapeHtml(vals[0])}</strong>`;
            if (c[1]) {
                const badge = c[1].querySelector('.badge');
                if (badge) badge.textContent = vals[1];
                else c[1].textContent = vals[1];
            }
            if (c[2]) c[2].textContent = vals[2];
            tr.dataset.company = vals[3];
        },
        makeRowCells: (vals) => [
            `<strong>${escapeHtml(vals[0])}</strong>`,
            `<span class="badge badge--blue">${escapeHtml(vals[1])}</span>`,
            escapeHtml(vals[2]),
            'Chennai',
            '0',
            '₹0',
        ],
    },
    inventory: {
        prefill: (c, tr) => [c[0], 'Restock', '10', tr.dataset.reason || 'Warehouse stock adjustment'],
        applyRow: (tr, vals) => {
            const c = tr.querySelectorAll('td');
            const delta = Number(String(vals[2]).replace(/[^-\d]/g, '')) || 0;
            const curOnHand = Number(String(c[2]?.textContent || '0').replace(/\D+/g, '')) || 0;
            const curRes = Number(String(c[3]?.textContent || '0').replace(/\D+/g, '')) || 0;
            const threshold = Number(String(c[5]?.textContent || '8').replace(/\D+/g, '')) || 8;
            const isDeduct = /adjust|remove|deduct|damage/i.test(vals[1]) && delta > 0;
            const nextOnHand = Math.max(0, isDeduct ? curOnHand - delta : curOnHand + delta);
            const nextAvail = Math.max(0, nextOnHand - curRes);
            if (c[0]) c[0].textContent = vals[0];
            if (c[2]) c[2].innerHTML = `<strong>${nextOnHand}</strong>`;
            if (c[4]) c[4].innerHTML = `<strong>${nextAvail}</strong>`;
            if (c[6]) {
                const low = nextAvail <= threshold;
                c[6].innerHTML = `<span class="badge badge--${low ? 'red' : 'green'}">${low ? 'Low Stock' : 'Healthy'}</span>`;
            }
            tr.dataset.reason = vals[3];
        },
        makeRowCells: (vals) => {
            const qty = Math.max(0, Number(String(vals[2]).replace(/\D+/g, '')) || 0);
            const low = qty <= 8;
            return [
                `<span class="text-mono">${escapeHtml(vals[0])}</span>`,
                escapeHtml(vals[3] || vals[1]),
                `<strong>${qty}</strong>`,
                '0',
                `<strong>${qty}</strong>`,
                '8',
                `<span class="badge badge--${low ? 'red' : 'green'}">${low ? 'Low Stock' : 'Healthy'}</span>`,
            ];
        },
    },
    quotations: {
        prefill: (c) => [c[1], c[2], '0', c[3]],
        applyRow: (tr, vals) => {
            const c = tr.querySelectorAll('td');
            if (c[1]) c[1].textContent = vals[0];
            const sub = Number(String(vals[1]).replace(/[^\d.]/g, '')) || 0;
            const fr = Number(String(vals[2]).replace(/[^\d.]/g, '')) || 0;
            if (c[2] && sub + fr > 0) c[2].innerHTML = `<strong>${escapeHtml(formatInr(sub + fr))}</strong>`;
            if (c[3]) c[3].textContent = vals[3];
        },
        makeRowCells: (vals, tbody) => {
            const sub = Number(String(vals[1]).replace(/[^\d.]/g, '')) || 0;
            const fr = Number(String(vals[2]).replace(/[^\d.]/g, '')) || 0;
            const qNo = `LND-RFQ-2026-0${45 + tbody.querySelectorAll('tr').length}`;
            return [
                `<a href="${escapeHtml(appUrl('/admin/quotation-detail'))}?quote=${encodeURIComponent(qNo)}" class="text-link text-mono"><strong>${qNo}</strong></a>`,
                escapeHtml(vals[0]),
                `<strong>${escapeHtml(formatInr(sub + fr))}</strong>`,
                escapeHtml(vals[3]),
                '<span class="badge badge--blue">Sent</span>',
            ];
        },
    },
    returns: {
        prefill: (c) => [c[1], c[3], c[4], c[5]],
        applyRow: (tr, vals) => {
            const c = tr.querySelectorAll('td');
            if (c[1]) c[1].innerHTML = `<span class="text-mono">${escapeHtml(vals[0])}</span>`;
            if (c[3]) c[3].textContent = vals[1];
            if (c[4]) c[4].textContent = vals[2];
            if (c[5]) {
                const st = vals[3] || 'Approved';
                const cls = /reject|cancel/i.test(st) ? 'red' : (/pending|open/i.test(st) ? 'blue' : 'green');
                c[5].innerHTML = `<span class="badge badge--${cls}">${escapeHtml(st)}</span>`;
            }
        },
        makeRowCells: (vals, tbody) => {
            const st = vals[3] || 'Pending';
            const cls = /reject|cancel/i.test(st) ? 'red' : (/approved|resolved/i.test(st) ? 'green' : 'blue');
            return [
                `<span class="text-mono">RMA-2026-0${15 + tbody.querySelectorAll('tr').length}</span>`,
                `<span class="text-mono">${escapeHtml(vals[0])}</span>`,
                'Customer',
                escapeHtml(vals[1]),
                escapeHtml(vals[2]),
                `<span class="badge badge--${cls}">${escapeHtml(st)}</span>`,
            ];
        },
    },
    reviews: {
        prefill: (c, tr, rowIndex) => [tr.dataset.reviewId || `REV-${rowIndex + 1}`, c[4], tr.dataset.adminReply || ''],
        applyRow: (tr, vals) => {
            const c = tr.querySelectorAll('td');
            tr.dataset.reviewId = vals[0];
            tr.dataset.adminReply = vals[2];
            const st = /hide|hidden|reject/i.test(vals[1]) ? 'Hidden' : 'Approved';
            if (c[4]) c[4].innerHTML = `<span class="badge badge--${st === 'Approved' ? 'green' : 'red'}">${st}</span>`;
        },
        makeRowCells: (vals) => {
            const st = /hide|hidden|reject/i.test(vals[1]) ? 'Hidden' : 'Approved';
            return [
                'LND Ergonomic Series',
                'Verified Buyer',
                '5 / 5',
                escapeHtml(vals[2] || 'Moderated customer review'),
                `<span class="badge badge--${st === 'Approved' ? 'green' : 'red'}">${st}</span>`,
            ];
        },
    },
    shipping: {
        prefill: (c) => [c[0], c[1], c[2], c[3], c[4]],
        applyRow: (tr, vals) => {
            const c = tr.querySelectorAll('td');
            vals.forEach((v, idx) => {
                if (c[idx]) c[idx].textContent = v;
            });
        },
        makeRowCells: (vals) => [
            escapeHtml(vals[0]),
            escapeHtml(vals[1]),
            escapeHtml(vals[2]),
            escapeHtml(vals[3]),
            escapeHtml(vals[4]),
            '<span class="badge badge--green">Enabled</span>',
        ],
    },
    subcategories: {
        prefill: (c) => [c[0], c[1], c[2], '1'],
        applyRow: (tr, vals) => {
            const c = tr.querySelectorAll('td');
            if (c[0]) c[0].innerHTML = `<strong>${escapeHtml(vals[0])}</strong>`;
            if (c[1]) c[1].textContent = vals[1];
            if (c[2]) c[2].innerHTML = `<span class="text-mono">${escapeHtml(vals[2])}</span>`;
        },
        makeRowCells: (vals) => [
            `<strong>${escapeHtml(vals[0])}</strong>`,
            escapeHtml(vals[1]),
            `<span class="text-mono">${escapeHtml(vals[2])}</span>`,
            '0',
            '<span class="badge badge--green">Active</span>',
        ],
    },
    variations: {
        prefill: (c) => [c[1], c[0], c[2], c[3], c[4]],
        applyRow: (tr, vals) => {
            const c = tr.querySelectorAll('td');
            if (c[0]) c[0].textContent = vals[1];
            if (c[1]) c[1].innerHTML = `<strong>${escapeHtml(vals[0])}</strong>`;
            if (c[2]) c[2].textContent = vals[2];
            if (c[3]) c[3].innerHTML = `<strong>${escapeHtml(vals[3])}</strong>`;
            if (c[4]) c[4].textContent = vals[4];
        },
        makeRowCells: (vals) => [
            `<span class="text-mono">${escapeHtml(vals[1])}</span>`,
            `<strong>${escapeHtml(vals[0])}</strong>`,
            escapeHtml(vals[2]),
            `<strong>${escapeHtml(vals[3])}</strong>`,
            escapeHtml(vals[4]),
            '<span class="badge badge--green">Active</span>',
        ],
    },
    'wholesale-enquiries': {
        prefill: (c, tr) => [c[1], tr.dataset.phone || '+91 98402 11889', c[3], c[5]],
        applyRow: (tr, vals) => {
            const c = tr.querySelectorAll('td');
            if (c[1]) c[1].textContent = vals[0];
            tr.dataset.phone = vals[1];
            if (c[3]) c[3].textContent = vals[2];
            if (c[5]) {
                const st = vals[3] || 'Reviewed';
                const cls = /quot|won|approv/i.test(st) ? 'green' : (/lost|reject/i.test(st) ? 'red' : 'blue');
                c[5].innerHTML = `<span class="badge badge--${cls}">${escapeHtml(st)}</span>`;
            }
        },
        makeRowCells: (vals, tbody) => [
            `<span class="text-mono">ENQ-2026-0${90 + tbody.querySelectorAll('tr').length}</span>`,
            escapeHtml(vals[0]),
            'Office Chairs',
            escapeHtml(vals[2]),
            'Tamil Nadu',
            `<span class="badge badge--blue">${escapeHtml(vals[3] || 'New')}</span>`,
        ],
    },
};

function initResourceEditorModal() {
    const modal = document.getElementById('admin-resource-modal');
    if (!modal) {
        return;
    }
    const form = modal.querySelector('form');
    if (!form) {
        return;
    }

    const pageKey = (window.location.pathname.split('/').pop() || '').replace(/\.html$/i, '').toLowerCase();
    const schema = RESOURCE_TABLE_SCHEMAS[pageKey] || null;
    const targetTable = document.querySelector('table.data-table[data-admin-filterable-table], table.data-table');
    const tbody = targetTable?.querySelector('tbody') || null;
    let editingRow = null;

    function serializeRows() {
        if (!tbody) return [];
        return Array.from(tbody.querySelectorAll('tr')).map((tr) => ({
            html: tr.innerHTML,
            dataset: { ...tr.dataset },
            attrs: {
                filterRow: tr.hasAttribute('data-filter-row') ? '1' : '',
                category: tr.getAttribute('data-category') || '',
                status: tr.getAttribute('data-status') || '',
            },
        }));
    }

    if (tbody && pageKey) {
        const savedRows = getAdminResourcesStore(pageKey);
        if (Array.isArray(savedRows) && savedRows.length > 0) {
            tbody.innerHTML = '';
            savedRows.forEach((rowMeta) => {
                const tr = document.createElement('tr');
                if (rowMeta.attrs?.filterRow) tr.setAttribute('data-filter-row', '');
                if (rowMeta.attrs?.category) tr.setAttribute('data-category', rowMeta.attrs.category);
                if (rowMeta.attrs?.status) tr.setAttribute('data-status', rowMeta.attrs.status);
                if (rowMeta.dataset) {
                    Object.entries(rowMeta.dataset).forEach(([k, v]) => {
                        tr.dataset[k] = String(v);
                    });
                }
                tr.innerHTML = rowMeta.html;
                tbody.appendChild(tr);
            });
        }
    }

    document.addEventListener('click', (event) => {
        const target = event.target instanceof Element ? event.target : null;
        const btn = target?.closest('[data-modal-open="admin-resource-modal"]');
        if (!btn) return;

        const fb = form.querySelector('[data-admin-modal-feedback]');
        if (fb) fb.innerHTML = '';

        if (btn.hasAttribute('data-resource-reset')) {
            editingRow = null;
            form.querySelectorAll('input[name], select[name], textarea[name], input[id^="res-f-"]').forEach((el) => {
                const name = el.getAttribute('name') || '';
                if (name === '_token' || name === '_payment_controls') return;
                const def = el.dataset.default;
                if (el.type === 'checkbox') el.checked = def !== '0';
                else if (def !== undefined) el.value = def;
                else el.value = '';
            });
            return;
        }

        editingRow = btn.closest('tr');
        if (btn.hasAttribute('data-resource-edit')) {
            try {
                const payload = JSON.parse(btn.dataset.resourceEdit || '{}');
                Object.entries(payload).forEach(([key, val]) => {
                    const el = form.querySelector(`[name="${key}"]`);
                    if (!el) return;
                    if (el.type === 'checkbox') el.checked = val === true || val === 1 || val === '1';
                    else el.value = val === null || val === undefined ? '' : String(val);
                });
            } catch {
                // Ignore parse error
            }
            return;
        }

        if (editingRow) {
            const inputs = Array.from(form.querySelectorAll('input:not([type="hidden"]), select, textarea'));
            const cellTexts = Array.from(editingRow.querySelectorAll('td')).slice(0, -1).map((c) => c.textContent.replace(/\s+/g, ' ').trim());
            const rowIndex = tbody ? Array.from(tbody.querySelectorAll('tr')).indexOf(editingRow) : 0;
            const values = schema ? schema.prefill(cellTexts, editingRow, rowIndex) : cellTexts;
            inputs.forEach((inp, idx) => {
                if (values[idx] !== undefined) {
                    inp.value = String(values[idx]);
                }
            });
        }
    });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (form.dataset.submitting === '1') return;

        const feedback = form.querySelector('[data-admin-modal-feedback]');
        const inputs = Array.from(form.querySelectorAll('input:not([type="hidden"]), select, textarea'));
        const missing = inputs.some((el) => el.required && el.value.trim() === '');
        if (missing) {
            if (feedback) feedback.innerHTML = '<div class="alert alert--error" role="alert">Please complete all required fields.</div>';
            return;
        }

        const vals = inputs.map((el) => el.value.trim());
        const submitBtn = form.querySelector('button[type="submit"]');
        form.dataset.submitting = '1';
        setButtonLoading(submitBtn, true);

        try {
            if (editingRow) {
                if (schema && typeof schema.applyRow === 'function') {
                    schema.applyRow(editingRow, vals);
                } else {
                    const cells = Array.from(editingRow.querySelectorAll('td')).slice(0, -1);
                    const nonIdCells = cells.filter((c) => !/^#\d+$/.test(c.textContent.trim()));
                    vals.forEach((val, idx) => {
                        if (nonIdCells[idx] && val !== '') {
                            const badge = nonIdCells[idx].querySelector('.badge');
                            if (badge) badge.textContent = val;
                            else nonIdCells[idx].textContent = val;
                        }
                    });
                }
            } else if (tbody) {
                const tr = document.createElement('tr');
                tr.setAttribute('data-filter-row', '');
                const cellsHtml = (schema && typeof schema.makeRowCells === 'function')
                    ? schema.makeRowCells(vals, tbody)
                    : vals.map((v) => escapeHtml(v));
                const actionCell = '<td><div class="admin-btn-group"><button type="button" class="btn btn--outline btn--sm" data-modal-open="admin-resource-modal">Manage</button></div></td>';
                tr.innerHTML = cellsHtml.map((h) => `<td>${h}</td>`).join('') + actionCell;
                tbody.prepend(tr);
            }

            if (pageKey) {
                await apiRequest('/admin/resources/save', {
                    method: 'POST',
                    body: JSON.stringify({
                        resource: pageKey,
                        rows: serializeRows(),
                        message: editingRow ? 'Record updated cleanly.' : 'Record created cleanly.',
                    }),
                });
            }

            const pageFb = document.querySelector('[data-admin-form-feedback]');
            const msg = editingRow ? 'Record updated and saved.' : 'New record added and saved.';
            if (pageFb) pageFb.innerHTML = `<div class="alert alert--success" role="status">${escapeHtml(msg)}</div>`;
            showAdminToast(msg);
            closeModal(modal);
        } catch (err) {
            if (feedback) {
                feedback.innerHTML = `<div class="alert alert--error" role="alert">${escapeHtml(err.message)}</div>`;
            }
            showAdminToast(err.message || 'Save failed.', 'error');
        } finally {
            delete form.dataset.submitting;
            setButtonLoading(submitBtn, false);
        }
    });
}

function hydrateAdminOrderDetail(ordDetailRoot, order) {
    if (!ordDetailRoot || !order) return;
    const h1 = document.querySelector('.admin-page-head h1');
    if (h1) h1.textContent = `Order ${order.order_number}`;
    const crumbCur = document.querySelector('.admin-crumb-current:last-child, .breadcrumb__current');
    if (crumbCur) crumbCur.textContent = order.order_number;

    const metaEl = document.querySelector('[data-admin-ord-meta]');
    if (metaEl) metaEl.textContent = `Placed ${order.placed_at} • ${String(order.order_type || 'retail').toUpperCase()}`;

    document.querySelector('[data-admin-ord-inv]')?.setAttribute('href', `../invoice.html?order=${encodeURIComponent(order.order_number)}`);

    const stepsOrder = ['confirmed', 'processing', 'dispatched', 'delivered'];
    const curIdx = stepsOrder.indexOf(String(order.order_status || 'confirmed').toLowerCase());
    document.querySelectorAll('[data-admin-ord-stepper] .admin-stepper__step').forEach((stepEl, idx) => {
        stepEl.classList.toggle('is-done', curIdx >= idx);
    });

    const countEl = ordDetailRoot.querySelector('[data-admin-ord-count]');
    if (countEl) countEl.textContent = `${(order.items || []).length} Item(s)`;

    const tbody = ordDetailRoot.querySelector('[data-admin-ord-items]');
    if (tbody) {
        tbody.innerHTML = (order.items || []).map((it) => `
            <tr>
                <td class="text-mono">${escapeHtml(it.sku)}</td>
                <td><strong>${escapeHtml(it.name)}</strong><div class="form-hint">${escapeHtml(it.variant)} &bull; HSN ${escapeHtml(it.hsn || '94013000')}</div></td>
                <td>${escapeHtml(it.qty)}</td>
                <td>${escapeHtml(formatInr(it.unit_price, true))}</td>
                <td><strong>${escapeHtml(formatInr(it.line_total, true))}</strong></td>
            </tr>`).join('');
    }

    const totalsEl = ordDetailRoot.querySelector('[data-admin-ord-totals]');
    if (totalsEl) {
        totalsEl.innerHTML = `
            <div class="summary-row"><span>Subtotal</span><span>${escapeHtml(formatInr(order.subtotal, true))}</span></div>
            <div class="summary-row"><span>Discount</span><span>&minus;${escapeHtml(formatInr(order.discount || 0, true))}</span></div>
            <div class="summary-row"><span>Shipping</span><span>${escapeHtml(formatInr(order.shipping || 0, true))}</span></div>
            <div class="summary-row"><span>Tax (CGST + SGST)</span><span>${escapeHtml(formatInr(order.tax_included || 0, true))}</span></div>
            <div class="summary-row summary-row--total"><span>Grand Total</span><strong>${escapeHtml(formatInr(order.total, true))}</strong></div>`;
    }

    const histEl = ordDetailRoot.querySelector('[data-admin-ord-history]');
    if (histEl && order.timeline) {
        histEl.innerHTML = order.timeline.map((ev) => `
            <div class="activity-item">
                <span class="form-hint">${escapeHtml(ev.date)} &bull; <strong>${escapeHtml(ev.step)}</strong></span>
                <span class="text-sm">${escapeHtml(ev.detail)}</span>
            </div>`).join('');
    }

    const custEl = ordDetailRoot.querySelector('[data-admin-ord-cust]');
    if (custEl) {
        const s = order.shipping_address || {};
        custEl.innerHTML = `
            <h2>Customer &amp; Delivery</h2>
            <p><strong>${escapeHtml(order.customer_name || s.recipient_name)}</strong></p>
            ${order.company_name ? `<p class="text-muted">${escapeHtml(order.company_name)}${order.buyer_gstin ? ` (${escapeHtml(order.buyer_gstin)})` : ''}</p>` : ''}
            <p class="text-sm">Phone: ${escapeHtml(order.customer_phone || s.phone)}</p>
            <p class="text-sm">Payment: ${escapeHtml(order.payment_method_label || order.payment_method)} (${escapeHtml(order.payment_status_label || order.payment_status)})</p>
            <div class="dropdown__divider"></div>
            <p class="text-sm">${escapeHtml(s.address_line1 || '')}</p>
            <p class="text-sm">${escapeHtml(s.city || '')}, ${escapeHtml(s.district || '')} &mdash; ${escapeHtml(s.pincode || '')}</p>`;
    }

    const stForm = ordDetailRoot.querySelector('[data-admin-ord-status-form]');
    if (stForm) {
        stForm.setAttribute('action', `/admin/orders/${order.order_number}/status`);
        const sel = stForm.querySelector('#ord-st');
        const trk = stForm.querySelector('#ord-track');
        if (sel && order.order_status) sel.value = order.order_status;
        if (trk && order.tracking_code) trk.value = order.tracking_code;
    }
}

function hydrateAdminQuoteDetail(qDetailRoot, q) {
    if (!qDetailRoot || !q) return;
    const h1 = document.querySelector('.admin-page-head h1');
    if (h1) h1.textContent = `Quotation ${q.quote_number}`;
    const metaEl = document.querySelector('[data-admin-q-meta]');
    if (metaEl) metaEl.textContent = `Prepared ${q.created_at || '2026-11-26'} • Valid Until: ${q.valid_until || 'N/A'}`;

    document.querySelector('[data-admin-q-pdf]')?.setAttribute('href', `../admin/quotation-detail.html?quote=${encodeURIComponent(q.quote_number)}&print=1`);

    const countEl = qDetailRoot.querySelector('[data-admin-q-count]');
    if (countEl) countEl.textContent = `${(q.items || []).length} Line(s)`;

    const tbody = qDetailRoot.querySelector('[data-admin-q-items]');
    if (tbody) {
        tbody.innerHTML = (q.items || []).map((it) => `
            <tr>
                <td class="text-mono">${escapeHtml(it.sku_snapshot || it.sku || '—')}</td>
                <td><strong>${escapeHtml(it.item_name || it.product_name)}</strong></td>
                <td>${escapeHtml(it.quantity)}</td>
                <td>${escapeHtml(formatInr(it.unit_price, true))}</td>
                <td><strong>${escapeHtml(formatInr(it.line_total, true))}</strong></td>
            </tr>`).join('');
    }

    const totalsEl = qDetailRoot.querySelector('[data-admin-q-totals]');
    if (totalsEl) {
        totalsEl.innerHTML = `
            <div class="summary-row"><span>Taxable Subtotal</span><span>${escapeHtml(formatInr(q.subtotal_amount, true))}</span></div>
            <div class="summary-row"><span>Tamil Nadu Freight</span><span>₹0.00</span></div>
            <div class="summary-row"><span>GST (18% CGST + SGST)</span><span>${escapeHtml(formatInr(q.tax_amount, true))}</span></div>
            <div class="summary-row summary-row--total"><span>Grand Quoted Total</span><strong>${escapeHtml(formatInr(q.total_amount, true))}</strong></div>`;
    }

    const qBadge = qDetailRoot.querySelector('[data-admin-q-badge]');
    const st = String(q.status || 'sent').toLowerCase();
    if (qBadge) {
        qBadge.textContent = st.toUpperCase();
        qBadge.className = `badge badge--${st === 'accepted' ? 'green' : (st === 'rejected' || st === 'expired' ? 'red' : 'blue')}`;
    }

    const buyerEl = qDetailRoot.querySelector('[data-admin-q-buyer]');
    if (buyerEl) {
        buyerEl.innerHTML = `
            <h2>Buyer Details</h2>
            <p><strong>${escapeHtml(q.company_name || q.contact_name)}</strong></p>
            <p class="text-sm">Contact: ${escapeHtml(q.contact_name)}</p>
            <p class="text-sm">Phone: ${escapeHtml(q.phone || '')}</p>
            ${q.gstin ? `<p class="text-mono text-sm">GSTIN: ${escapeHtml(q.gstin)}</p>` : ''}
            <p class="text-sm">Delivery: ${escapeHtml(q.delivery_district || 'Tamil Nadu')} &mdash; ${escapeHtml(q.delivery_pincode || '')}</p>`;
    }

    const qForm = qDetailRoot.querySelector('[data-admin-q-status-form]');
    if (qForm) {
        qForm.setAttribute('action', `/admin/quotations/${q.quote_number}/status`);
        const vInput = qForm.querySelector('#qt-valid');
        const stSelect = qForm.querySelector('#qt-st');
        if (vInput && q.valid_until) vInput.value = q.valid_until;
        if (stSelect) stSelect.value = st;
    }
}

function initStaticCsvDownloadsAndDetailPages() {
    document.addEventListener('click', (e) => {
        const trigger = e.target instanceof Element ? e.target.closest('[data-download-csv]') : null;
        if (!trigger) return;
        e.preventDefault();
        const kind = trigger.getAttribute('data-download-csv');
        if (kind === 'template') {
            const csv = 'sku,name,category_slug,selling_price,wholesale_price,stock_qty,image_path\nLND-EX-401-BLK,Zenith Executive High-Back Chair,executive-office-chairs,12490,10800,24,img/products/prod-executive.webp\nLND-ER-402-NVY,ErgoFlex Mesh Task Chair,ergonomic-work-chairs,6890,5950,45,img/products/prod-ergonomic.webp\n';
            downloadBlob('lnd-chairs-import-template.csv', csv);
            showAdminToast('Downloaded CSV import template.');
        } else if (kind === 'orders') {
            const rows = getOrdersStore().map((o) => `${o.order_number},"${o.customer_name}",${o.order_type},${o.payment_method},${o.total},${o.order_status}`);
            downloadBlob('lnd-orders-export.csv', 'Order#,Customer,Type,Payment,Total,Status\n' + rows.join('\n'));
            showAdminToast('Downloaded Orders CSV export.');
        } else if (kind === 'reports') {
            const csv = 'District,Orders,Revenue,Share%\nChennai,86,695000,47\nCoimbatore,34,312000,21\nMadurai,22,184000,12\nTiruchirappalli,18,142000,10\nSalem & Erode,24,149450,10\n';
            downloadBlob('lnd-tn-sales-report.csv', csv);
            showAdminToast('Downloaded Tamil Nadu report CSV.');
        } else if (kind === 'errors') {
            const csv = 'row,sku,error\n14,LND-ER-999,Invalid category_slug "office-pod"\n29,LND-EX-401-BLK,Duplicate SKU conflict on line 29\n33,,Missing required product name\n';
            downloadBlob('lnd-import-job-103-errors.csv', csv);
            showAdminToast('Downloaded import job #103 error CSV.');
        }
    });

    // Order Detail query-param hydration & status submit
    const ordDetailRoot = document.querySelector('[data-admin-order-detail]');
    if (ordDetailRoot) {
        const params = new URLSearchParams(window.location.search);
        const orderNo = (params.get('order') || '').trim();
        const orders = getOrdersStore();
        const order = orders.find((o) => o.order_number.toLowerCase() === orderNo.toLowerCase()) || orders[0];
        hydrateAdminOrderDetail(ordDetailRoot, order);

        const stForm = ordDetailRoot.querySelector('[data-admin-ord-status-form]');
        stForm?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = stForm.querySelector('button[type="submit"]');
            const fb = document.querySelector('[data-admin-form-feedback]');
            setButtonLoading(btn, true);
            try {
                const fd = new FormData(stForm);
                const payload = {};
                fd.forEach((v, k) => { payload[k] = v; });
                const res = await apiRequest(stForm.getAttribute('action') || `/admin/orders/${order.order_number}/status`, {
                    method: 'POST',
                    body: JSON.stringify(payload),
                });
                if (res.order) hydrateAdminOrderDetail(ordDetailRoot, res.order);
                if (fb) fb.innerHTML = `<div class="alert alert--success" role="status">${escapeHtml(res.message)}</div>`;
                showAdminToast(res.message);
            } catch (err) {
                if (fb) fb.innerHTML = `<div class="alert alert--error" role="alert">${escapeHtml(err.message)}</div>`;
                showAdminToast(err.message || 'Status update failed.', 'error');
            } finally {
                setButtonLoading(btn, false);
            }
        });
    }

    // Quotation Detail query-param hydration & status submit
    const qDetailRoot = document.querySelector('[data-admin-quote-detail]');
    if (qDetailRoot) {
        const params = new URLSearchParams(window.location.search);
        const qNo = (params.get('quote') || '').trim();
        const quotes = getQuotationsStore();
        const q = quotes.find((item) => item.quote_number.toLowerCase() === qNo.toLowerCase()) || quotes[0];
        hydrateAdminQuoteDetail(qDetailRoot, q);

        const qForm = qDetailRoot.querySelector('[data-admin-q-status-form]');
        qForm?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = qForm.querySelector('button[type="submit"]');
            const fb = document.querySelector('[data-admin-form-feedback]');
            setButtonLoading(btn, true);
            try {
                const fd = new FormData(qForm);
                const payload = {};
                fd.forEach((v, k) => { payload[k] = v; });
                const res = await apiRequest(qForm.getAttribute('action') || `/admin/quotations/${q.quote_number}/status`, {
                    method: 'POST',
                    body: JSON.stringify(payload),
                });
                if (res.quotation) hydrateAdminQuoteDetail(qDetailRoot, res.quotation);
                if (fb) fb.innerHTML = `<div class="alert alert--success" role="status">${escapeHtml(res.message)}</div>`;
                showAdminToast(res.message);
            } catch (err) {
                if (fb) fb.innerHTML = `<div class="alert alert--error" role="alert">${escapeHtml(err.message)}</div>`;
                showAdminToast(err.message || 'Quotation update failed.', 'error');
            } finally {
                setButtonLoading(btn, false);
            }
        });

        if (params.get('print') === '1') {
            setTimeout(() => window.print(), 250);
        }
    }

    // Dashboard range toggle (?range=6m|12m)
    const dashSalesChart = document.querySelector('[data-admin-sales-chart]');
    if (dashSalesChart) {
        const params = new URLSearchParams(window.location.search);
        const range = params.get('range') === '12m' ? '12m' : '6m';
        document.querySelectorAll('[data-dash-range-btn]').forEach((btn) => {
            const r = btn.getAttribute('data-dash-range-btn');
            btn.className = `btn ${r === range ? 'btn--navy' : 'btn--outline'} btn--sm`;
        });
        if (range === '12m') {
            const bars12 = [
                ['Dec', '₹8.1L', 52], ['Jan', '₹8.6L', 55], ['Feb', '₹9.2L', 59], ['Mar', '₹10.1L', 64],
                ['Apr', '₹9.5L', 60], ['May', '₹9.9L', 63], ['Jun', '₹9.8L', 62], ['Jul', '₹11.2L', 71],
                ['Aug', '₹10.5L', 67], ['Sep', '₹12.9L', 82], ['Oct', '₹13.7L', 87], ['Nov', '₹14.8L', 95],
            ];
            dashSalesChart.classList.add('sales-chart--12m');
            dashSalesChart.innerHTML = bars12.map(([lbl, val, pct]) => `
                <div class="sales-bar-col">
                    <span class="sales-bar-val">${lbl === 'Nov' ? '₹14,82,450' : escapeHtml(val)}</span>
                    <div class="sales-bar-track"><div class="sales-bar-fill" style="height: ${pct}%;"></div></div>
                    <span class="sales-bar-label">${escapeHtml(lbl)}</span>
                </div>`).join('');
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    mountAdminShell();
    initUi();
    initAdminShellAndSidebar();
    initConfirmDialog();
    initTableFilteringAndBulk();
    initProductEditor();
    initBulkImportUi();
    initAdminTabsAndForms();
    initResourceEditorModal();
    initStaticCsvDownloadsAndDetailPages();
});
