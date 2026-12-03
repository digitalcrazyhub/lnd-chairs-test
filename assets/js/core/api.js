import { API_BASE_URL, appUrl, assetUrl } from './url.js';

export { appUrl, assetUrl };

export function getCsrfToken() {
    const meta = document.querySelector('meta[name="csrf-token"]');
    return meta ? meta.getAttribute('content') || '' : '';
}

/**
 * Sends API and form requests to the PHP backend.  Relative paths are kept
 * same-origin so the static frontend and API can be deployed together.
 */
export async function apiRequest(url, options = {}) {
    if (options.signal && options.signal.aborted) {
        const abortErr = new DOMException('Aborted', 'AbortError');
        throw abortErr;
    }
    const method = (options.method || 'GET').toUpperCase();
    const headers = new Headers(options.headers || {});
    if (!headers.has('Accept')) headers.set('Accept', 'application/json');
    if (options.body && typeof options.body === 'string' && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
    }
    if (method !== 'GET' && method !== 'HEAD') {
        let csrf = getCsrfToken();
        if (!csrf) {
            try {
                const csrfResponse = await fetch(appUrl('/api/csrf'), {
                    headers: { Accept: 'application/json' },
                    credentials: 'same-origin',
                });
                if (csrfResponse.ok) {
                    const csrfData = await csrfResponse.json();
                    csrf = csrfData.csrf_token || '';
                    let meta = document.querySelector('meta[name="csrf-token"]');
                    if (!meta) {
                        meta = document.createElement('meta');
                        meta.setAttribute('name', 'csrf-token');
                        document.head.appendChild(meta);
                    }
                    meta.setAttribute('content', csrf);
                }
            } catch {
                csrf = '';
            }
        }
        if (csrf) headers.set('X-CSRF-TOKEN', csrf);
    }
    let resolvedUrl = url;
    if (typeof url === 'string') {
        if (/^\/(?:api|login|register|logout|account|orders|admin)(?:\/|$)/.test(url)) {
            resolvedUrl = url.startsWith('/api/')
                ? `${API_BASE_URL}${url.slice('/api'.length)}`
                : `${API_BASE_URL}${url}`;
        } else if (!/^https?:/i.test(url)) {
            resolvedUrl = url;
        }
    }
    const response = await fetch(resolvedUrl, {
        ...options,
        method,
        headers,
        credentials: 'same-origin',
    });
    const text = await response.text();
    let data = {};
    if (text) {
        try { data = JSON.parse(text); } catch { throw new Error(text || 'Invalid server response'); }
    }
    if (!response.ok) {
        const error = new Error(data.message || data.error || `Request failed (${response.status})`);
        error.status = response.status;
        error.data = data;
        throw error;
    }
    return data;
}
