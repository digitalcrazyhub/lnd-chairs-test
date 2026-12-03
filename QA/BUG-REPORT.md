# LND Chairs Bug Report

## Confirmed Bugs

| Bug ID | File / Page | Element | Problem | Root Cause | Fix Applied | Test Result | Status |
|---|---|---|---|---|---|---|---|
| BUG-001 | `.htaccess` | Homepage `/lnd-chair/` | Trailing-slash rewrite generated an invalid Location header. | Generic trailing-slash rule applied to the deployment prefix. | Removed the generic redirect rule. | `http://localhost/lnd-chair/` returns 200. | FIXED |
| BUG-002 | `.htaccess` | Admin brands/subcategories/variations pages | Clean admin URLs returned 404 or fell through to compatibility behavior. | Missing rewrite rules. | Added clean routes for 15 admin areas. | `/admin/brands` returns 200 locally. | FIXED |
| BUG-003 | `.htaccess` | 404/500 documents | Error documents were not portable for subdirectory installs. | Absolute or domain-specific document paths. | Changed to relative error documents. | Not browser-verified. | FIXED |
| BUG-004 | `backend/public/index.php` | Session/API bootstrap | Environment settings could be unavailable during session initialization. | `.env` loading occurred after `session_start()`. | Loaded `.env` before session initialization. | PHP syntax PASS. | FIXED |
| BUG-005 | `backend/core/Response.php` | API responses | Success and failure payloads had inconsistent top-level fields. | Responses were assembled ad hoc in route closures. | Added compatibility envelope normalization. | Categories API now includes `success` and `message`. | FIXED |
| BUG-006 | `assets/js/core/global-data.js` | Live category loading | Category API failure could fall back to demo catalogue data. | Hardcoded fallback was coupled to the live loader. | Removed the demo fallback. | Static check PASS; browser fallback needs Playwright. | FIXED |

## Open Items

| ID | Status | Reason |
|---|---|---|
| BUG-007 | BLOCKED | Full browser button/dropdown/modal inventory needs browser automation. |
| BUG-008 | BLOCKED | Customer/admin credentials and a safe test database are unavailable in the current context. |
| BUG-009 | BLOCKED | Visual responsive behavior was not measured across the required viewport list. |
