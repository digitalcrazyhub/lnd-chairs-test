import { apiRequest, appUrl } from '../core/api.js';
import { formatInr } from '../core/currency.js';
import { debounce } from '../core/dom.js';

let headerInitialized = false;

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function initHeaderAccountMenu(headerRoot, closeAllOverlays) {
    const accountWrap = headerRoot.querySelector('[data-lnd-account]');
    const trigger = headerRoot.querySelector('[data-lnd-account-trigger]');
    const menu = headerRoot.querySelector('[data-lnd-account-menu]');
    if (!accountWrap || !trigger || !menu) {
        return { close: () => {} };
    }

    function setOpen(open) {
        accountWrap.classList.toggle('is-open', open);
        trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
        menu.setAttribute('aria-hidden', open ? 'false' : 'true');
    }

    function getItems() {
        return Array.from(menu.querySelectorAll('[role="menuitem"], a, button'))
            .filter((el) => !el.disabled && !el.closest('[aria-hidden="true"]'));
    }

    trigger.addEventListener('click', (event) => {
        event.preventDefault();
        const willOpen = !accountWrap.classList.contains('is-open');
        closeAllOverlays('account');
        setOpen(willOpen);
    });

    accountWrap.addEventListener('keydown', (event) => {
        const items = getItems();
        if (event.key === 'Escape' && accountWrap.classList.contains('is-open')) {
            setOpen(false);
            trigger.focus();
            return;
        }
        if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && document.activeElement === trigger) {
            event.preventDefault();
            if (!accountWrap.classList.contains('is-open')) {
                closeAllOverlays('account');
                setOpen(true);
            }
            const nextItems = getItems();
            if (nextItems.length > 0) {
                nextItems[event.key === 'ArrowUp' ? nextItems.length - 1 : 0].focus();
            }
            return;
        }
        if (accountWrap.classList.contains('is-open') && items.length > 0) {
            const idx = items.indexOf(document.activeElement);
            if (event.key === 'ArrowDown') {
                event.preventDefault();
                items[(idx + 1) % items.length].focus();
            } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                items[(idx - 1 + items.length) % items.length].focus();
            } else if (event.key === 'Home') {
                event.preventDefault();
                items[0].focus();
            } else if (event.key === 'End') {
                event.preventDefault();
                items[items.length - 1].focus();
            }
        }
    });

    return { close: () => setOpen(false), container: accountWrap };
}

function initHeaderMegaMenu(headerRoot, closeAllOverlays) {
    const wrapper = headerRoot.querySelector('[data-lnd-mega-wrapper]');
    const trigger = headerRoot.querySelector('[data-lnd-mega-trigger]');
    const panel = headerRoot.querySelector('[data-lnd-mega-panel]');
    if (!wrapper || !trigger || !panel) {
        return { close: () => {}, wrapper: null };
    }

    let hoverTimer = null;

    function setOpen(open) {
        panel.classList.toggle('is-open', open);
        trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
        panel.setAttribute('aria-hidden', open ? 'false' : 'true');
    }

    trigger.addEventListener('click', (event) => {
        event.preventDefault();
        const willOpen = !panel.classList.contains('is-open');
        closeAllOverlays('mega');
        setOpen(willOpen);
    });

    wrapper.addEventListener('mouseenter', () => {
        if (window.innerWidth >= 1024) {
            clearTimeout(hoverTimer);
            closeAllOverlays('mega');
            setOpen(true);
        }
    });

    wrapper.addEventListener('mouseleave', () => {
        if (window.innerWidth >= 1024) {
            hoverTimer = setTimeout(() => setOpen(false), 160);
        }
    });

    return { close: () => setOpen(false), wrapper };
}

