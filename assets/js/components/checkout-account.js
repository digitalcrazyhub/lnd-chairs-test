import { apiRequest, appUrl } from '../core/api.js';
import { formatInr } from '../core/currency.js';
import { lucideSvg } from '../core/dom.js';
import { getCartSnapshot } from './cart-wishlist.js';
import { closeModal } from './modal.js';
import { setButtonLoading } from './ui.js';

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function validateInput(input) {
    if (!input || input.disabled) {
        return null;
    }

    const fieldWrap = input.closest('.form-field');
    const rule = input.getAttribute('data-rule') || '';
    const trimmed = input.value.trim();
    const isPw = input.type === 'password' || (input.name || '').includes('password');
    const val = isPw ? input.value : trimmed;

    let error = null;
    if (input.type === 'checkbox') {
        if (input.required && !input.checked) {
            error = 'Please accept the required terms to continue.';
        }
    } else if (input.required && trimmed === '') {
        error = 'This field is required.';
    } else if (trimmed !== '') {
        if (rule === 'min2' && val.length < 2) error = 'Enter at least 2 characters.';
        if (rule === 'min5' && val.length < 5) error = 'Enter at least 5 characters.';
        if (rule === 'min6' && val.length < 6) error = 'Enter at least 6 characters.';
        if (rule === 'min8' && val.length < 8) error = 'Password must be at least 8 characters.';
        if (rule === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) error = 'Enter a valid email address.';
        if (rule === 'phone_in') {
            const digits = val.replace(/\D+/g, '').replace(/^91(?=\d{10}$)/, '');
            if (!/^[6-9]\d{9}$/.test(digits)) error = 'Enter a valid 10-digit Indian mobile number.';
        }
        if (rule === 'pincode_tn' && !/^6[0-4]\d{4}$/.test(val)) {
            error = 'Enter a valid 6-digit Tamil Nadu pincode (600xxx–643xxx).';
        }
        if (rule === 'gstin_optional' && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/i.test(val)) {
            error = 'Enter a valid 15-character GSTIN.';
        }
        if (rule.startsWith('match:')) {
            const target = document.querySelector(rule.slice(6));
            if (target && target.value !== input.value) {
                error = 'Passwords do not match.';
            }
        }
    }

    if (fieldWrap) {
        fieldWrap.classList.toggle('is-invalid', error !== null);
        fieldWrap.classList.toggle('is-valid', error === null && val !== '');
        let errEl = fieldWrap.querySelector('.form-error[data-js-err]');
        if (error !== null) {
            if (!errEl) {
                errEl = document.createElement('span');
                errEl.className = 'form-error';
                errEl.setAttribute('data-js-err', '1');
                fieldWrap.appendChild(errEl);
            }
            errEl.textContent = error;
        } else if (errEl) {
            errEl.remove();
        }
    }

    return error;
}

function validateContainerFields(container) {
    let valid = true;
    const inputs = container.querySelectorAll('input, select, textarea');
    inputs.forEach((el) => {
        if (el.closest('.is-hidden')) {
            return;
        }
        if (validateInput(el) !== null) {
            valid = false;
        }
    });
    return valid;
}

function applyFieldError(form, fieldName, message) {
    const input = form.elements.namedItem(fieldName);
    if (!input || !(input instanceof Element)) {
        return;
    }
    const fieldWrap = input.closest('.form-field');
    if (!fieldWrap) {
        return;
    }
    fieldWrap.classList.add('is-invalid');
    fieldWrap.classList.remove('is-valid');
    let errEl = fieldWrap.querySelector('.form-error[data-js-err]');
    if (!errEl) {
        errEl = document.createElement('span');
        errEl.className = 'form-error';
        errEl.setAttribute('data-js-err', '1');
        fieldWrap.appendChild(errEl);
    }
    errEl.textContent = message;
}

