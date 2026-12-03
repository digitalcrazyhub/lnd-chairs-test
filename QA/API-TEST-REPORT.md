# LND Chairs API Test Report

## Executed API Checks

| Test ID | Endpoint | Method | Expected | Actual | Status |
|---|---|---|---|---|---|
| API-001 | `/api/categories` | GET | 200 category records | 200 with MySQL category records | PASS |
| API-002 | `/api/products` | GET | 200 product records | 200 with 9 published products | PASS |
| API-003 | `/api/csrf` | GET | 200 CSRF token | 200 with session token | PASS |
| API-004 | `/api/auth/me` | GET | 401 when unauthenticated | 401 JSON response | PASS |
| API-005 | `/api/auth/login` | POST | 401 invalid credentials | 401 JSON validation response | PASS |

## Security and Response Findings

- Prepared SQL statements are used in the routes checked.
- CSRF validation exists for mutation routes.
- Customer order and address queries restrict records to the authenticated customer.
- Admin mutation routes check `Auth::admin()`.
- Checkout computes totals and cart values on the server rather than trusting submitted prices.
- API responses now normalize `success`, `message`, and failure `errors` fields.

## Blocked API Checks

- Successful registration/login/logout and session persistence require test credentials.
- Cart and wishlist mutations require a browser session or a controlled curl session.
- Checkout and order placement should not be run against live inventory or payment records.
- Razorpay create/verify is BLOCKED until credentials are configured.
- Webhook signature testing is BLOCKED without valid Razorpay credentials.
- Admin CRUD operations require valid admin credentials and a test database.
