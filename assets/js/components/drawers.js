/**
 * Controls off-canvas side drawers (Mobile Nav, Wishlist, Cart) and WhatsApp FAB menu.
 */
import { trapFocusKeydown } from './modal.js';

let drawersInitialized = false;

export function openDrawer(drawerId, triggerEl = null) {
    const drawer = document.getElementById(drawerId);
    const backdrop = document.querySelector('[data-drawer-backdrop]');
    if (!drawer || !backdrop) {
        return;
    }

    drawer._returnFocusTo = triggerEl instanceof HTMLElement ? triggerEl : document.activeElement;

    document.querySelectorAll('.side-drawer.is-open').forEach((openEl) => {
        openEl.classList.remove('is-open');
        openEl.setAttribute('aria-hidden', 'true');
    });
    document.querySelectorAll('.dropdown.is-open, [data-lnd-account].is-open').forEach((el) => {
        el.classList.remove('is-open');
        el.querySelector('[aria-expanded="true"]')?.setAttribute('aria-expanded', 'false');
        el.querySelector('[aria-hidden="false"]')?.setAttribute('aria-hidden', 'true');
    });
    const waMenu = document.querySelector('[data-whatsapp-fab-menu].is-open');
    waMenu?.classList.remove('is-open');
    document.querySelector('[data-whatsapp-fab-toggle]')?.setAttribute('aria-expanded', 'false');

    backdrop.classList.add('is-open');
    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    const focusTarget = drawer.querySelector('[data-drawer-autofocus], button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])');
    if (focusTarget instanceof HTMLElement) {
        focusTarget.focus();
    } else {
        drawer.setAttribute('tabindex', '-1');
        drawer.focus();
    }
}

export function closeDrawers() {
    const backdrop = document.querySelector('[data-drawer-backdrop]');
    let returnTarget = null;
    document.querySelectorAll('.side-drawer.is-open').forEach((drawer) => {
        if (!returnTarget && drawer._returnFocusTo instanceof HTMLElement && drawer._returnFocusTo.isConnected) {
            returnTarget = drawer._returnFocusTo;
        }
        drawer.classList.remove('is-open');
        drawer.setAttribute('aria-hidden', 'true');
    });
    backdrop?.classList.remove('is-open');
    if (!document.querySelector('.modal-backdrop.is-open')) {
        document.body.style.overflow = '';
    }
    if (returnTarget && !returnTarget.closest('.side-drawer')) {
        returnTarget.focus();
    }
}

export function initDrawersAndFab() {
    if (drawersInitialized) {
        return;
    }
    drawersInitialized = true;

    document.addEventListener('click', (event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (!target) {
            return;
        }

        const waToggle = target.closest('[data-whatsapp-fab-toggle]');
        if (waToggle) {
            const waMenu = document.querySelector('[data-whatsapp-fab-menu]');
            if (waMenu) {
                const open = waMenu.classList.toggle('is-open');
                waToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
            }
            return;
        }

        const openTrigger = target.closest('[data-drawer-open]');
        if (openTrigger) {
            const id = openTrigger.getAttribute('data-drawer-open');
            if (id) {
                openDrawer(id, openTrigger);
            }
            return;
        }

        if (target.closest('[data-drawer-close]') || target.matches('[data-drawer-backdrop]')) {
            closeDrawers();
            return;
        }

        const waFabMenu = document.querySelector('[data-whatsapp-fab-menu].is-open');
        const waFabBtn = document.querySelector('[data-whatsapp-fab-toggle]');
        if (waFabBtn && waFabMenu && !target.closest('.whatsapp-fab-wrap')) {
            waFabMenu.classList.remove('is-open');
            waFabBtn.setAttribute('aria-expanded', 'false');
        }
    });

    document.addEventListener('keydown', (event) => {
        const openDrawerEl = document.querySelector('.side-drawer.is-open');
        if (event.key === 'Tab' && openDrawerEl && !document.querySelector('.modal-backdrop.is-open')) {
            trapFocusKeydown(event, openDrawerEl);
            return;
        }
        if (event.key === 'Escape') {
            if (openDrawerEl) {
                closeDrawers();
            }
            const waFabMenu = document.querySelector('[data-whatsapp-fab-menu].is-open');
            const waFabBtn = document.querySelector('[data-whatsapp-fab-toggle]');
            if (waFabMenu && waFabBtn) {
                const wasInsideWa = waFabMenu.contains(document.activeElement);
                waFabMenu.classList.remove('is-open');
                waFabBtn.setAttribute('aria-expanded', 'false');
                if (wasInsideWa && waFabBtn instanceof HTMLElement) {
                    waFabBtn.focus();
                }
            }
        }
    });
}