function initValidatedForms() {
    // Registration B2B fields toggle
    document.querySelectorAll('[data-b2b-toggle]').forEach((radio) => {
        radio.addEventListener('change', () => {
            const target = document.querySelector('[data-b2b-fields]');
            if (target) {
                target.classList.toggle('is-hidden', radio.getAttribute('data-b2b-toggle') !== 'on');
            }
        });
    });

    // Address modal create vs edit hydration
    const addrModal = document.getElementById('add-address-modal');
    const addrForm = addrModal ? addrModal.querySelector('[data-address-modal-form]') : null;
    const addrTitle = addrModal ? addrModal.querySelector('.modal__title') : null;
    const createUrl = document.querySelector('[data-address-create]')?.getAttribute('data-address-create') || '';

    document.addEventListener('click', (event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (!target || !addrForm) {
            return;
        }

        const createBtn = target.closest('[data-address-create]');
        if (createBtn) {
            addrForm.reset();
            if (createUrl) {
                addrForm.setAttribute('action', createUrl);
                addrForm.setAttribute('data-route', createUrl);
            }
            if (addrTitle) addrTitle.textContent = 'Add Tamil Nadu Delivery Address';
            addrForm.querySelectorAll('.form-field').forEach((w) => w.classList.remove('is-invalid', 'is-valid'));
            addrForm.querySelectorAll('.form-error[data-js-err]').forEach((el) => el.remove());
            const fb = addrForm.querySelector('[data-ui-form-feedback]');
            if (fb) fb.innerHTML = '';
            return;
        }

        const editBtn = target.closest('[data-address-edit]');
        if (editBtn) {
            try {
                const payload = JSON.parse(editBtn.getAttribute('data-address-edit') || '{}');
                if (payload.update_url) {
                    addrForm.setAttribute('action', payload.update_url);
                    addrForm.setAttribute('data-route', payload.update_url);
                }
                if (addrTitle) addrTitle.textContent = 'Edit Delivery Address';
                addrForm.querySelectorAll('.form-field').forEach((w) => w.classList.remove('is-invalid', 'is-valid'));
                addrForm.querySelectorAll('.form-error[data-js-err]').forEach((el) => el.remove());
                ['label', 'recipient_name', 'phone', 'address_line1', 'address_line2', 'city', 'district', 'pincode'].forEach((k) => {
                    const el = addrForm.elements.namedItem(k);
                    if (el && 'value' in el) el.value = payload[k] || '';
                });
                const defShip = addrForm.elements.namedItem('is_default_shipping');
                const defBill = addrForm.elements.namedItem('is_default_billing');
                if (defShip && 'checked' in defShip) defShip.checked = Boolean(payload.is_default_shipping);
                if (defBill && 'checked' in defBill) defBill.checked = Boolean(payload.is_default_billing);
                const fb = addrForm.querySelector('[data-ui-form-feedback]');
                if (fb) fb.innerHTML = '';
            } catch {
                // Ignore malformed JSON
            }
        }
    });

    document.querySelectorAll('[data-ui-validated-form]').forEach((form) => {
        form.querySelectorAll('input, select, textarea').forEach((el) => {
            el.addEventListener('blur', () => {
                if (!el.closest('.is-hidden')) {
                    validateInput(el);
                }
            });
        });

        form.querySelectorAll('[data-rule^="match:"]').forEach((confirmInput) => {
            const targetSel = (confirmInput.getAttribute('data-rule') || '').slice(6);
            const targetInput = targetSel ? form.querySelector(targetSel) || document.querySelector(targetSel) : null;
            targetInput?.addEventListener('input', () => {
                if (confirmInput.value !== '') {
                    validateInput(confirmInput);
                }
            });
        });

        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            if (form.dataset.submitting === '1') {
                return;
            }
            const feedback = form.parentElement?.querySelector('[data-ui-form-feedback]') || form.querySelector('[data-ui-form-feedback]');
            const btn = form.querySelector('button[type="submit"]');
            const ok = validateContainerFields(form);

            if (!ok) {
                if (feedback) {
                    feedback.innerHTML = '<div class="alert alert--error" role="alert">Please fix the highlighted fields before continuing.</div>';
                }
                return;
            }

            if (!form.hasAttribute('data-api-form') || !form.getAttribute('action')) {
                form.dataset.submitting = '1';
                setButtonLoading(btn, true);
                setTimeout(() => {
                    delete form.dataset.submitting;
                    setButtonLoading(btn, false);
                    const msg = form.getAttribute('data-success-msg') || 'Fields validated.';
                    if (feedback) {
                        feedback.innerHTML = `<div class="alert alert--info" role="status">${escapeHtml(msg)}</div>`;
                    }
                }, 250);
                return;
            }

            form.dataset.submitting = '1';
            setButtonLoading(btn, true);
            try {
                const formData = new FormData(form);
                const payload = {};
                formData.forEach((v, k) => {
                    payload[k] = v;
                });
                form.querySelectorAll('input[type="checkbox"]').forEach((chk) => {
                    if (chk.name) {
                        payload[chk.name] = chk.checked ? '1' : '';
                    }
                });

                const res = await apiRequest(form.getAttribute('data-route') || form.getAttribute('action') || form.action, {
                    method: 'POST',
                    body: JSON.stringify(payload),
                });

                if (res.redirect && !form.closest('#add-address-modal')) {
                    window.location.href = appUrl(res.redirect || '/account');
                    return;
                }
                const modal = form.closest('.modal-backdrop');
                if (modal) {
                    closeModal(modal);
                    const pageFeedback = document.querySelector('[data-account-action-feedback], [data-ui-form-feedback], [data-form-feedback]');
                    if (pageFeedback) {
                        pageFeedback.innerHTML = `<div class="alert alert--success" role="status">${escapeHtml(res.message || 'Saved successfully.')}</div>`;
                    }
                } else if (feedback) {
                    feedback.innerHTML = `<div class="alert alert--success" role="status">${escapeHtml(res.message || 'Saved successfully.')}</div>`;
                }
                const actionAttr = form.getAttribute('data-route') || form.getAttribute('action') || '';
                if (actionAttr.includes('addresses') || modal?.id === 'add-address-modal') {
                    document.dispatchEvent(new CustomEvent('lnd:addresses-updated', { detail: res }));
                }
                if (actionAttr.includes('account/profile')) {
                    document.dispatchEvent(new CustomEvent('lnd:profile-updated', { detail: res }));
                }
            } catch (err) {
                if (err.payload && err.payload.errors && typeof err.payload.errors === 'object') {
                    Object.entries(err.payload.errors).forEach(([field, msg]) => {
                        applyFieldError(form, field, String(msg));
                    });
                }
                if (feedback) {
                    feedback.innerHTML = `<div class="alert alert--error" role="alert">${escapeHtml(err.message)}</div>`;
                }
            } finally {
                delete form.dataset.submitting;
                setButtonLoading(btn, false);
            }
        });
    });
}

