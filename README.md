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

## Admin
- Admin URL: `/admin.html` (section deep links supported, e.g. `/admin.html?section=crm` or `?section=checkout`)
- The admin dashboard contains treatments/prices, voucher settings, homepage content, gallery preview, contact/hours, CRM, bookings placeholder, checkout prototype, and settings.
- Current admin data is saved in browser localStorage only. It is not authenticated, shared across devices, or connected to the public pages. It is not safe for real customer data or real payment use.
- **Admin-to-website content publishing is not yet connected.** Next required work: secure admin authentication, Cloudflare D1 (or another shared database), Worker API endpoints, data access rules, content publishing integration, booking system, and payment integration. Cloudflare bindings/configuration must be set up in the Cloudflare dashboard before those backend features can run.

## Launch content still needs confirmation
Treatment names, prices, durations, location, phone/WhatsApp, opening hours, social links and booking workflow currently contain placeholders or illustrative sample content and should be confirmed before commercial use.

## Deployment
The connected Cloudflare Worker is `mai-spa-preview`; the production custom domains are configured in Cloudflare. GitHub main-branch changes are expected to trigger deployment through the connected deployment setup, but each deployment should be checked in Cloudflare.