function initHeaderSearchBox(headerRoot, closeAllOverlays) {
    const wrap = headerRoot.querySelector('[data-lnd-search-wrap]');
    const input = headerRoot.querySelector('[data-lnd-search-input]');
    const categorySelect = headerRoot.querySelector('[data-lnd-search-cat]');
    const popover = headerRoot.querySelector('[data-lnd-search-popover]');
    if (!wrap || !input || !popover) {
        return { close: () => {}, wrap: null };
    }

    let activeController = null;

    function closePopover() {
        popover.classList.remove('is-open');
    }

    function showLoading() {
        closeAllOverlays('search');
        popover.innerHTML = '<div class="loading-state"><span class="spinner spinner--sm"></span> Searching LND Chairs...</div>';
        popover.classList.add('is-open');
    }

    async function runSearch() {
        const query = input.value.trim();
        const selectedCategory = categorySelect ? categorySelect.value.trim() : '';

        if (query.length < 2 && selectedCategory === '') {
            closePopover();
            popover.innerHTML = '';
            return;
        }

        if (activeController) {
            activeController.abort();
        }
        activeController = new AbortController();

        const params = new URLSearchParams();
        if (query !== '') params.set('q', query);
        if (selectedCategory !== '') params.set('category', selectedCategory);

        try {
            const data = await apiRequest(`${appUrl('/api/search')}?${params.toString()}`, {
                signal: activeController.signal,
            });
            const matches = Array.isArray(data.items) ? data.items : [];

            if (matches.length === 0) {
                popover.innerHTML = `
                    <div class="empty-state">
                        <p class="empty-state__title">No chairs matched "${escapeHtml(query)}"</p>
                        <p class="empty-state__text">Try keywords like executive, mesh, waiting, cafeteria, or SKU.</p>
                    </div>`;
                popover.classList.add('is-open');
                return;
            }

            popover.innerHTML = matches.map((item) => `
                <a href="${escapeHtml(item.url)}" class="search-hit">
                    <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" class="search-hit__img" width="48" height="48">
                    <div>
                        <div class="search-hit__title">${escapeHtml(item.name)}</div>
                        <div class="search-hit__meta">${escapeHtml(item.category)} &bull; ${escapeHtml(item.sku)}</div>
                    </div>
                    <div class="search-hit__price">${escapeHtml(formatInr(item.price))}</div>
                </a>
            `).join('');
            popover.classList.add('is-open');
        } catch (err) {
            if (err && err.name === 'AbortError') {
                return;
            }
            closePopover();
        }
    }

    const runDebounced = debounce(runSearch, 200);

    input.addEventListener('input', () => {
        if (input.value.trim().length >= 2) {
            showLoading();
        }
        runDebounced();
    });

    categorySelect?.addEventListener('change', () => {
        if (input.value.trim().length >= 1 || categorySelect.value !== '') {
            showLoading();
            runSearch();
        } else {
            closePopover();
            popover.innerHTML = '';
        }
    });

    return { close: closePopover, wrap };
}

export function initSiteHeader() {
    if (headerInitialized) {
        return;
    }
    const headerRoot = document.querySelector('[data-lnd-header]');
    if (!headerRoot) {
        return;
    }
    headerInitialized = true;

    let accountCtl = { close: () => {}, container: null };
    let megaCtl = { close: () => {}, wrapper: null };
    let searchCtl = { close: () => {}, wrap: null };

    function closeAllOverlays(except = '') {
        if (except !== 'account') accountCtl.close();
        if (except !== 'mega') megaCtl.close();
        if (except !== 'search') searchCtl.close();
        document.querySelectorAll('.dropdown.is-open').forEach((d) => {
            d.classList.remove('is-open');
            d.querySelector('[data-dropdown-trigger]')?.setAttribute('aria-expanded', 'false');
            d.querySelector('.dropdown__menu')?.setAttribute('aria-hidden', 'true');
        });
    }

    accountCtl = initHeaderAccountMenu(headerRoot, closeAllOverlays);
    megaCtl = initHeaderMegaMenu(headerRoot, closeAllOverlays);
    searchCtl = initHeaderSearchBox(headerRoot, closeAllOverlays);

    document.addEventListener('click', (event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (!target) {
            return;
        }
        if (accountCtl.container && !target.closest('[data-lnd-account]')) {
            accountCtl.close();
        }
        if (megaCtl.wrapper && !target.closest('[data-lnd-mega-wrapper]')) {
            megaCtl.close();
        }
        if (searchCtl.wrap && !target.closest('[data-lnd-search-wrap]')) {
            searchCtl.close();
        }
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            if (accountCtl.container?.classList.contains('is-open')) {
                accountCtl.close();
                headerRoot.querySelector('[data-lnd-account-trigger]')?.focus();
            }
            const megaWasOpen = Boolean(headerRoot.querySelector('[data-lnd-mega-panel].is-open'));
            megaCtl.close();
            if (megaWasOpen) {
                headerRoot.querySelector('[data-lnd-mega-trigger]')?.focus();
            }
            const searchPop = headerRoot.querySelector('[data-lnd-search-popover]');
            const focusInsideSearch = Boolean(searchPop?.contains(document.activeElement));
            searchCtl.close();
            if (focusInsideSearch) {
                headerRoot.querySelector('[data-lnd-search-input]')?.focus();
            }
        }
    });
}
