# Client Change Register — Silveri Connect

Source: client change list received 2026-12-11.
Rule: changes ship in phases. Nothing is marked done until `tsc` + `build` + smoke pass.

## Current architecture (as-is, 2026-12-11)

- **Frontend:** React 18 + Vite + Tailwind, single SPA, routes in `src/lib/routes.ts`.
- **Roles:** `admin` (password → `silveri_admin_token`), `owner` (email+password or access link → 12h signed token in URL/localStorage), guest (public pages, no auth).
- **Backend:** Express app in `server/app.js`, run as a Netlify Function (`netlify/functions/api.js`), rate limiting, zod validation.
- **Storage:** Netlify Blobs via `server/store.js` (key-value, not SQL). Namespaces per entity: `rest/`, `event/`, `queue/`, `order/`, `review_categories/`, `plans/`, `payment/`, `media/`, `short/`, plus indexes (slug, storecode, owner, owneremail).
- **Live modules:** QR Review, QR Menu with orders, Waiting Queue, plans/subscriptions, users/visits tracking, review categories, profiles.

## Phase plan

| Phase | Scope | Status |
|---|---|---|
| P1 | Shared admin/owner console shell: black & white layout, left sidebar, responsive drawer, same cards/buttons. | **done** (deploy `6b1b93d1`) |
| P2 | Business module: add-business fields (owner name, phone, category, plan, amount, dates), all-business table with search/filter/sort/pagination/actions, detail page. | **done** (edit modal + payments + activity snapshot + services) |
| P3 | Plans + payments + expiry lock: plan CRUD, payment history, auto-disable owner login on expiry, renew screen. | **done** 2026-12-11 — plan catalogue editable, services multi-select added |
| P4 | Users module (clients' end users) + `visits` tracking: device ID, IP, QR vs direct, funnel (scanned / reviewed / posted), filters, user detail. | **done** 2026-12-11 — see below |
| P5 | Review page: category selector + "All", per-business-type categories (admin CRUD), personalised suggestions. | **done** 2026-12-11 — see below |
| P6 | Profiles: client profile w/ all QR cards + downloads, admin edit any profile, simple user profile. | **done** 2026-12-11 — shared QR bundle, admin + owner profile editors, logo upload |
| P7 | Digital Menu: veg/non-veg, availability, admin+owner manage, per-user order tracking. | **done** 2026-12-11 — diet tags + customer orders |
| P8 | Permissions matrix enforcement + privacy notice/policy updates. | **done** 2026-12-11 — owner PII stripped, matrix + guest notices |
| P9 | Grace period after expiry + "Subscribe now and unlock" renewal requests + configurable visit retention. | **done** 2026-12-11 — see below |
| P10 | Full checklist audit: business detail now shows every module, admin review date range, and search / sort / pagination on the remaining tables (orders, menu, queue, entries). | **done** 2026-12-11 — see below |
| P11 | Review page **topic filter**: "Filter" chips (default "All") actually swap the review drafts, so picking Food/Service/Staff Behaviour/Hygiene/Pricing gives reviews about that topic. Console light/dark theme. | **done** 2026-12-13 — see below |

## P2/P3 shipped (2026-12-11)

- `server/business.js` — business doc gains `ownerName`, `category`, `status`, and a computed `subscription` block (`plan`, `amount`, `startDate`, `endDate`, `daysLeft`, `status`). Days left and expired status recompute on every read, so no cron is needed.
- `server/app.js` — create/patch accept plan + amount + dates + status; end date is computed from the plan when not supplied; every plan/amount save writes an append-only `payment/<businessId>/<id>` receipt; `GET /api/admin/restaurants/:id/payments` returns subscription + history. Owner login and **every** `/api/owner/*` call are blocked with 403 `"Your plan has expired, please renew."` or the disabled message.
- `src/lib/app-api.ts` — `Subscription`, `Payment` types; create/update payloads and `getBusinessPayments()`.
- `src/components/product/AdminPage.tsx` — create form adds owner name, phone, category, location, plan, amount, start/end date. Business list becomes a table with search, status/plan filters, sort, page size + pagination, View / Edit / Disable / Enable / Delete actions. Edit modal adjusts owner info, status and the whole subscription (saving a plan records a payment). Expanded row shows plan summary and payment history.
- Deferred for later phases: services multi-select per business (needs a `services` field + per-type catalogue), business detail tabs for Users/Reviews (need P4/P5 data), admin-editable plan catalogue (P3).

### Known platform quirk

Netlify Blobs is eventually consistent: a business created through the admin API can take ~5–10 seconds before its owner email index is visible to the owner login request. The login page now tells the owner to wait ~10 seconds in that case. Owner lookups also fall back to scanning businesses when the index is missing.

## Sidebar restructure (2026-12-11)

The admin sidebar now mirrors the client's requested information architecture, with Business split into its own group:

| Group | Items | State |
|---|---|---|
| Main | Dashboard | live |
| Business | All Business, Add Business, Waiting Queue, QR Review, Digital Menu | live |
| Users | All Users, Add User | live (P4) |
| Feedback | Reviews | live (P5: table + category CRUD) |
| Billing | Plans & Subscriptions | editable plan catalogue (name, months, price, hidden), plan usage, expiring in 7 days, renew shortcut |
| Account | Client Profile, My Profile, Settings | profile + account live; settings has the permissions matrix, privacy and security notes |

- **All Business** keeps the full table: search, status/plan filters, sort, pagination, View / Edit / Disable / Delete.
- **Add Business** now has its own page with the create form and a "what happens on create" panel. Creating a business jumps back to All Business with the new row open.
- **Waiting Queue / QR Review / Digital Menu** each have their own list filtered to clients with that module, plus live summary cards (scans, ratings, QR codes / sections, items, available / queue open, served, avg minutes) and a module-specific metric line per row.
- **Plans & Subscriptions** has an editable catalogue (name, duration, list price, hidden) plus plan usage, recorded amount, and clients expiring within 7 days with a Renew shortcut. Per-client plan/amount/date editing stays in All Business → Edit (every save records a payment).
- **Client Profile** shows one client's contact, plan, modules and activity with shortcuts to the full profile and edit modal. **My Profile** shows the admin session and sign-out. **Settings** states the privacy/retention position.
- Users and Reviews are now live pages (P4 and P5); the frozen star-rating and low-rating feedback flow is not touched.

Remaining: per-business services multi-select, admin-editable plan catalogue (P3), permissions/privacy finalisation (P8).

## P4 Users + visits (2026-12-11)

One row per (business, visitor), recomputed from the append-only event log on read — no new writes for tracking and no denial-of-wallet listing.

- **Identity:** browser device ID (`silveri_device_id` in localStorage) is the primary key. If a browser blocks storage or an old event has no device ID, IP + user-agent hash + session is used instead. The waiting queue now stores the same device ID when a guest joins, so a queue name/phone is automatically attached to that person's QR scans.
- **Funnel per visitor:** scans, ratings/reviews, posted-to-Google clicks, private feedback, and QR vs direct source. First/last seen, sessions, rating and latest review text.
- **Admin → All Users:** summary cards (visitors, named, scanned, review given, posted, QR, direct, orders), search (name, phone, device, IP, business), business / source / review / Google filters, sort (newest, oldest, name, scans, rating), page size + pagination. Row actions open a full detail modal with contact, device ID, IP, browser/platform, funnel, and the visit timeline.
- **Admin → Add User:** manual walk-in/phone customer (business, name, phone, email, note) stored under `customer/<businessId>/<id>`. If the same phone later scans on a device, the manual name is merged into that visitor row instead of duplicating. Manual rows can be edited or deleted; tracked rows cannot be deleted.
- **Owner → Customers:** same funnel summary and table scoped to the owner's own business. Owners see name, phone, scans, review status and Google-posted status only. Device ID, IP, browser and user-agent are stripped from the API response (not just hidden in the UI). Queue entries and tracked-entry tables also no longer expose device/IP to owners.
- **Retention:** computed profile window is capped at 1,200 hydrated events per request (newest first) and 250 queue-entry reads for name linking; results are cached for 15 seconds per scope. The window is set in **Settings → Subscription & data limits** (default, 1 week, 1 month or 1 year) and enforced when reads happen; events themselves are not auto-deleted yet.
- **Not yet built:** orders are shown as `0` until the menu order flow (P7) lands; review text/category columns arrive with P5; the per-visitor profile page has no public URL by design.

## P5 Review categories + Reviews console (2026-12-11)

The star-rating flow, the 1–2★ popup and the private-feedback form are untouched. Categories are additive metadata around the existing flow.

- **Public review page:** a "Reviewing" chip row sits under the store identity and before the rating card. `All` is always first, followed by the business type's active categories. The store "Change" switcher is removed from the review page (still available on menu/queue pages). The chosen chip is attached to the rating, text-pick, Google-post and private-feedback events.
- **Defaults per business type** (`server/categories.js`): Restaurant — Food, Taste, Service, Ambience; Salon — Haircut, Hygiene, Staff Behaviour, Pricing; Shop — Product, Staff, Pricing, Cleanliness.
- **Storage:** one document per type, `review_categories/<type>` → `{ items: [{ id, label, order, active, custom }] }`. Defaults seed on the first admin read; after that rename / hide / delete / add are normal durable edits. Unknown or `All` categories are stored as `All`, and labels are capped at 40 chars.
- **Admin → Reviews:** summary cards (reviews, average rating, posted, with text, scanned first, categories used, rated, businesses), search + business / category / rating / posted / **date range** filters, sort (newest, oldest, rating), page size and pagination. Table columns: when, business + event type, customer (name/phone via device ID), category, rating, review text, **Scanned**, **Posted**, View. Detail modal shows the full text, funnel and device (admin-only).
- **Admin → Client Profile activity snapshot:** the selected client's scans, customers, reviews, posted count and orders, plus the latest reviews (rating, category, posted badge) and latest customers, a menu summary (sections / items / available with Veg–Non-veg dots) and the queue status (open / now serving / day). Device and IP remain admin-only.
- **Admin → Review categories:** type tabs (Restaurant / Salon / Shop), add, inline rename, hide/show and delete. Hidden/deleted categories disappear from the public chips immediately; `All` cannot be removed.
- **Events:** `category` is stored in the event value (not the key, so counters are unchanged) and hydrated by `readEventEntries`. Owner `recent` activity shows the category label but the existing device/IP/UA stripping still applies.
- **API:** `GET /api/admin/reviews`, `GET|POST /api/admin/review-categories`, `PATCH|DELETE /api/admin/review-categories/:id` (all admin-only), and `reviewCategories` inside the public restaurant payload.
- **Not yet built:** category-aware review text generation (the text pool is still per rating); owner-side category filtering (owner sees the label only).

## P6 Client profile, owner profile + QR bundle (2026-12-11)

- **Shared QR bundle** (`src/components/product/QrBundle.tsx`): every review, menu and queue card for one outlet in one grid. Each card has a real PNG download (512px canvas), copy-link, the purpose tag and the live URL. If a module is on but has no custom QR yet, a default card for it is added automatically.
- **Admin → Client Profile:** pick any client from the dropdown, then see logo, owner, contact, location, plan + days left, modules, status, QR/review/scans metrics and the full QR bundle. The admin can edit every profile field (business name, owner name, phone, WhatsApp, address, area, city, hours, category, logo URL) and upload a logo directly. Plan, amount, dates, modules and access stay in the "Plan & access" modal.
- **Owner → My Profile:** new sidebar entry. Owners can edit their own business details and upload a logo, and download or copy every QR card. Plan, amount, dates, modules and status are read-only for owners — "Managed by Silveri Connect".
- **Logo storage:** logos are compressed in the browser, uploaded to the same media store as menu photos, saved on the business record and served from `/api/media/:id`. Only `/api/media/...` or `https://` URLs are accepted; anything else is dropped.
- **API:** `PATCH /api/owner/profile`, `POST /api/owner/profile/logo`, `POST /api/admin/restaurants/:id/logo`; `logo` is now part of the admin business create/patch schema and appears in the public payload.
- **Simple user profile:** the P4 Users detail already shows the customer's name, phone, device, IP, scan/review/posted funnel and full timeline; no separate public profile URL by design.
- **Not yet built:** owner login email/password self-service (still admin-managed), logo cropping controls, QR card print sheets.

## P7 Menu diet tags + customer orders (2026-12-11)

The star-rating/feedback flow is still untouched.

- **Veg / non-veg:** every menu item can be tagged Veg, Non-veg or untagged by the owner or admin. Public rows show the standard green/red dot before the name. Tags survive saves; existing items stay untagged until edited.
- **Public menu ordering:** customers tap Add on any item, adjust quantities in a floating cart, add an optional name, phone and kitchen note, then "Place order". The confirmation shows the short order ID and total. Orders are requests — payment stays at the counter.
- **Server-priced orders:** the server resolves every item against the saved active menu and recomputes the total, so a tampered browser can only change quantities. Inactive, unknown or empty item lists are rejected.
- **Storage:** `order/<businessId>/<orderId>` → `{ id, businessId, items, itemCount, total, status, name, phone, note, deviceId, sessionId, ip, userAgent, ts }`; status is `new | served | cancelled`.
- **Owner → Orders:** new sidebar tab (only when the menu module is on) with New / All / Served / Cancelled filters, new/served count and order value, item lines, notes and Mark served / Cancel / Reopen. Device ID, IP, session and user agent are stripped from owner responses.
- **Admin → Users:** the Orders column and summary card now show real order counts, matched to the customer by device ID. Placing an order also records an `order` event, so an order-only visitor appears in the Users table.
- **API:** `POST /api/orders` (public), `GET /api/owner/orders`, `PATCH /api/owner/orders/:id` (owner only); `diet` is part of the menu item schema.
- **Not yet built:** online payment, table numbers, order notifications/printing, admin-wide orders table, per-order device timeline link.

## P8 Permissions enforcement + privacy (2026-12-11)

- **Server-side enforcement:** every `/api/admin/*` route requires the admin bearer token; every `/api/owner/*` route resolves the owner's business from the signed token. Owner tokens are scoped to one business, so an owner cannot read or update another business's orders, users or menu. Disabled businesses and expired plans stay blocked centrally, even with an old token.
- **Owner response hygiene:** device ID, IP, IP hash, browser, platform, session ID, raw visitor key and owner credentials are removed from owner responses (not blanked — the keys are gone). This is now covered by an automated check across `/api/owner`, `/api/owner/stores`, `/api/owner/users`, `/api/owner/menu`, `/api/owner/queue` and `/api/owner/orders`.
- **Admin visibility:** the admin console still shows device ID, IP, browser, session and the full timeline in Users and Reviews; owners see only counts plus customer name/phone and review status for their own business.
- **Public pages:** review, menu and queue payloads contain business information and menu data only — no customer name, phone, device, IP or owner credentials.
- **Settings → Permissions matrix:** a role table (Admin / Owner / Public guest) for businesses, plans, scans, customer contact, IP/device data, modules and users.
- **Settings → Privacy & data:** what is stored, who sees it, retention (1,200 events per business; configurable window from 1 week to 1 year), where it lives (Netlify Blobs collections) and the guest notice.
- **Settings → Security:** password rotation reminder, token scoping and expiry lock, upload limits and URL allow-list.
- **Privacy Policy:** rewritten to name device ID, IP, browser and session storage, menu orders, who sees what, the 90-day default and the deletion contact.
- **Guest notice:** the public review page and the menu order sheet carry a short plain-language line about device ID/IP storage and retention.
- **Not yet built:** a self-service "delete my data" request form (email request is manual today), admin password change from the console.

## P3 Plan catalogue + services (2026-12-11)

- **Admin-editable catalogue** (`server/plans.js`, storage `plans/catalogue`): plan name, duration in months, list price and active/hidden. Defaults ship as 1 month, 2 months, 3 months and 1 year. The first admin read seeds them; rename, reprice, hide, delete and add are durable edits.
- **Stable plan IDs:** once a plan is used, its ID never changes, so existing subscriptions and payment records keep resolving after a rename. Hidden plans disappear from new selections but stay visible on the clients already using them.
- **New plan prices flow through:** choosing a plan pre-fills the amount with the catalogue price (still editable per client), and the server computes the end date from the catalogue duration instead of a hard-coded table. Unknown plan IDs are rejected on create and on edit.
- **Plans & Subscriptions:**
  - catalogue editor table with Add plan, Save catalogue, per-row Name / Months / List price / Active-Hidden / Remove;
  - plan usage and the plan filter now build from the live catalogue, not a fixed list;
  - the existing per-client edit modal selects from the catalogue and shows `label · months`.
- **Services multi-select:** every business now has a `services` list (up to 12, each up to 40 chars). The Add Business form and the Edit business modal show one-tap presets per type (Restaurant: Dine-in, Takeaway, Delivery, Table booking, Catering, Bar; Salon: Haircut, Colouring, Facial, Waxing, Bridal, Spa, Nails; Shop: Retail, Wholesale, Repairs, Home delivery, Custom orders, Rental) plus a free-text comma field. Values are de-duplicated server-side.
- **Where services show:** admin Client Profile and owner My Profile display them as chips. Owners cannot edit services — admin-managed, like plan and modules.
- **API:** `GET /api/admin/plans`, `PUT /api/admin/plans` (admin only); `services` is accepted by business create and update. `PATCH` still records a payment entry whenever the plan changes.
- **Not yet built:** plan price history/audit log, bulk renewal, automatic deletion job.

## P9 Grace, renewal requests + retention settings (2026-12-11)

- **Grace period:** an expired plan no longer locks the console immediately. The admin sets grace days in **Settings → Subscription & data limits** (default **3**, range **0–30**). During grace the owner signs in normally and sees an amber banner: "Your plan has expired… grace ends in N days" with a **Request renewal** button.
- **"Subscribe now and unlock":** when grace runs out, the owner login screen and the dashboard error screen show the plan message plus a **Subscribe now and unlock** action. It sends a renewal request using the login form's email + password (or the signed owner token) — no admin contact needed. One open request per business per 12 hours; repeats return the same request instead of spamming.
- **Admin handling:** **Plans & Subscriptions** starts with a **Renewal requests** panel (business, contact, current plan, requested time, optional note). **Renew** opens the existing edit modal for that client; **Dismiss** closes it. Saving any plan for that business closes its open requests automatically, and the owner can sign in again straight away.
- **Retention setting:** **Settings → Subscription & data limits** offers **Default (90 days), 1 week, 1 month, 1 year**. The value is enforced as the read window for Admin → Users, the user detail view, the owner Customers tab and the visitor linking used by the Reviews table. Events are not auto-deleted yet; the window only decides what is shown.
- **API:** `GET/PUT /api/admin/settings` (admin), `GET /api/admin/renewals`, `POST /api/admin/renewals/:id/dismiss` (admin), `POST /api/owner/renew-request` (login credentials or owner token).
- **Storage:** `settings/platform` (grace + retention) and `renewal/<businessId>/<id>` documents. Deleting a business removes its renewal requests.
- **Not yet built:** notifying the admin by email/Telegram when a request arrives, automatic deletion of events past the retention window, bulk renewal.

## P10 Checklist audit (2026-12-11)

Ran the client's 11-section list against the live code and fixed the gaps found.

- **Business detail = one page for everything:** Client Profile now opens with an **Activity snapshot** — customers, scans, reviews, posted and orders counts; the latest reviews with rating / category / Posted badge; the latest customers with scan + review + posted counts; a **digital menu** summary (sections, items, available, Veg–Non-veg dots); and **waiting queue** status (open / now serving / day). Device and IP remain admin-only, as before.
- **Reviews date range:** Admin → Reviews gains **From / To** date inputs (with Clear dates) alongside search, business, category, rating, posted and sort. The API accepts `from` / `to` (`YYYY-MM-DD`, inclusive) on `GET /api/admin/reviews`.
- **Every table searchable:** Owner → Orders adds a search box (order ID, customer, phone, item, note) and pagination (8 per page); the status filters stay. Owner → Digital Menu adds an item search that filters sections and auto-opens matches. Owner → Queue adds a token / name / phone search over waiting and finished guests. Admin dashboard **Entries** adds search (store, action, text, IP, device, user-agent) plus newest/oldest sort and pagination (20 per page).
- **Already covered and re-verified:** business table (search / status+plan filter / sort / page size / pagination / View–Edit–Disable–Enable–Delete), admin Users and Reviews tab, owner Customers, review category CRUD, plan catalogue, QR bundle downloads, services chips, owner PII stripping, permissions matrix, black-and-white console shell, responsive drawer.
- **Theme toggle:** the shared console header now has a **sun/moon** switch. Both admin and owner can flip between the black console (default) and a bright/white palette; the choice is saved in `localStorage` (`silveri_console_theme`) and applies to the whole console only — public pages stay unchanged. Everything in the console (tables, cards, sidebars, badges, inputs, date pickers) follows the palette.
- **Small fixes from the review:** menu search now shows the whole section when the section name matches (not an empty section), and the dark date inputs get a readable native picker.
- **Test:** `p10-api-test.mjs` checks the review date range (future / past / wide) and that the detail-page data (users + reviews scoped by business, menu + queue present) loads admin-only.
- **Still open by design:** events older than the retention window stay on disk (read window only); owner-side category filtering; no automatic purge job.

## P11 Review topic filter (2026-12-13)

The guest can now actually get **filtered reviews**, not just pick a chip label.

- **Review page:** the row above the rating card is now labelled **Filter** with a `Filter` icon, `All` is the default chip, and every topic chip swaps the drafts. Helper line: "All is the default. Pick a topic (Food, Service, Hygiene …) to get reviews about just that."
- **New API:** `GET /api/public/review-texts/:slug?category=Food` returns `{ category, pool }` for that topic. Only active labels of that business type are accepted — an unknown label folds back to `All`, so a stale link can never inject free text. Demo slug works too (`/r/silveri-demo`).
- **Topic text engine:** `server/reviews.js` gains `categoryPool()` — human-written trait lines per topic (food, taste, service, staff, staff behaviour, behaviour, hygiene, pricing, price, haircut, product, cleanliness, ambience, delivery, waiting, quality) composed with the existing rating openers/closers. Result: 10 drafts per star, 1–2★ negative, 3 neutral, 4–5 positive, instant and free (no AI call per chip). Custom categories fall back to a `The <topic> …` template, so any admin-added label still works.
- **More default topics:** restaurant defaults now `Food, Taste, Service, Staff Behaviour, Ambience, Hygiene, Pricing`; salon `Haircut, Staff Behaviour, Hygiene, Service, Pricing`; shop `Product, Staff Behaviour, Cleanliness, Pricing, Service`. A `DEFAULTS_VERSION` merge adds the new labels to already-seeded stores on read (and persists them on the next admin visit), without wiping custom edits.
- **Client:** topic pools are fetched on first chip tap, cached in state, and the draft list shows "Loading <topic> reviews…" while in flight; a failed fetch silently keeps the neutral pool. Changing the filter resets the picked draft, keeps any text the guest typed. The "AI written / Curated" badge becomes "<Topic> picks".
- **Test:** `p11-review-topics.mjs` (12 checks) — All default, new defaults present, each topic resolves with its own text, unknown topic → All, missing category → 400, unknown store → 404, unlisted label not echoed.
- **Still open:** topic texts are curated (not AI) and are not editable in Admin → review texts yet; the neutral "All" pool remains the AI/curated one.

## Deliverables

### Storage (Netlify Blobs keys)
| Key | Holds |
|---|---|
| `rest/<id>` | business document (now includes `services[]` and full subscription) |
| `event/<businessId>/<id>` | scan / rating / review-pick / Google-post / private-feedback / order events |
| `review_categories/<type>` | per-type review category list (`items[]`) |
| `plans/catalogue` | admin-editable plan catalogue (`items[]`) |
| `settings/platform` | grace days + visit-retention window |
| `renewal/<businessId>/<id>` | owner renewal requests (open / done / dismissed) |
| `payment/<businessId>/<id>` | append-only payment history |
| `order/<businessId>/<id>` | menu orders (items, total, status, contact, device/session/IP) |
| `queue/<businessId>/...` | waiting queue entries |
| `media/<id>` | uploaded logos and menu photos |
| `slug/`, `storecode/`, `owner/`, `owneremail/` | lookup indexes |

No SQL migration. `normalizeBusiness()` lazily adds `services: []` to older businesses on first read.

### Environment variables

- No new required variables for P5–P9. Existing ones continue to work: `ADMIN_PASSWORD`, `AUTH_SECRET`, `VISITOR_RETENTION_DAYS` (default 90; the admin Settings value wins once saved), queue/OTP/Telegram settings.
- Deployment only: `NETLIFY_AUTH_TOKEN` (from `NETLIFY_API_TOKEN`) used by `scripts/deploy.mjs`; never committed.

### Feature test steps

1. **Plan catalogue** — Admin → Plans & Subscriptions. Add a plan (name "6 months", months 6, price 24999), Save; reload and confirm it persists. Create a client with that plan and a blank amount → amount and end date come from the catalogue. Hide a plan → it disappears from new selections but stays on existing clients.
2. **Services** — Admin → Add Business: tap presets, type a custom service, save. Admin → Client Profile shows chips; owner My Profile shows the same chips read-only. Duplicates are removed server-side.
3. **Veg / non-veg + orders** — Owner → Digital Menu: tag items Veg/Non-veg. Open the public menu (`/menu/<slug>` or `/m/<code>`), Add items, set quantities, add name/phone/note, Place order. Owner → Orders shows it as New; Mark served / Cancel / Reopen. Admin → Users counts the order against the device.
4. **Profiles + QR bundle** — Admin → Client Profile: edit contact, upload logo, download each QR. Owner → My Profile: edit own details, upload logo, download the same QR bundle.
5. **Permissions / privacy** — an owner token must get 401 on `/api/admin/*`; owner responses must not contain `deviceId`, `ip`, `browser`, `platform`, `sessionId`; public review/menu payloads must contain no customer PII. Settings shows the role matrix, retention and storage notes.
6. **Grace + renewal** — Admin → Settings → Subscription & data limits: set grace to 3 days. Open the client's edit modal and set the plan end date to yesterday, save. The owner can still sign in; the console shows an amber grace banner with "Request renewal". Set grace to 0 → the owner is locked, sees "Your plan has expired, please renew." plus **Subscribe now and unlock**. Tap it, then check Admin → Plans & Subscriptions → Renewal requests; press Renew, save a plan, and the owner can sign in again.
7. **Retention** — Admin → Settings: switch the visit window to 1 week / 1 month / 1 year, save, and confirm Admin → Users (and the owner Customers tab) only reports that window. Old events stay stored; only the read window changes.
8. **Regression** — `npx tsc --noEmit`, `npm run build`, `npm run test:smoke`, plus the API scripts `p3-api-test.mjs`, `p7-api-test.mjs`, `p8-api-test.mjs`, `p9-api-test.mjs`, `p10-api-test.mjs`.
9. **Business detail + date range** — Admin → Client Profile: open a client and confirm the Activity snapshot shows customers, scans, reviews, menu and queue. Admin → Reviews: set From to a future date → zero rows; set a wide range → all rows return; Clear dates resets.
10. **Owner tables** — Owner → Orders search a name and page with Prev/Next; Owner → Digital Menu search an item and confirm its section opens; Owner → Queue search a token; Admin dashboard → Entries search an action and flip the newest/oldest sort.
11. **Theme** — in either console tap the sun icon in the header: the whole console turns white/bright; tap the moon to return to black. Reload — the choice is remembered, and the public site looks the same in both.




## Conflicts / decisions needed

1. **"REMOVE the current change option from the review page"** — the review page's rating/private-feedback flow is under an existing freeze (no changes to 1–2★ popup / low-rating private feedback). Need explicit confirmation before touching it.
2. **"Black & White theme"** — current product uses black + gold. P1 introduces the monochrome console chrome; inner components get the same treatment only after approval so public pages stay consistent.
3. **Plans & prices** — the catalogue exists (P3) with editable names, durations and list prices; default prices are ₹0 until the client sets them (prices are still undecided — **P9** makes them changeable at any time from Admin → Plans & Subscriptions). Grace period is now built: 3 days by default, admin-editable in Settings.
4. **"Add proper DB tables/collections"** — storage is Netlify Blobs (KV). We will add namespaced collections (`plans`, `payments`, `users`, `visits`, `review_categories`, `orders`, ...) rather than SQL. Same contract, no database migration.
5. **IP + device fingerprint** — legal/privacy: the guest consent note is live (P8) and the retention window is now admin-selectable (P9: default 90 days, 1 week, 1 month, 1 year). Events are still not auto-deleted — the window only limits what the console shows.
6. **Users module** — "users of each client" are currently anonymous public guests. A real registry needs identity (phone/OTP) on review and menu; queue already has optional phone. Need to confirm guests must identify.
7. **Orders** — order capture is live (P7): cart, server-priced order, owner Orders queue with status. Confirm whether online payment/table numbers are needed, and how customers should be notified.

## Google review R&D (item 11)

- **One review per Google account per business/location.** Posting again from the same account edits/replaces that review; it does not add a second one. Different locations of a chain are separate listings, so one account can review each location once.
- **One device with multiple Gmail accounts can leave one review each** (e.g. 2 accounts → up to 2 reviews). Google identifies reviewers by account, not by device. However Google's spam systems also look at device, IP, timing, account age and review velocity, so same-device/same-IP batches are the classic pattern that gets filtered or removed.
- **There is no public numeric cap** on reviews per person or per restaurant. The real ceiling is anti-spam enforcement: per-account-per-location uniqueness, velocity limits and manual/automated spam detection.
- **Google policy (prohibited):** incentivised reviews (discounts, gifts, entries), review gating (asking only happy customers, filtering out unhappy ones), bulk/fake reviews, reviews from employees or competitors, and offering anything in exchange for a review. Soliciting reviews from all customers neutrally is allowed; selective solicitation is not.
- **Consequences:** filtered reviews (not shown), removed reviews, and in serious cases profile suspension. Reviews can disappear later even after being posted.
- **Product implication:** never promise "2 reviews per device" or guaranteed posting. Our tracking records *posted clicks* and the review funnel honestly; it does not verify that a review survived Google's filters.

## Files (P1)

- `src/components/product/ConsoleShell.tsx` — new shared shell.
- `src/components/product/AdminPage.tsx` — uses shell, sidebar nav.
- `src/components/product/OwnerPage.tsx` — uses shell, sidebar nav, sign out.

## 13 Dec (P17 + P18) — landing cleanup, pricing, unified auth

### Landing / public site (P17)
1. **Header** — removed *Review QR* and *FAQ* links; *Find a store* is now **Find the store**; every *Start free* button says **Start now**.
2. **Products** — the grid shows exactly four tools: **AI Review Assistant**, **Digital QR Menu**, **Digital Rewards**, **Waiting Queue**. Old extras (NFC, review stand, etc.) are gone from the landing grid.
3. **Pricing** — three tiers:
   - **Starter — ₹799** per client (one business, core tools).
   - **Growth — Custom**: the *Requirement* form opens (why you need it, outlets, modules); submitting opens a pre-filled mail to `hello@silvericonnect.com`. No fake "request received" screen.
   - **Scale — Talk to us**.
4. **Footer** — *Review console* replaced with **Sign in** (`/login`) and **Create account** (`/signup`).

### One login + signup approval (P18)
1. **Unified login — `/login`** — same form for everyone. Leave email blank (or use the admin email) + admin password → admin console. Owner email + password → owner console. `/owner/login` still opens the same page.
2. **Signup — `/signup`** — business name, type, owner name, phone, email, city, password. On submit a popup confirms the request and shows the **admin mail draft** to copy (draft mode until a mail provider key is added). The approval window is **15 minutes**.
3. **Admin → Users → Signups** — search, status chips (Pending / Approved / Rejected / Expired), minutes-left, **Mail** (copy draft), **Approve**, **Reject**. Approving creates the business record + owner login; the owner can sign in immediately with the same email/password.
4. **Approval gate** — a pending / expired / rejected signup gets a clear 403 message on both login forms; no access until approved.
5. **Forgot / change password — `/owner/forgot`** — creates a one-time 15-minute reset link (draft shown if no provider). `/owner/reset?token=…` sets the new password; the link stops working after one use and the old password stops working.

### Tests
- `npx tsc --noEmit` clean, `npm run build` OK, `npm run test:smoke` all pass (new `smoke-signup.mjs`: unified login roles, signup pending, duplicate 409, approval gate 403, approve creates business, owner login after approval, reset once + expiry, rejected login 403, guest 401s).

### Pending
- Live admin password is still the demo value — rotate `ADMIN_PASSWORD` before handing over.
- Automatic mail (approval + reset) needs one provider key (`RESEND_API_KEY` or `MAIL_WEBHOOK_URL`); until then drafts are copied by hand.

### 14 Dec tweak
- **Find the store** option removed from desktop header, mobile nav, footer/404/demo-hub/brand-finder and the landing hero search box. The `/find` URL still works if someone has an old link, but there is no clickable entry point in the UI.
- **Live demo / Demo** is now static text (not a link) in the desktop header, mobile nav, footer, product-shell header, demo showcase CTA and 404 page. Direct `/demo` URLs still open.
