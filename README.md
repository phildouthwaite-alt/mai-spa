# MaiSpa — website and admin

MaiSpa is a Thai massage and therapy website with a multi-user admin backend, customer CRM, treatments, booking management, checkout records, gift voucher issuance and editable public-site content.

## Public website
- `index.html`, `story.html`, `treatments.html`, `prices.html`, `vouchers.html`, `gallery.html`, `contact.html`, `booking.html`
- Shared styles: `styles.css`, `pages.css`
- `public-content.js` loads published homepage, contact and opening-hours content from the Worker.
- `public-booking.js` loads active treatments and submits appointment requests to `/api/booking-requests`.
- Public and staff booking forms record the number of people attending (1–20, default 1). Group requests require staff confirmation of therapist availability and total price; the existing treatment price and slot logic are unchanged.
- Public booking submissions are saved with status `pending`; they are requests, not confirmed appointments. Staff must contact the customer and confirm availability.
- Public booking requests are limited to five per IP-hash per hour. The raw client IP is not stored in this rate-limit table.

## Admin and API
- Admin: `/admin.html`; login: `/login.html`
- Worker entry point: `worker/index.js`
- D1 binding: `DB`; database name: `mai-spa-db`
- Static asset binding: `ASSETS`
- Worker name: `mai-spa-preview`
- Current operational modules include CRM/customer history, treatments, bookings, transaction recording, voucher issuance, website content publishing and Finance.
- Finance records business expenses by category, supplier, date, due date, payment status, payment method and recurring pattern. It reports recorded sales, paid expenses, outstanding bills, net after paid expenses, category breakdowns and payment-method totals. Recurring entries are labels only; future bills are not auto-created.
- Card terminal processing is not integrated. Card payments are recorded after staff manually confirm the terminal result.
- Gift voucher issuance is implemented; online voucher redemption/balance management is not yet implemented.
- Gallery currently previews existing image assets; secure upload/replacement is not implemented.
- SEO and aggregate analytics modules are included. Analytics reports approximate countries and cities for successful public HTML page views using Cloudflare request metadata. Only daily location aggregates and short-lived, location-free daily deduplication tokens are added; existing analytics records are preserved. Older records cannot be backfilled with location.

## Required D1 migrations

Apply these SQL files to the same D1 database, in numerical order, before using the corresponding features:

1. `migrations/0001_auth.sql` — users, sessions, login attempts and audit foundation.
2. `migrations/0002_seo_analytics.sql` — SEO settings and aggregate analytics.
3. `migrations/0003_operational_system.sql` — customers, treatments, bookings, transactions and treatment history.
4. `migrations/0004_vouchers.sql` — voucher settings and issued vouchers.
5. `migrations/0005_site_content.sql` — editable public website content.
6. `migrations/0006_public_booking.sql` — public booking request rate-limit storage.
7. `migrations/0007_finance.sql` — expense categories and business expense records.
8. `migrations/0008_booking_holds.sql` — 30-minute public booking holds.
9. `migrations/0009_booking_calendar.sql` — Microsoft 365 calendar event references.
10. `migrations/0010_notification_preferences.sql` — explicit customer opt-ins for SMS and WhatsApp appointment updates.
11. `migrations/0011_analytics_geo.sql` — daily aggregate country/city reporting and short-lived daily deduplication tokens. The Worker also initializes these new tables idempotently on first use.

12. `migrations/0012_booking_attendance.sql` — persistent attendee counts. The Worker initializes this table idempotently on first use; older bookings without a count display one person.
13. `migrations/0013_booking_preferences.sql` — optional customer-requested therapist, distinct from staff assignment. Existing bookings have no preference.
14. `migrations/0014_staff_rota.sql` — manager/owner staff shift scheduling, initialized idempotently by the Worker.
Do not apply these migrations to a different database from the Worker `DB` binding.

