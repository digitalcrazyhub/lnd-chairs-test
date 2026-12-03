import { apiRequest, appUrl } from '../core/api.js';
import { mountAuthShell } from '../global/auth-shell.js';
import { mountStorefrontShell } from '../global/storefront-shell.js';
import { initCarousel } from './carousel.js';
import { initDrawersAndFab } from './drawers.js';
import { initSiteHeader } from './site-header.js';
import { initCartAndWishlist } from './cart-wishlist.js';
import { initCatalogAndPdp } from './catalog-pdp.js';
import { initCheckoutAndAccount } from './checkout-account.js';
import { initPages } from './pages.js';
import { initUi, setButtonLoading } from './ui.js';

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/**
 * Wires newsletter signup, wholesale RFQ submission, and Tamil Nadu pincode checks to PHP/MySQL endpoints.
 */
function initStorefrontForms() {
    const newsletterForm = document.querySelector('[data-newsletter-form]');
    if (newsletterForm) {
        newsletterForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            if (newsletterForm.dataset.submitting === '1') {
                return;
            }
            const emailInput = newsletterForm.querySelector('input[type="email"]');
            const feedback = document.querySelector('[data-newsletter-feedback]');
            const submitBtn = newsletterForm.querySelector('button[type="submit"]');
            const val = emailInput ? emailInput.value.trim() : '';

            if (!val || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
                if (feedback) {
                    feedback.innerHTML = '<div class="alert alert--error" role="alert">Please enter a valid email address.</div>';
                }
                return;
            }

            newsletterForm.dataset.submitting = '1';
            setButtonLoading(submitBtn, true);
            try {
                const res = await apiRequest(appUrl('/api/newsletter'), {
                    method: 'POST',
                    body: JSON.stringify({ email: val }),
                });
                if (feedback) {
                    feedback.innerHTML = `<div class="alert alert--success" role="status">${escapeHtml(res.message || 'Subscribed for catalogue alerts and seasonal institutional offers.')}</div>`;
                }
                newsletterForm.reset();
            } catch (err) {
                if (feedback) {
                    feedback.innerHTML = `<div class="alert alert--error" role="alert">${escapeHtml(err.message)}</div>`;
                }
            } finally {
                delete newsletterForm.dataset.submitting;
                setButtonLoading(submitBtn, false);
            }
        });
    }

    const wholesaleForm = document.querySelector('[data-wholesale-form]');
    if (wholesaleForm) {
        wholesaleForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            if (wholesaleForm.dataset.submitting === '1') {
                return;
            }
            const nameField = wholesaleForm.querySelector('[name="contact_name"]');
            const phoneField = wholesaleForm.querySelector('[name="phone"]');
            const feedback = document.querySelector('[data-wholesale-feedback]');
            const submitBtn = wholesaleForm.querySelector('button[type="submit"]');

            const nameOk = nameField && nameField.value.trim().length >= 2;
            const phoneDigits = phoneField ? phoneField.value.replace(/\D+/g, '') : '';
            const phoneOk = phoneDigits.length >= 10;

            nameField?.closest('.form-field')?.classList.toggle('is-invalid', !nameOk);
            phoneField?.closest('.form-field')?.classList.toggle('is-invalid', !phoneOk);

            if (!nameOk || !phoneOk) {
                if (feedback) {
                    feedback.innerHTML = '<div class="alert alert--error" role="alert">Please enter your contact name and a valid 10-digit mobile number.</div>';
                }
                return;
            }

            wholesaleForm.dataset.submitting = '1';
            setButtonLoading(submitBtn, true);
            try {
                const payload = {};
                new FormData(wholesaleForm).forEach((v, k) => {
                    payload[k] = v;
                });
                const endpoint = wholesaleForm.getAttribute('action') || appUrl('/api/wholesale-enquiry');
                const res = await apiRequest(endpoint, {
                    method: 'POST',
                    body: JSON.stringify(payload),
                });
                if (feedback) {
                    feedback.innerHTML = `<div class="alert alert--success" role="status">${escapeHtml(res.message || 'Wholesale enquiry submitted.')}</div>`;
                }
                wholesaleForm.reset();
            } catch (err) {
                if (feedback) {
                    feedback.innerHTML = `<div class="alert alert--error" role="alert">${escapeHtml(err.message)}</div>`;
                }
            } finally {
                delete wholesaleForm.dataset.submitting;
                setButtonLoading(submitBtn, false);
            }
        });
    }

    const pincodeBtn = document.querySelector('[data-pincode-check-btn]');
    const pincodeInput = document.querySelector('[data-pincode-check-input]');
    const pincodeResult = document.querySelector('[data-pincode-check-result]');
    if (pincodeBtn && pincodeInput && pincodeResult) {
        pincodeBtn.addEventListener('click', async () => {
            const code = pincodeInput.value.trim();
            setButtonLoading(pincodeBtn, true);
            try {
                const res = await apiRequest(appUrl('/api/pincode-check'), {
                    method: 'POST',
                    body: JSON.stringify({ pincode: code }),
                });
                pincodeResult.innerHTML = `<span class="form-success">${escapeHtml(res.message)}</span>`;
            } catch (err) {
                pincodeResult.innerHTML = `<span class="form-error">${escapeHtml(err.message)}</span>`;
            } finally {
                setButtonLoading(pincodeBtn, false);
            }
        });
    }
}

let storefrontInitialized = false;

function bootStorefront() {
    if (storefrontInitialized) {
        return;
    }
    storefrontInitialized = true;
    mountStorefrontShell();
    mountAuthShell();
    initUi();
    initPages();
    initCarousel();
    initDrawersAndFab();
    initSiteHeader();
    initCartAndWishlist();
    initCatalogAndPdp();
    initCheckoutAndAccount();
    initStorefrontForms();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootStorefront);
} else {
    bootStorefront();
}
