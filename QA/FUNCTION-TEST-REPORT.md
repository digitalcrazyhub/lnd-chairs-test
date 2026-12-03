# LND Chairs Function Test Report

## Executed Checks

| Test ID | Area | Test | Result | Status |
|---|---|---|---|---|
| FN-001 | Routing | Homepage clean route | 200 response | PASS |
| FN-002 | Routing | Direct `/chairs.html` route | 200 response | PASS |
| FN-003 | Routing | Clean `/chairs` route | 200 response | PASS |
| FN-004 | Routing | Clean product route | 200 response | PASS |
| FN-005 | Routing | Clean account route | 200 response | PASS |
| FN-006 | Routing | Clean admin brands route | 200 response | PASS |
| FN-007 | JavaScript | Syntax check all modules | No syntax errors | PASS |
| FN-008 | PHP | Syntax check backend files | No syntax errors | PASS |
| FN-009 | API | `/api/categories` | MySQL data returned | PASS |
| FN-010 | API | `/api/products` | 9 published products returned | PASS |
| FN-011 | API | `/api/csrf` | Session CSRF token returned | PASS |
| FN-012 | API | `/api/auth/me` | 401 for no session | PASS |
| FN-013 | Authentication | Invalid login | 401 with validation message | PASS |

## Not Executed

- Add/remove cart and wishlist behavior.
- Checkout and payment workflows.
- Customer register/login/logout/profile/address operations.
- Password reset delivery and reset completion.
- Search, filters, sorting, and pagination in a browser.
- All dropdown, drawer, modal, and mobile navigation interactions.
- Admin CRUD and status operations.
- Print/download/export/import functions.
- Keyboard, focus, Escape, outside-click, and scroll-lock behavior.
