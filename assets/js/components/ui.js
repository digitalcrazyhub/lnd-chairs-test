import { initModals } from './modal.js';
import { initDropdowns } from './dropdown.js';
import { lucideSvg } from '../core/dom.js';
import { initSeo } from '../core/seo.js';
import { initGlobalInteractions } from '../core/global-interactions.js';

let uiInitialized = false;

const PW_STRENGTH_LABELS = [
    'Use 8+ characters with letters, numbers & a symbol.',
    'Weak — add more characters or a number.',
    'Fair — include uppercase and numbers for better security.',
    'Good — add a special symbol to make it strong.',
    'Strong password.',
];

function initPasswordControls() {
    document.addEventListener('click', (event) => {
        const target = event.target instanceof Element ? event.target : null;
        const btn = target ? target.closest('[data-password-toggle]') : null;
        if (!btn) {
            return;
        }

        event.preventDefault();
        const targetId = btn.getAttribute('data-password-toggle');
        const input = (targetId ? document.getElementById(targetId) : null)
            || btn.closest('.auth-input-wrap, .form-field')?.querySelector('input[type="password"], input[type="text"]');
        if (!(input instanceof HTMLInputElement)) {
            return;
        }

        const wasFocused = document.activeElement === input;
        const selStart = wasFocused ? input.selectionStart : null;
        const selEnd = wasFocused ? input.selectionEnd : null;
        const show = input.type === 'password';

        input.type = show ? 'text' : 'password';
        btn.setAttribute('aria-pressed', show ? 'true' : 'false');
        btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
        btn.innerHTML = lucideSvg(show ? 'eye-off' : 'eye', 16);

        if (wasFocused && selStart !== null && selEnd !== null) {
            try {
                input.setSelectionRange(selStart, selEnd);
            } catch {
                // Ignore selection API errors on transition
            }
        }
    });

    document.addEventListener('input', (event) => {
        const input = event.target instanceof HTMLInputElement ? event.target : null;
        if (!input || !input.hasAttribute('data-password-strength-input') || !input.id) {
            return;
        }
        const meter = document.querySelector(`[data-password-strength="${input.id}"]`);
        const label = meter?.querySelector('[data-strength-label]');
        if (!meter || !label) {
            return;
        }

        const val = input.value;
        let score = 0;
        if (val.length >= 8) score++;
        if (/[a-z]/.test(val) && /[A-Z]/.test(val)) score++;
        if (/\d/.test(val)) score++;
        if (/[^A-Za-z0-9]/.test(val)) score++;
        if (val.length > 0 && score === 0) score = 1;
        meter.setAttribute('data-level', String(score));
        label.textContent = PW_STRENGTH_LABELS[score] || PW_STRENGTH_LABELS[0];
    });
}

/**
 * Toggles loading state on buttons consistently without shifting layout.
 */
export function setButtonLoading(button, isLoading) {
    if (!button) {
        return;
    }
    button.classList.toggle('is-loading', isLoading);
    button.disabled = isLoading;
    button.setAttribute('aria-busy', isLoading ? 'true' : 'false');
}

function initAlerts() {
    document.addEventListener('click', (event) => {
        const target = event.target instanceof Element ? event.target : null;
        const closeBtn = target ? target.closest('[data-alert-close]') : null;
        if (!closeBtn) {
            return;
        }
        closeBtn.closest('.alert')?.remove();
    });
}

function initGlobalUtilityControls() {
    document.addEventListener('click', (event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (!target) {
            return;
        }

        const printBtn = target.closest('[data-print-btn]');
        if (printBtn) {
            event.preventDefault();
            window.print();
            return;
        }

        const demoPageLink = target.closest('[data-demo-pagination]');
        if (demoPageLink) {
            event.preventDefault();
            const nav = demoPageLink.closest('.pagination');
            nav?.querySelectorAll('[data-demo-pagination]').forEach((item) => {
                item.classList.remove('is-active');
                item.removeAttribute('aria-current');
            });
            demoPageLink.classList.add('is-active');
            demoPageLink.setAttribute('aria-current', 'page');
        }
    });

    document.addEventListener('submit', (event) => {
        const form = event.target instanceof HTMLFormElement ? event.target : null;
        if (form && form.hasAttribute('data-demo-prevent-submit')) {
            event.preventDefault();
        }
    });
}

export function initUi() {
    if (uiInitialized) {
        return;
    }
    uiInitialized = true;
    initModals();
    initDropdowns();
    initAlerts();
    initPasswordControls();
    initGlobalUtilityControls();
    initSeo();
    initGlobalInteractions();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initUi);
} else {
    initUi();
}
