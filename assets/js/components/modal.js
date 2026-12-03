/**
 * Accessible modal dialog controller supporting triggers, Escape, and backdrop dismissal.
 */
/**
 * Trap Tab / Shift+Tab keyboard focus inside an active modal or side drawer.
 */
export function trapFocusKeydown(event, container) {
    if (event.key !== 'Tab' || !container) {
        return;
    }
    const focusables = Array.from(container.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter((el) => {
        if (!(el instanceof HTMLElement)) return false;
        const style = window.getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden' && (el.offsetParent !== null || style.position === 'fixed');
    });

    if (focusables.length === 0) {
        event.preventDefault();
        if (container instanceof HTMLElement) {
            if (!container.hasAttribute('tabindex')) container.setAttribute('tabindex', '-1');
            container.focus();
        }
        return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && (document.activeElement === first || !container.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
    }
}

export function openModal(modalBackdrop, triggerEl = null) {
    if (!modalBackdrop) {
        return;
    }

    modalBackdrop._returnFocusTo = triggerEl || document.activeElement;
    modalBackdrop.classList.add('is-open');
    modalBackdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    const focusTarget = modalBackdrop.querySelector('[data-modal-autofocus], button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])');
    if (focusTarget instanceof HTMLElement) {
        focusTarget.focus();
    } else if (modalBackdrop instanceof HTMLElement) {
        modalBackdrop.setAttribute('tabindex', '-1');
        modalBackdrop.focus();
    }
}

export function closeModal(modalBackdrop) {
    if (!modalBackdrop) {
        return;
    }

    modalBackdrop.classList.remove('is-open');
    modalBackdrop.setAttribute('aria-hidden', 'true');

    if (!document.querySelector('.modal-backdrop.is-open')) {
        document.body.style.overflow = '';
    }

    if (modalBackdrop._returnFocusTo instanceof HTMLElement && modalBackdrop._returnFocusTo.isConnected) {
        modalBackdrop._returnFocusTo.focus();
    }
}

export function initModals() {
    document.addEventListener('click', (event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (!target) {
            return;
        }

        const openTrigger = target.closest('[data-modal-open]');
        if (openTrigger) {
            const modalId = openTrigger.getAttribute('data-modal-open');
            const modal = modalId ? document.getElementById(modalId) : null;
            openModal(modal, openTrigger);
            return;
        }

        const closeTrigger = target.closest('[data-modal-close]');
        if (closeTrigger) {
            closeModal(closeTrigger.closest('.modal-backdrop'));
            return;
        }

        if (target.classList.contains('modal-backdrop') && target.getAttribute('data-static-backdrop') !== 'true') {
            closeModal(target);
        }
    });

    document.addEventListener('keydown', (event) => {
        const openModals = document.querySelectorAll('.modal-backdrop.is-open');
        const topModal = openModals.length > 0 ? openModals[openModals.length - 1] : null;
        if (!topModal) {
            return;
        }
        if (event.key === 'Escape') {
            closeModal(topModal);
            return;
        }
        trapFocusKeydown(event, topModal);
    });
}
