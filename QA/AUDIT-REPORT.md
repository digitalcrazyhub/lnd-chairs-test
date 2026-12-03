# LND Chairs Audit Report

Audit date: 2026-12-03

## Scope

The local XAMPP installation, 60 HTML pages, PHP backend, JavaScript modules, CSS files, rewrite routing, and live MySQL-backed API were inspected.

## Verified

- JavaScript syntax: PASS for all `assets/js/**/*.js` files.
- PHP syntax: PASS for the PHP backend files checked.
- Homepage at `http://localhost/lnd-chair/`: PASS.
- Direct HTML routes: PASS for tested storefront pages.
- Clean storefront routes: PASS for `/chairs`, `/product/{slug}`, and `/account/dashboard`.
- MySQL-backed categories API: PASS.
- MySQL-backed products API: PASS.
- CSRF endpoint: PASS.
- Unauthenticated session endpoint: PASS; correctly returns 401.
- Invalid customer login: PASS; correctly returns 401.

## Fixed

| ID | Area | Finding | Fix |
|---|---|---|---|
| AUD-001 | `.htaccess` | The root subdirectory was redirected into an invalid filesystem-style URL. | Removed the broad trailing-slash redirect; clean routes now preserve `/lnd-chair/`. |
| AUD-002 | `.htaccess` | Several admin pages had no clean routes. | Added routes for catalogue, sales, quotations, storefront, import, and system admin pages. |
| AUD-003 | `.htaccess` | Apache error documents used absolute domain-independent paths. | Changed to relative ErrorDocument targets for subdirectory deployments. |
| AUD-004 | `backend/public/index.php` | `.env` values were loaded after session and core bootstrap setup. | Moved environment loading before session initialization and application bootstrap. |
| AUD-005 | `backend/core/Response.php` | API responses used mixed legacy envelopes. | Added standardized `success`, `message`, and `errors` fields while retaining existing payload fields for compatibility. |
| AUD-006 | `assets/js/core/global-data.js` | Live category fallback used demo data. | Removed demo fallback for category API loading. |

## Blocked / Not Verified

- Browser interaction testing for all 60 pages requires Playwright or equivalent browser automation.
- Visual responsive testing at 320, 375, 425, 768, 1024, 1280, 1440, and 1920 pixels was not executed.
- Full customer registration, login, checkout, payment, quotation, and address workflows require test-account credentials or safe test records.
- Full admin workflows require valid admin credentials and a non-destructive test database.
- Razorpay integration is BLOCKED until valid Razorpay credentials are configured.
- Production deployment and the `https://lndchairs.com` route need production-server verification.
- Mail delivery is BLOCKED until SMTP credentials are configured.