function initSinglePageCheckout() {
    const root = document.querySelector('[data-checkout-root]');
    const configEl = document.getElementById('lnd-checkout-config');
    if (!root || !configEl) {
        return;
    }

    let config;
    try {
        config = JSON.parse(configEl.textContent || '{}');
    } catch {
        return;
    }

    const form = root.querySelector('[data-checkout-form]');
    const alertBox = root.querySelector('[data-checkout-alert]');
    const gstFields = root.querySelector('[data-checkout-gst-fields]');
    const gstToggle = root.querySelector('[data-b2b-toggle-chk]');
    const billingFields = root.querySelector('[data-billing-address-fields]');
    const sameBillingToggle = root.querySelector('[data-same-billing-toggle]');
    const isSinglePage = root.getAttribute('data-checkout-single') === '1';
    let latestServerQuote = null;
    let editingAddressId = null;
    let quoteSeq = 0;

    function getShippingFee(subtotal) {
        if (latestServerQuote && typeof latestServerQuote.shipping === 'number') {
            return latestServerQuote.shipping;
        }
        const selectedRadio = root.querySelector('[data-shipping-radio]:checked');
        const methodId = selectedRadio ? selectedRadio.value : 'standard_tn';
        const method = (config.shipping_methods || []).find((m) => m.id === methodId);
        if (!method) {
            return 0;
        }
        if (method.free_above !== null && method.free_above !== undefined && subtotal >= Number(method.free_above)) {
            return 0;
        }
        return Number(method.fee) || 0;
    }

    function renderPaymentEligibility(eligibility, hasItems) {
        if (!isSinglePage || !eligibility) {
            return;
        }
        const box = root.querySelector('[data-payment-restriction-box]');
        const list = root.querySelector('[data-payment-options-list]');
        const submitBtn = root.querySelector('[data-checkout-submit-btn]');
        const returnBtn = root.querySelector('[data-return-to-cart-btn]');

        const allowed = Array.isArray(eligibility.allowed_methods) ? eligibility.allowed_methods : [];
        const anyAllowed = Boolean(eligibility.any_allowed) && allowed.length > 0;
        const currentSelected = root.querySelector('[data-payment-radio]:checked')?.value || '';
        const selectedValue = allowed.includes(currentSelected)
            ? currentSelected
            : (eligibility.recommended_method || allowed[0] || '');

        if (list) {
            const methods = eligibility.methods || {};
            const htmlParts = [];
            ['razorpay', 'cod'].forEach((code) => {
                if (!allowed.includes(code)) {
                    return;
                }
                const info = methods[code] || config.payment_options?.[code] || {};
                const checkedAttr = selectedValue === code ? ' checked' : '';
                htmlParts.push(`
                    <label class="choice-card" data-payment-option-card="${code}">
                        <input type="radio" name="payment_method" value="${code}"${checkedAttr} data-payment-radio>
                        <span class="choice-card__content">
                            <strong>${escapeHtml(info.label || (code === 'cod' ? 'Cash on Delivery (COD)' : 'Pay Online via Razorpay'))}</strong><br>
                            <span class="form-hint">${escapeHtml(info.subtitle || '')}</span>
                        </span>
                    </label>`);
            });
            list.innerHTML = htmlParts.join('');
        }

        if (box) {
            if (hasItems && !anyAllowed) {
                const reasonsList = Array.isArray(eligibility.restrictions) && eligibility.restrictions.length > 0
                    ? `<ul class="form-hint" style="margin: var(--space-1) 0 0 var(--space-4); padding: 0;">${eligibility.restrictions.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}</ul>`
                    : '';
                box.innerHTML = `
                    <div class="alert alert--error" role="alert">
                        <div class="alert__content">
                            <strong class="alert__title">No Common Payment Method Available</strong>
                            <span>${escapeHtml(eligibility.conflict_message || 'Your cart items have conflicting payment restrictions.')}</span>
                            ${reasonsList}
                            <div style="margin-top: var(--space-2);">
                                <a href="${escapeHtml(config.cart_url || appUrl('/cart'))}" class="btn btn--outline btn--sm">${lucideSvg('arrow-left', 14)} <span>Return to Cart</span></a>
                            </div>
                        </div>
                    </div>`;
            } else if (hasItems && allowed.length === 1 && eligibility.conflict_message) {
                box.innerHTML = `
                    <div class="alert alert--info" role="status">
                        <div class="alert__content">
                            <strong class="alert__title">Payment Notice</strong>
                            <span>${escapeHtml(eligibility.conflict_message)}</span>
                        </div>
                    </div>`;
            } else {
                box.innerHTML = '';
            }
        }

        const blockPlaceOrder = hasItems && !anyAllowed;
        if (submitBtn) {
            submitBtn.disabled = blockPlaceOrder;
            submitBtn.setAttribute('aria-disabled', blockPlaceOrder ? 'true' : 'false');
        }
        returnBtn?.classList.toggle('is-hidden', !blockPlaceOrder);
    }

    async function refreshServerQuote() {
        if (!config.quote_url || !form) {
            return;
        }
        const seq = ++quoteSeq;
        const shipRadio = root.querySelector('[data-shipping-radio]:checked');
        const pincodeInput = form.elements.namedItem('ship_pincode');
        try {
            const data = await apiRequest(config.quote_url, {
                method: 'POST',
                body: JSON.stringify({
                    shipping_method: shipRadio ? shipRadio.value : 'standard_tn',
                    ship_pincode: pincodeInput ? pincodeInput.value.trim() : '',
                }),
            });
            if (seq !== quoteSeq) {
                return;
            }
            if (data.ok && data.quote) {
                latestServerQuote = data.quote;
                const snap = getCartSnapshot(latestServerQuote.shipping || 0);
                renderCheckoutSummary();
                renderPaymentEligibility(data.payment_eligibility || data.quote.payment_eligibility, snap.items.length > 0);
            }
        } catch {
            // Keep responsive local fallback totals if offline
        }
    }

    function renderCheckoutSummary() {
        const baseSnap = getCartSnapshot(0);
        const shippingFee = baseSnap.items.length > 0 ? getShippingFee(baseSnap.subtotal - baseSnap.discount) : 0;
        const snap = getCartSnapshot(shippingFee);
        if (latestServerQuote) {
            snap.shipping = latestServerQuote.shipping;
            snap.taxIncluded = latestServerQuote.tax;
            snap.total = latestServerQuote.total;
        }

        const listEl = root.querySelector('[data-checkout-items-list]');
        if (listEl) {
            if (snap.items.length === 0) {
                listEl.innerHTML = '<div class="form-hint">Your cart is currently empty. Add chairs before placing an order.</div>';
            } else {
                listEl.innerHTML = snap.items.map((item) => {
                    const methods = Array.isArray(item.allowed_payment_methods) ? item.allowed_payment_methods : ['razorpay', 'cod'];
                    const payBadge = isSinglePage && methods.length === 1
                        ? ` &bull; <span class="badge badge--blue">${methods[0] === 'razorpay' ? 'Razorpay Only' : 'COD Only'}</span>`
                        : (isSinglePage && methods.length === 0 ? ' &bull; <span class="badge badge--red">Payment Blocked</span>' : '');
                    return `
                    <div class="order-mini-item">
                        <img src="${escapeHtml(item.image)}" alt="" width="50" height="50">
                        <div style="flex:1;min-width:0;">
                            <div class="text-sm"><strong>${escapeHtml(item.name)}</strong></div>
                            <div class="form-hint">${escapeHtml(item.variant_label)} &bull; SKU <span class="text-mono">${escapeHtml(item.sku)}</span><br>${escapeHtml(formatInr(item.price))} &times; ${item.qty}${payBadge}</div>
                        </div>
                        <strong>${escapeHtml(formatInr(item.lineTotal))}</strong>
                    </div>`;
                }).join('');
            }
        }

        const setEl = (sel, val) => {
            const el = root.querySelector(sel);
            if (el) el.textContent = val;
        };
        setEl('[data-chk-subtotal]', formatInr(snap.subtotal));
        setEl('[data-chk-discount]', snap.discount > 0 ? '-' + formatInr(snap.discount) : '₹0');
        setEl('[data-chk-shipping]', snap.items.length === 0 ? '₹0' : (snap.shipping === 0 ? 'Free' : formatInr(snap.shipping)));
        setEl('[data-chk-tax]', formatInr(snap.taxIncluded));
        setEl('[data-chk-total]', formatInr(snap.total));
    }

    function populateAddressFields(addr) {
        if (!form) {
            return;
        }
        const map = addr ? {
            ship_name: addr.recipient_name,
            ship_phone: addr.phone,
            ship_line1: addr.address_line1,
            ship_line2: addr.address_line2 || '',
            ship_city: addr.city,
            ship_district: addr.district,
            ship_pincode: addr.pincode,
        } : {
            ship_name: '',
            ship_phone: '',
            ship_line1: '',
            ship_line2: '',
            ship_city: '',
            ship_pincode: '',
        };
        Object.entries(map).forEach(([name, value]) => {
            const el = form.elements.namedItem(name);
            if (el && 'value' in el) el.value = value || '';
        });
    }

    function openRazorpayModal(res, feedbackEl, submitBtn) {
        if (!res.razorpay_options || typeof window.Razorpay !== 'function') {
            if (feedbackEl) {
                feedbackEl.innerHTML = '<div class="alert alert--error" role="alert">Razorpay script could not initialize. Your order is saved as pending; retry payment from order confirmation.</div>';
            }
            if (res.redirect) {
                window.location.href = appUrl(res.redirect || '/checkout');
            }
            return;
        }

        const rzp = new window.Razorpay({
            ...res.razorpay_options,
            handler: async (response) => {
                setButtonLoading(submitBtn, true);
                try {
                    const verifyRes = await apiRequest(res.verify_url, {
                        method: 'POST',
                        body: JSON.stringify({
                            razorpay_order_id: response.razorpay_order_id,
                            razorpay_payment_id: response.razorpay_payment_id,
                            razorpay_signature: response.razorpay_signature,
                        }),
                    });
                    if (verifyRes.ok && verifyRes.redirect) {
                        window.location.href = appUrl(verifyRes.redirect || '/order-confirmation');
                    }
                } catch (err) {
                    setButtonLoading(submitBtn, false);
                    if (feedbackEl) {
                        feedbackEl.innerHTML = `<div class="alert alert--error" role="alert">${escapeHtml(err.message)}</div>`;
                    }
                }
            },
            modal: {
                ondismiss: () => {
                    setButtonLoading(submitBtn, false);
                    if (feedbackEl && res.redirect) {
                        feedbackEl.innerHTML = `<div class="alert alert--info" role="status">Payment popup closed before completion. <a href="${escapeHtml(res.redirect)}" class="text-link"><span>View Order &amp; Retry Payment</span> ${lucideSvg('arrow-right', 14)}</a></div>`;
                    }
                },
            },
        });

        rzp.on('payment.failed', async (failResp) => {
            const reason = failResp?.error?.description || 'Razorpay transaction failed';
            try {
                await apiRequest(res.failed_url, {
                    method: 'POST',
                    body: JSON.stringify({
                        order_number: res.order?.order_number || '',
                        razorpay_order_id: res.razorpay_options?.order_id || '',
                        razorpay_payment_id: failResp?.error?.metadata?.payment_id || '',
                        reason,
                    }),
                });
            } catch {
                // Ignore secondary logging error
            }
            setButtonLoading(submitBtn, false);
            if (feedbackEl) {
                feedbackEl.innerHTML = `<div class="alert alert--error" role="alert">${escapeHtml(reason)}. Reserved stock has been released; you can retry anytime.</div>`;
            }
        });

        rzp.open();
    }

    root.querySelectorAll('[data-saved-address-pick]').forEach((radio) => {
        radio.addEventListener('change', () => {
            editingAddressId = null;
            root.querySelector('[data-address-edit-banner]')?.classList.add('is-hidden');
            const addr = radio.value ? (config.addresses || []).find((a) => String(a.id) === String(radio.value)) : null;
            populateAddressFields(addr);
            refreshServerQuote();
        });
    });

    root.querySelectorAll('[data-edit-saved-address]').forEach((btn) => {
        btn.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            const addrId = btn.getAttribute('data-edit-saved-address');
            const addr = (config.addresses || []).find((a) => String(a.id) === String(addrId));
            const radio = root.querySelector(`[data-saved-address-pick][value="${addrId}"]`);
            if (radio) {
                radio.checked = true;
            }
            if (addr) {
                editingAddressId = addr.id;
                populateAddressFields(addr);
                root.querySelector('[data-address-edit-banner]')?.classList.remove('is-hidden');
                form?.elements.namedItem('ship_line1')?.focus();
            }
        });
    });

    root.querySelector('[data-cancel-edit-address]')?.addEventListener('click', () => {
        const addr = (config.addresses || []).find((a) => String(a.id) === String(editingAddressId));
        if (addr) {
            populateAddressFields(addr);
        }
        editingAddressId = null;
        root.querySelector('[data-address-edit-banner]')?.classList.add('is-hidden');
    });

    root.querySelector('[data-save-edited-address]')?.addEventListener('click', async () => {
        if (!editingAddressId || !config.address_update_base || !form) {
            return;
        }
        const editFb = root.querySelector('[data-address-edit-feedback]');
        const saveBtn = root.querySelector('[data-save-edited-address]');
        setButtonLoading(saveBtn, true);
        try {
            const addrPayload = {
                recipient_name: form.elements.namedItem('ship_name')?.value.trim() || '',
                phone: form.elements.namedItem('ship_phone')?.value.trim() || '',
                address_line1: form.elements.namedItem('ship_line1')?.value.trim() || '',
                address_line2: form.elements.namedItem('ship_line2')?.value.trim() || '',
                city: form.elements.namedItem('ship_city')?.value.trim() || '',
                district: form.elements.namedItem('ship_district')?.value.trim() || 'Chennai',
                pincode: form.elements.namedItem('ship_pincode')?.value.trim() || '',
            };
            const res = await apiRequest(`${config.address_update_base}/${editingAddressId}/update`, {
                method: 'POST',
                body: JSON.stringify(addrPayload),
            });
            if (Array.isArray(res.addresses)) {
                config.addresses = res.addresses;
                const updated = res.addresses.find((a) => String(a.id) === String(editingAddressId));
                const cardSum = root.querySelector(`[data-addr-card-summary="${editingAddressId}"]`);
                if (updated && cardSum) {
                    cardSum.innerHTML = `${escapeHtml(updated.address_line1)}, ${escapeHtml(updated.city)}, ${escapeHtml(updated.district)} - ${escapeHtml(updated.pincode)}<br>Phone: +91 ${escapeHtml(updated.phone)}`;
                }
            }
            editingAddressId = null;
            root.querySelector('[data-address-edit-banner]')?.classList.add('is-hidden');
            if (editFb) {
                editFb.innerHTML = '<div class="alert alert--success" role="status">Saved address updated.</div>';
            }
            refreshServerQuote();
        } catch (err) {
            if (editFb) {
                editFb.innerHTML = `<div class="alert alert--error" role="alert">${escapeHtml(err.message)}</div>`;
            }
        } finally {
            setButtonLoading(saveBtn, false);
        }
    });

    root.querySelector('[data-checkout-pincode-input]')?.addEventListener('input', (event) => {
        const val = event.target.value.trim();
        if (/^6[0-4]\d{4}$/.test(val)) {
            refreshServerQuote();
        }
    });

    const syncGstVisibility = () => {
        if (gstToggle) gstFields?.classList.toggle('is-hidden', !gstToggle.checked);
    };
    gstToggle?.addEventListener('change', syncGstVisibility);
    syncGstVisibility();

    const syncBillingVisibility = () => {
        if (!sameBillingToggle) return;
        const showSeparate = !sameBillingToggle.checked;
        billingFields?.classList.toggle('is-hidden', !showSeparate);
        billingFields?.querySelectorAll('input').forEach((inp) => {
            inp.required = showSeparate;
        });
    };
    sameBillingToggle?.addEventListener('change', syncBillingVisibility);
    syncBillingVisibility();

    root.querySelectorAll('[data-shipping-radio]').forEach((radio) => {
        radio.addEventListener('change', refreshServerQuote);
    });

    form?.addEventListener('submit', async (event) => {
        event.preventDefault();
        const finalFeedback = root.querySelector('[data-checkout-final-feedback]');
        const submitBtn = root.querySelector('[data-checkout-submit-btn]');

        if (alertBox) alertBox.innerHTML = '';
        if (finalFeedback) finalFeedback.innerHTML = '';
        if (!validateContainerFields(form)) {
            const msg = 'Please complete all highlighted required fields and accept Terms & Conditions.';
            if (finalFeedback) {
                finalFeedback.innerHTML = `<div class="alert alert--error" role="alert">${msg}</div>`;
            }
            const firstInvalid = form.querySelector('.form-field.is-invalid input, .form-field.is-invalid select, .is-invalid');
            if (firstInvalid && typeof firstInvalid.scrollIntoView === 'function') {
                firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            return;
        }
        if (!root.querySelector('[data-payment-radio]:checked')) {
            if (finalFeedback) {
                finalFeedback.innerHTML = '<div class="alert alert--error" role="alert">No eligible payment method is selected for your cart.</div>';
            }
            return;
        }

        const fd = new FormData(form);
        const payload = {};
        fd.forEach((v, k) => {
            payload[k] = v;
        });
        form.querySelectorAll('input[type="checkbox"]').forEach((chk) => {
            if (chk.name) {
                payload[chk.name] = chk.checked ? '1' : '';
            }
        });

        setButtonLoading(submitBtn, true);
        try {
            const res = await apiRequest(form.getAttribute('data-route') || form.getAttribute('action') || form.action, {
                method: 'POST',
                body: JSON.stringify(payload),
            });

            if (res.payment_method === 'razorpay' && res.razorpay_options) {
                openRazorpayModal(res, finalFeedback, submitBtn);
                return;
            }

            if (res.redirect) {
                window.location.href = appUrl(res.redirect || '/account');
            }
        } catch (err) {
            setButtonLoading(submitBtn, false);
            if (finalFeedback) {
                finalFeedback.innerHTML = `<div class="alert alert--error" role="alert">${escapeHtml(err.message)}</div>`;
            }
        }
    });

    document.addEventListener('lnd:cart-updated', () => {
        renderCheckoutSummary();
        refreshServerQuote();
    });
    renderCheckoutSummary();
    const initSnap = getCartSnapshot(0);
    if (config.payment_eligibility) {
        renderPaymentEligibility(config.payment_eligibility, initSnap.items.length > 0);
    }
    refreshServerQuote();
}