## Cloudflare deployment checklist
1. Confirm the D1 database `mai-spa-db` exists and that its ID matches `wrangler.toml`.
2. Check which migrations are already recorded as applied in the Cloudflare D1 Console, then run only the unapplied migrations in numerical order. Migration 0010 must be applied before enabling saved SMS/WhatsApp preferences.
3. Confirm Worker bindings: `DB` points to `mai-spa-db`; `ASSETS` points to the static asset directory. Confirm `worker/index.js` is the Worker entry point and backend/config/migration files are excluded from public assets.
4. Confirm the Worker secret `BOOTSTRAP_SECRET` is configured. Do not put this secret in GitHub or public messages.
5. Deploy the Worker and confirm `maispa.eu` and `www.maispa.eu` are routed to it.
6. Confirm the owner account exists, then test login, logout, session expiry, permissions, staff access and password changes.
7. Test public booking with a non-production test customer. Confirm the request appears as pending in the admin bookings list, then test staff confirmation and cancellation.
8. Test the public content editor and verify changes appear on the public pages.
9. Do not enter real customer information until migrations, deployment, access controls and end-to-end tests are verified.

## Messaging configuration

- Email uses Microsoft Graph from `bookings@maispa.eu` and requires Worker secrets `MS_TENANT_ID`, `MS_CLIENT_ID`, and `MS_CLIENT_SECRET`.
- SMS uses Twilio and requires Worker secrets `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM_NUMBER`.
- WhatsApp uses the Meta WhatsApp Cloud API and requires Worker secrets `META_WA_PHONE_NUMBER_ID`, `META_WA_ACCESS_TOKEN`, and `META_WA_BOOKING_TEMPLATE_NAME`. Optional secrets: `META_WA_API_VERSION` and `META_WA_TEMPLATE_LANGUAGE`.
- The admin Notifications panel provides connection status and controlled test sends. WhatsApp free-form test messages may only be accepted during an open 24-hour customer service window; automated appointment updates use the approved template name configured above.
- Public booking forms request separate, optional consent for SMS and WhatsApp service updates. Unchecked preferences are stored as off. No marketing messages are sent by these notification routes.

## Security notes
The Worker enforces server-side role permissions, session cookies, CSRF checks on authenticated write requests, password hashing with PBKDF2-HMAC-SHA256 (100,000 iterations) and login attempt limits. This code-level protection does not replace deployment verification, HTTPS, secure Cloudflare configuration or appropriate staff access controls.

## Features not yet complete
- Live card terminal integration (including Revolut/JCC).
- Gift voucher redemption, balance tracking and payment validation.
- Secure gallery image upload and replacement.
- Provider configuration and live end-to-end testing for email, SMS and WhatsApp.
- Approved Meta WhatsApp booking-update template configuration (five body placeholders: customer name, treatment, status, date, time).
- Final confirmation of treatment catalogue, prices, contact details, opening hours and other launch content.

## Deployment status
Repository commits do not by themselves prove that Cloudflare has deployed the latest code or that migrations have been applied. Verify the Worker deployment and D1 schema in Cloudflare before relying on the live site.


## Public language support
The language selector provides English plus built-in Greek, Thai, Russian, German and French translations of the current public content. It remembers the visitor's selection on their device. Other languages use the visitor's browser translation; no paid API, external translator script, or new subscription is used. Newly edited text and unusual server errors may need new translations or browser translation. Non-English homepage views use the same responsive content, colours and images in real HTML instead of the original English-only desktop artwork. Booking values, voucher amounts and prices are not translated.

## Finance reporting
The Finance tab offers management summary, income/transaction detail, expense detail and outstanding bill reports for an inclusive date range. Preview the report, then print or choose Save as PDF in the browser. Reports are accessible only with Finance permissions. Income uses recorded UTC transaction dates and expenses use expense dates and current statuses, consistently with the existing dashboard. Part-paid records show gross amounts, because partial payment amounts are not stored. These reports are operational, not statutory accounting or tax reports.

## Shift rota and therapist requests
Owner and staff-management users can view, add, edit and remove same-day shifts in the weekly Shift Rota, using Cyprus local time. The rota guards against overlapping shifts by staff name; it does not alter online booking availability or automatically assign therapists. Preferred therapist names are optional free-text requests, kept separately from the assigned therapist.
