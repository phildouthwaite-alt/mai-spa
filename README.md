# MaiSpa — website and admin prototype

MaiSpa website hosted on Cloudflare Worker static assets and connected to the GitHub repository.

## Public website pages
- `index.html` — Home
- `story.html` — Our Story
- `treatments.html` — Treatments
- `prices.html` — Prices
- `vouchers.html` — Gift Vouchers
- `gallery.html` — Gallery
- `contact.html` — Contact
- `booking.html` — Book Now (booking backend not yet connected)

All public pages are separate HTML pages with shared brand navigation and styles. `pages.css` styles individual layouts. The homepage treatment CTA links to the dedicated Treatments page.

## Admin security — required before use

Protect the admin using **Cloudflare Zero Trust Access**. Create a self-hosted application for hostname `maispa.eu` and path `/admin.html*` (cover `/admin*` if possible), then create an Allow policy limited to the owner email address(es) using one-time PIN/email authentication. Do not use an Everyone policy. Verify access from a private/incognito browser: unauthorised visitors should be blocked and the owner should receive the Access login challenge. This edge protection is not configured by repository code and must be completed in the Cloudflare dashboard.

Until this policy is active and the secure backend is built, do not enter real customer/booking/payment information. The current admin is a browser-local prototype; Access protects the page, but it does not turn localStorage into secure shared storage.

## Secure multi-user admin — setup before operational use

The repository now includes a Worker authentication backend, D1 schema migration, login page, staff management UI and role/permission API. **This is code committed to GitHub, not yet deployed/configured in Cloudflare.** Do not use real customer data until setup and tests are completed.

### Cloudflare deployment checklist
1. Create a D1 database named `mai-spa-db` in Cloudflare.
2. Run `migrations/0001_auth.sql` against that database. After the SEO/analytics build, also run `migrations/0002_seo_analytics.sql`.
3. Copy the D1 database ID into `wrangler.toml` in place of `REPLACE_WITH_D1_DATABASE_ID`.
4. Configure the Worker static-assets binding `ASSETS` and D1 binding `DB`; confirm the deployment uses `worker/index.js` as entry point and the static asset directory is the repository root with backend/migrations/config excluded.
5. Set Worker secret `BOOTSTRAP_SECRET` to a long random value. (The one-time owner setup page is `/bootstrap.html`.)
6. Deploy the Worker with the custom domains `maispa.eu` and `www.maispa.eu` assigned to the Worker. Confirm API routes are handled by Worker, not only static hosting.
7. Visit `/bootstrap.html` and create the first owner account using the secret set in Worker secrets. The bootstrap endpoint refuses if any user already exists. Remove the bootstrap page from public assets or leave it (the endpoint is permanently locked after first user); rotate/remove the bootstrap secret after owner creation.
8. Test login, logout, session expiry, rate limiting, owner-only actions, permission restrictions and staff disabling in a private browser. Verify disabled staff sessions no longer work.
9. Add Cloudflare Access as an optional additional layer if desired, but it must not prevent staff username/password login for authorised staff.

### Roles
- Owner: full access, manages all staff/roles.
- Manager: operational management and staff access (not owner privileges).
- Receptionist, Therapist, Accounts: preset permissions.
- Custom: granular permissions JSON.

Staff usernames are unique. Passwords are PBKDF2-HMAC-SHA256 with 310,000 iterations and per-user salts; session tokens are random and stored hashed, sessions use Secure/HttpOnly/SameSite=Strict cookies, CSRF tokens, rate-limited login attempts, and audit entries. API authorization checks are server-side. Temporary-password accounts are routed through a forced password-change page, and password reset revokes sessions. Staff management includes create account, enable/disable, role assignment at creation, and admin password reset. The current custom-permission form accepts a JSON permission map. The current public admin modules still contain localStorage prototype features; those are not yet migrated to D1 and should not be used for real customer data.

## SEO Studio and analytics
- SEO Studio is added to the admin with per-page title, description, canonical URL, Open Graph title/description/image, preview and checklist scoring.
- The Worker applies saved SEO metadata when serving public HTML pages. Settings are stored in D1 and require the `settings` permission (Owner by default).
- A privacy-conscious analytics tracker asks visitors to accept or reject analytics before tracking. It stores aggregate page-view counts and hashed anonymous visitor IDs only; no names, emails or phone numbers are collected.
- Analytics reports include total page views, distinct anonymous visitors across the selected period, top pages, traffic source categories, devices, and daily/weekly/monthly chart modes. Analytics requires the `reports` permission.
- Run `migrations/0002_seo_analytics.sql` in Cloudflare D1 Console before deployment of the new modules. The tracker will not work until this migration is applied.
- `sitemap.xml` and `robots.txt` are included. Submit `https://maispa.eu/sitemap.xml` in Google Search Console after deployment. SEO controls do not guarantee ranking or immediate indexing.

## Admin
- Admin URL: `/admin.html` (section deep links supported, e.g. `/admin.html?section=crm` or `?section=checkout`)
- The admin dashboard contains treatments/prices, voucher settings, homepage content, gallery preview, contact/hours, CRM, bookings placeholder, checkout prototype, and settings.
- Current admin data is saved in browser localStorage only. It is not authenticated, shared across devices, or connected to the public pages. It is not safe for real customer data or real payment use.
- **Admin-to-website content publishing is not yet connected.** Next required work: secure admin authentication, Cloudflare D1 (or another shared database), Worker API endpoints, data access rules, content publishing integration, booking system, and payment integration. Cloudflare bindings/configuration must be set up in the Cloudflare dashboard before those backend features can run.

## Launch content still needs confirmation
Treatment names, prices, durations, location, phone/WhatsApp, opening hours, social links and booking workflow currently contain placeholders or illustrative sample content and should be confirmed before commercial use.

## Deployment
The connected Cloudflare Worker is `mai-spa-preview`; the production custom domains are configured in Cloudflare. GitHub main-branch changes are expected to trigger deployment through the connected deployment setup, but each deployment should be checked in Cloudflare.