function initOrderRetryButtons() {
    document.addEventListener('click', async (event) => {
        const target = event.target instanceof Element ? event.target : null;
        const btn = target ? target.closest('[data-retry-razorpay]') : null;
        if (!btn) {
            return;
        }
        const endpoint = btn.getAttribute('data-retry-razorpay');
        const feedback = document.querySelector('[data-order-action-feedback]');
        if (!endpoint) {
            return;
        }
        setButtonLoading(btn, true);
        try {
            const res = await apiRequest(endpoint, { method: 'POST' });
            if (res.razorpay_options && typeof window.Razorpay === 'function') {
                const rzp = new window.Razorpay({
                    ...res.razorpay_options,
                    handler: async (rzpRes) => {
                        const verifyRes = await apiRequest(res.verify_url, {
                            method: 'POST',
                            body: JSON.stringify({
                                razorpay_order_id: rzpRes.razorpay_order_id,
                                razorpay_payment_id: rzpRes.razorpay_payment_id,
                                razorpay_signature: rzpRes.razorpay_signature,
                            }),
                        });
                        if (verifyRes.redirect) window.location.href = appUrl(verifyRes.redirect);
                    },
                });
                rzp.open();
            } else if (feedback) {
                feedback.innerHTML = `<div class="alert alert--info" role="status">Razorpay order ${escapeHtml(res.razorpay_options?.order_id || '')} prepared cleanly.</div>`;
            }
        } catch (err) {
            if (feedback) {
                feedback.innerHTML = `<div class="alert alert--error" role="alert">${escapeHtml(err.message)}</div>`;
            }
        } finally {
            setButtonLoading(btn, false);
        }
    });
}

export function initCheckoutAndAccount() {
    initValidatedForms();
    initSinglePageCheckout();
    initOrderRetryButtons();
}
