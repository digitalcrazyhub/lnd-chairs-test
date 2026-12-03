/**
 * Accessible dropdown menu controller with click toggle, keyboard navigation,
 * outside-click close, and Escape focus restoration.
 */
let dropdownsInitialized = false;

export function closeAllDropdowns(except = null) {
    document.querySelectorAll('.dropdown.is-open').forEach((dropdown) => {
        if (dropdown === except) {
            return;
        }
        dropdown.classList.remove('is-open');
        dropdown.querySelector('[data-dropdown-trigger]')?.setAttribute('aria-expanded', 'false');
        dropdown.querySelector('.dropdown__menu')?.setAttribute('aria-hidden', 'true');
    });
}

function setDropdownOpen(container, open) {
    const trigger = container.querySelector('[data-dropdown-trigger]');
    const menu = container.querySelector('.dropdown__menu');
    container.classList.toggle('is-open', open);
    trigger?.setAttribute('aria-expanded', open ? 'true' : 'false');
    menu?.setAttribute('aria-hidden', open ? 'false' : 'true');
}

function getMenuItems(dropdown) {
    return Array.from(dropdown.querySelectorAll('.dropdown__menu [role="menuitem"], .dropdown__menu a, .dropdown__menu button'))
        .filter((el) => !el.disabled && !el.closest('[aria-hidden="true"]'));
}

export function initDropdowns() {
    if (dropdownsInitialized) {
        return;
    }
    dropdownsInitialized = true;

    document.querySelectorAll('.dropdown').forEach((dropdown) => {
        if (!dropdown.classList.contains('is-open')) {
            dropdown.querySelector('.dropdown__menu')?.setAttribute('aria-hidden', 'true');
        }
    });

    document.addEventListener('click', (event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (!target) {
            return;
        }

        const trigger = target.closest('[data-dropdown-trigger]');
        if (trigger) {
            event.preventDefault();
            const container = trigger.closest('.dropdown');
            if (!container) {
                return;
            }
            const willOpen = !container.classList.contains('is-open');
            closeAllDropdowns(container);
            const megaPanel = document.querySelector('[data-lnd-mega-panel].is-open');
            megaPanel?.classList.remove('is-open');
            megaPanel?.setAttribute('aria-hidden', 'true');
            document.querySelector('[data-lnd-mega-trigger]')?.setAttribute('aria-expanded', 'false');
            document.querySelector('[data-lnd-search-popover].is-open')?.classList.remove('is-open');
            const accountWrap = document.querySelector('[data-lnd-account].is-open');
            if (accountWrap) {
                accountWrap.classList.remove('is-open');
                accountWrap.querySelector('[data-lnd-account-trigger]')?.setAttribute('aria-expanded', 'false');
                accountWrap.querySelector('[data-lnd-account-menu]')?.setAttribute('aria-hidden', 'true');
            }
            setDropdownOpen(container, willOpen);
            return;
        }

        const item = target.closest('.dropdown__item');
        if (item) {
            const container = item.closest('.dropdown');
            if (container) {
                const labelEl = container.querySelector('[data-dropdown-label]');
                if (labelEl && item.textContent) {
                    container.querySelectorAll('.dropdown__item').forEach((el) => el.classList.remove('is-selected'));
                    item.classList.add('is-selected');
                    labelEl.textContent = item.textContent.trim();
                }
                closeAllDropdowns();
            }
            return;
        }

        if (!target.closest('.dropdown')) {
            closeAllDropdowns();
        }
    });

    document.addEventListener('keydown', (event) => {
        const target = event.target instanceof Element ? event.target : null;
        const trigger = target ? target.closest('[data-dropdown-trigger]') : null;
        const openDropdown = document.querySelector('.dropdown.is-open');

        if (event.key === 'Escape') {
            if (openDropdown) {
                const prevTrigger = openDropdown.querySelector('[data-dropdown-trigger]');
                closeAllDropdowns();
                prevTrigger?.focus();
            }
            return;
        }

        if (trigger && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            const container = trigger.closest('.dropdown');
            if (!container) {
                return;
            }
            if (!container.classList.contains('is-open')) {
                closeAllDropdowns(container);
                setDropdownOpen(container, true);
            }
            const items = getMenuItems(container);
            if (items.length > 0) {
                const idx = event.key === 'ArrowUp' ? items.length - 1 : 0;
                items[idx].focus();
            }
            return;
        }

        if (openDropdown && openDropdown.contains(target)) {
            const items = getMenuItems(openDropdown);
            if (items.length === 0) {
                return;
            }
            const curIdx = items.indexOf(target);
            if (event.key === 'ArrowDown') {
                event.preventDefault();
                items[(curIdx + 1) % items.length].focus();
            } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                items[(curIdx - 1 + items.length) % items.length].focus();
            } else if (event.key === 'Home') {
                event.preventDefault();
                items[0].focus();
            } else if (event.key === 'End') {
                event.preventDefault();
                items[items.length - 1].focus();
            }
        }
    });
}
