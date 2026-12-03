# LND Chairs PHP Backend

This directory contains the framework-free PHP/MySQL backend for LND Chairs.

## Layout

- `config/` - application, database, and CORS configuration
- `core/` - framework-level building blocks
- `controllers/`, `models/`, `services/` - application layers
- `routes/` - API route definitions
- `database/` - schema, seeders, and migrations
- `middleware/` - request middleware
- `public/` - web server document root
- `storage/` - runtime logs and uploaded files

## Installation

1. PHP 8.2+ and MySQL 8+ are required.
2. Create `/backend/.env` from `.env.example` and set the database credentials.
3. Import `database/schema.sql`, then `database/seeders.sql`.
4. Enable Apache `mod_rewrite` or configure the same single-file rewrite on Nginx.
5. Point the API document root at `backend/public`. Keep `backend/.env`, SQL files,
   source code, and logs outside public web root. The static frontend remains at
   the project root and communicates with same-origin `/api/*` routes.

The seed creates an administrator:
`admin@lndchairs.test` / `Admin@123`

Razorpay credentials are optional until checkout is configured; payment
verification refuses to accept credentials or signatures that are missing.

## Deployment test report

Passed locally:
- PHP lint across backend PHP source files.
- JavaScript syntax checks for the URL, API, and SEO modules.
- `/api/csrf` JSON response.
- `OPTIONS` API response with JSON/CORS headers.
- Dynamic `/sitemap.php` XML output and database-derived published product/category entries.

Not yet verifiable in this environment:
- Apache `.htaccess` execution and live SSL behavior.
- DNS and `lndchairs.com` connectivity.
- Production MySQL credentials.
- Live Razorpay credentials and webhook delivery.
- Browser refresh/accessibility tests for every route.
