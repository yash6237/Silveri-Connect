# Silveri Connect — Changes Plan (Step 0: reverse-engineering only)

**Status:** DRAFT — awaiting your answers to the numbered questions in §6.
**Prepared:** 14 Dec 2026
**Scope:** your 13-Dec client request, PHASE 1 → PHASE 6.
**Important:** this document contains **no implementation**. No source file was changed in this step.

---

## 0. Constraints I will honour (from your brief + earlier frozen scope)

1. **Remove = comment out / flag, never delete.** Use `// REMOVED per client 13-Dec` markers and keep the code behind a flag. Hide the **route** too, not just the nav link.
2. **Rename user-visible labels only.** Internal IDs, KV keys and DB fields stay unless a rename is genuinely required — then I write a migration.
3. **Every count/stat** goes into one reusable `StatCard`, fed by efficient backend aggregation endpoints (indexed/prefix-scoped reads, no hard-coded numbers), with loading / empty / error states.
4. **Every admin action** (mail, approve, reject, disable, edit plan) = backend role check + confirmation modal for destructive actions + success/error toast.
5. **New data tables** = pagination + date filter + CSV export where useful in admin.
6. **Responsive on every screen I touch** (console already has a mobile drawer via `ConsoleShell`).
7. **Frozen from the earlier agreement:** star-rating flow, 1–2★ popup, and low-rating private-feedback flow must not change without an explicit yes (see Q3).
8. **Never print/commit secrets.** Approval/reset/renewal mail stays draft-copy mode unless a provider key is configured.

**Current-vs-target gaps for these rules:** there is no `StatCard` today (local `Stat` in `AdminPage.tsx`, `Kpi` in `DashboardBoxes.tsx`, inline cards in `OwnerPage.tsx`); confirmations use native `window.confirm`; toasts are local timed state. These will be consolidated as part of Phases 1–3.

---

## 1. Tech stack (as it exists today)

| Layer | Current choice | Notes |
| --- | --- | --- |
| Frontend | React 18 + TypeScript + Vite 6 | `src/main.tsx`, `src/App.tsx` |
| Styling | Tailwind CSS + custom `src/index.css` tokens (dark/amber, console light theme) | `tailwind.config.js` |
| Icons / motion / QR / 3D | `lucide-react`, `framer-motion`, `qrcode.react`, `three` + `@react-three/fiber` + `drei` | 3D orb lazy-loaded in `Hero.tsx` |
| Router | **Custom client router**, no react-router: `src/lib/routes.ts` (`parseRoute`) + `src/App.tsx` dispatch | supports path routes and legacy `#hash` routes |
| State | Local React hooks only; `localStorage` for `silveri_admin_token`, `silveri_owner_session`, etc. | no Redux/Zustand |
| API | Node 22 ESM + Express 4, all routes in `server/app.js` (~4.3k lines), `zod` validation | serverless-http wrapper `netlify/functions/api.js` |
| Storage | Custom KV document store `server/store.js`: **Netlify Blobs** (`silveri-app`) in prod, **`node:sqlite`** locally, JSON-file fallback | no SQL schema, no ORM, no migration framework |
| Auth | Custom HMAC-signed bearer tokens (12h TTL), scrypt password hashes, `ADMIN_PASSWORD`, in-memory per-IP rate limits | `app.js` ~479–513, 600–657 |
| Email | `server/mail.js` (renewal: Resend / webhook / draft-only), `server/signup.js` (approval + reset drafts) | no provider key configured live |
| Notifications | `server/notify.js` — SMS (Fast2SMS/Twilio/webhook), WhatsApp (Meta/webhook), queue alerts | separate from email |
| Hosting | Netlify static + functions, `netlify.toml`, `scripts/deploy.mjs` | SPA fallback + specific route rewrites |
| Scheduled jobs | **None today.** Subscription expiry is computed on read; queue retention pruned lazily on read | need a Netlify scheduled function for the daily expiry job |

---

## 2. Route map (today)

### Marketing site
| URL | Component | Notes |
| --- | --- | --- |
| `/` | `src/components/LandingPage.tsx` | composes Nav, Hero, Goals, Products, Journey, Industries, WhyUs, Testimonials, NFCShowcase, DemoShowcase, ReviewStudio, Pricing, AboutStrip, FAQ, StartCTA, Footer, MobileNav |
| `/demo` | `src/components/DemoHubPage.tsx` | "Live demo" hub; cards link to `/review|/menu|/queue/silveri-demo` |
| `/changelog` | `src/components/ChangelogPage.tsx` | |
| `/find`, `/search` | `src/components/product/FindPage.tsx` | **route still live**, nav/search entry removed 14-Dec (Phase 4 asks for final decision) |
| planned | new `Company`, `Industries`, `About` pages | placeholder components + routes + redirects needed |

### Super Admin panel
| URL | Component | Internal views (`AdminView` state, no URLs) |
| --- | --- | --- |
| `/admin` | `src/components/product/AdminPage.tsx` | `dashboard`, `business-all`, `business-add`, `business-queue`, `business-review`, `business-menu`, `users-all`, `signups`, `reviews`, `plans`, `client-profile`, `my-profile`, `settings` |

Shell/layout: `src/components/product/ConsoleShell.tsx` (desktop sidebar + mobile drawer + theme toggle). Breadcrumbs/titles are inside `AdminPage.tsx`.

### Client (owner) panel
| URL | Component | Internal tabs (`Tab` state) |
| --- | --- | --- |
| `/owner/:token` (legacy token URL) | `src/components/product/OwnerPage.tsx` | `overview`, `texts`, `menu`, `queue`, `customers`, `profile` |
| — | `src/components/product/OwnerLoginPage.tsx` | also serves `/login` (unified) |
| — | `src/components/product/PasswordPages.tsx` | `OwnerForgotPage`, `OwnerResetPage` |

No URL per tab today. `OrdersPanel.tsx` exists but is **not mounted** in `OwnerPage.tsx`.

### Auth pages
| URL | Component | API |
| --- | --- | --- |
| `/login` | `OwnerLoginPage.tsx` | `POST /api/auth/login` (admin or owner, redirect by role) |
| `/signup` | `SignupPage.tsx` | `POST /api/signup` |
| `/owner/login` | alias of `/login` | `POST /api/owner/login` |
| `/owner/forgot` | `OwnerForgotPage.tsx` | `POST /api/owner/forgot` |
| `/owner/reset?token=` | `OwnerResetPage.tsx` | `POST /api/owner/reset` |

### Public QR / customer routes
`/review/:slug`, `/menu/:slug`, `/queue/:slug`, `/r/:code`, `/m/:code`, `/q/:code`, `/x/:code`, `/b/:brandId`, `/c/:id` → `PublicReviewPage`, `PublicMenuPage`, `PublicQueuePage`, `ShortLinkPage`, `BrandFinderPage`, `CustomerPage`. Legacy `#review`, `#r/...`, `#admin`, `#owner/...` hashes are parsed in `routes.ts`.

`netlify.toml` has explicit 200-rewrites for each real route and a final `/* → /404.html` 404, so hiding a route means removing its rewrite + its `parseRoute` case (commented out, not deleted).

---

## 3. Data models — current storage vs target

| Model | Where it lives now | Shape / notes | Target change |
| --- | --- | --- | --- |
| **Business** | `rest/<id>` via `server/business.js` `normalizeBusiness` | `id, slug, name, type, brandId, storeCode, owner{token,email,passHash}, status(active\|disabled), subscription{plan,planLabel,amount,startDate,endDate,daysLeft,status}, modules{review,menu,queue}, qrs[], menu{}, review{}, queue{}, geo, createdAt` | add `pending/approved/rejected` statuses, persist `planId` + computed status, add `features[]`/`enabledProducts` |
| **Owner / User** | embedded `owner{}` + `owneremail/<email>`, `ownerstores/<email>`, `owner/<token>` | one owner email → 2–3 businesses already supported by `ownerstores/` index | admin "Users" needs owner identities too (Q16) |
| **Customer** | `customer/<businessId>/...` (manual records), computed profiles in `server/visitors.js`, queue entries carry `deviceId/phone` | visitor profile computed, not stored; owner view strips device/IP/browser/platform | per-product "users" count definition needed (Q17) |
| **Plan / Subscription** | `plans/catalogue`, embedded `subscription` on business, `payment/<id>/<payId>`, `renewal/<id>/<renId>` | catalogue items are `{id,label,months,price,active,order}` — **no feature flags**; `daysLeft/status` computed on read (`business.js` `planDaysLeft`) | add feature flags to plan + business; persist status; daily cron marks expired |
| **QR** | `qrs[]` on business + `x/<shortCode>` → `{businessId,qrId,purpose,createdAt}` | purposes `review\|menu\|queue` | keep; add product label to scan events |
| **Scan** | `ev/<restId>~<paddedTs>~<type>~<rating>~<qrId>~<rand>` (`server/events.js`) | types `scan,select,push,private,rate,order`; `userAgent` in value; stats computed by listing keys | add dedicated scan event with `qrId, businessId, product, ts, userAgent` (new `scan/` prefix) |
| **Review** | `review.texts` on business, `pool/<id>`, `ev/` `rate` events, `fb/<...>` private notes | rating buckets 1–5; **frozen flow** | only add "User Reviews" reading view + customisable draft text; do not change flow (Q3) |
| **ReviewCategory** | `review_categories/<type>` (`server/categories.js`) | `{type,items[{id,label,order,active,custom}],version,updatedAt}` | already a tab in `ReviewsPanel.tsx` — confirm structure (Q19) |
| **WaitingQueue** | `queue/<businessId>/<YYYY-MM-DD>/<ts~entryId>` | separate from reviews ✔; entry `{token,name,phone,partySize?,status,joinedAt,day}` | keep separate; expose full details to owner; rework admin screen (Q12) |
| **DigitalMenu** | `menu.sections` on business + `media/<imgId>` | sections/items with image, diet, active | add sample "Demo menu" (preview/clone); remove review page from inside menu |
| **Loyalty / Rewards** | **marketing only** — `Mockup.tsx` `LoyaltyMockup`, product id `loyalty` | no backend collection, no real stamp-card data | decide whether to build a real collection or keep as marketing-only (Q25) |
| **Orders** | `order/<businessId>/<orderId>` | `POST /api/orders`, `/api/owner/orders` exist | comment out tab/route only; keep data/API unless you say otherwise (Q18) |
| **ActivityLog** | **does not exist** | — | new `activity/<paddedTs>~<id>` collection + `server/activity.js` |
| **Leads / Requests** | `POST /api/lead` currently only forwards to `LEAD_WEBHOOK_URL` | no DB persistence | new `leads/<id>` collection with status `new/contacted/converted` |
| **Signup / tokens** | `signup/<id>`, `signup/email/<email>`, `pwreset/<token>` | 15-min `expiresAt` already; reset has `usedAt`; signup stores `passHash` | unify single-use + 15-min TTL; same-day reminder guard `reminder/<businessId>/<date>` |

---

## 4. Where each requested item lives (file + component)

### PHASE 1 — backend / data foundation
| Item | Current home | Work needed |
| --- | --- | --- |
| ActivityLog + 7 write points | none → new `server/activity.js` | write hooks in `app.js` at signup approve/reject, business disable, plan change, renewal mail send, cron expiry, business add |
| Scan events with qrId/product/userAgent | `server/events.js` `recordEvent`, `app.js` `POST /api/events` (~2752) | new `scan/` keys + aggregation endpoint |
| Subscription startDate/endDate/planId/status + daily job | `server/business.js` `normalizeBusiness`, `plans.js` | persist fields; new `netlify/functions/expire-subscriptions.js` + `netlify.toml` `[[functions]]` schedule + `CRON_SECRET` |
| Business status enum + gating middleware | `business.js` status, `app.js` `ownerAccessError` (~901), owner gate (~600) | add `pending/approved/rejected`; block owner login + client APIs; add public-page gate |
| Owner ↔ multiple businesses | `business.js` `listOwnerBusinesses`/`addOwnerStore`, `/api/owner/stores`, `/api/owner/switch` | mostly done; admin edit/disable picker already added earlier |
| Plan → feature flags | `plans/catalogue`, `business.modules`, `OwnerPage.tsx` | add `features[]` to plan + business, gate UI in OwnerPage |
| Queue data separate from reviews | `queue/` keys in `app.js` (~3880+) | already separate ✔ — verify only |
| Email module + 5 templates + single-use 15-min tokens + rate limit | `server/mail.js`, `server/signup.js`, `app.js` rateLimit (~630) | unify templates; `TOKEN_TTL_MINUTES=15`; rate-limit signup/forgot (already 30/min in-memory) |
| Disabled/expired public pages | public endpoints ~2233/3520/4098 do not check status | new unavailable state in `PublicReviewPage`, `PublicMenuPage`, `PublicQueuePage` + APIs |

### PHASE 2 — Super Admin
| Item | Current home |
| --- | --- |
| Remove "Entries" box | `AdminPage.tsx` dashboard + `admin/EntriesTable.tsx` |
| Stat boxes (QR codes, businesses, QR review, menu, queue) | `AdminPage.tsx` `Stat`, `admin/DashboardBoxes.tsx` `Kpi` → replace with `StatCard` |
| Recent activity feed | new ActivityLog → dashboard |
| About to expire widget | `admin/DashboardBoxes.tsx` (`EXPIRY_WINDOW_DAYS=20`, `EXPIRY_URGENT_DAYS=15`) |
| Plans & Subscriptions menu | `AdminPage.tsx` `view=plans`, `admin/LiveSubscriptions.tsx`, `admin/RenewalMailModal.tsx` |
| 15/20-day toggle + Send mail + Last reminded | `DashboardBoxes.tsx`, `server/mail.js`, `/api/admin/restaurants/:id/send-renewal-mail` |
| Expired submenu | `DashboardBoxes.tsx` |
| Edit plan tab | `admin/LiveSubscriptions.tsx`, `AdminPage.tsx` edit modal, `admin/StoreDetailsForm.tsx` |
| All Businesses counts + edit/disable picker | `AdminPage.tsx` `view=business-all` (picker already added earlier) |
| Pending signups approve/reject | `admin/SignupsPanel.tsx` |
| Add Business count box | `AdminPage.tsx` `view=business-add` |
| Waiting Queue admin rework | `AdminPage.tsx` `business-queue` scope (spec needed — Q12) |
| All Users + per-product stats | `admin/UsersPanel.tsx`, `AddUserPanel` |
| Add User remove stat boxes | `admin/UsersPanel.tsx` |
| Reviews stat boxes + history drawer | `admin/ReviewsPanel.tsx` (`QrHistoryTab`) + scan events |
| Review Category tab in Review | `admin/ReviewsPanel.tsx` `CategoriesTab` ✔ |
| Leads / Requests (new) | new admin view + `POST /api/lead` + `leads/` |
| Sidebar / breadcrumbs / titles / empty states | `ConsoleShell.tsx`, `AdminPage.tsx` |

### PHASE 3 — Client panel
| Item | Current home |
| --- | --- |
| Dashboard remove "Entries" | `OwnerPage.tsx` overview recent activity |
| Business switcher | `OwnerPage.tsx` (`activeStoreId`, `getMyStores`) ✔ |
| Custom Review + User Reviews | `OwnerPage.tsx` `texts` tab + `admin/ReviewTextsEditor.tsx`, `owner/CustomersPanel.tsx`; public flow `PublicReviewPage.tsx` frozen |
| Digital Menu: remove review page, add Demo menu | `MenuManager.tsx`, `PublicMenuPage.tsx` |
| Waiting Queue users with details | `owner/QueueConsole.tsx`, `/api/owner/queue` |
| Orders tab comment out | `owner/OrdersPanel.tsx` (unmounted), `OwnerPage.tsx` tabs |
| Customers: Customer reviews + Waiting list split | `owner/CustomersPanel.tsx` |
| Search bar comment out | which search? (Q15) |
| Change password | `owner/OwnerProfilePanel.tsx`, `PasswordPages.tsx`, new `/api/owner/change-password` |
| Feature show/hide by plan | `OwnerPage.tsx` `restaurant.modules` + new `features[]` |
| Sidebar labels | `ConsoleShell.tsx`, `OwnerPage.tsx` nav groups |

### PHASE 4 — Marketing
| Item | Current home |
| --- | --- |
| Only 4 products | `src/data.ts` (`products` still has 10; `coreProducts` already 4), `Products.tsx`, `ProductModal.tsx`, `Mockup.tsx`, `LandingPage.tsx` |
| Remove Private Feedback / Appointment / NFC / Hardware / QR+NFC card | `data.ts` ids `smart-review`, `appointment-booking`, `nfc-profile`, `nfc-cards`, `qr-generator`; `NFCShowcase.tsx`; `Mockup.tsx` cases |
| Header/nav (Products, Company, Industries, Live demo, Review console, About) | `Nav.tsx`, `MobileNav.tsx`, `data.ts` `navLinks`; `/find` decision Q1 |
| Live demo / Book a demo static | `Nav.tsx` (Live demo already static from 14-Dec), `Footer.tsx`, `ProductShell.tsx`, `DemoShowcase.tsx` |
| "Start now" | already in `Nav.tsx`; check `Footer.tsx`, `StartCTA.tsx`, `data.ts` |
| Pricing 3 cards + requirements form → DB + mail + Leads | `Pricing.tsx`, `StartCTA.tsx`, `POST /api/lead`, new `leads/` + admin Leads view |
| Feature-list rewrites | `Pricing.tsx`, `data.ts` |
| Whole-codebase cleanup (NFC, hardware, presence, appointment, booking, TapQueue, loyalty, orders, WhatsApp orders, private feedback, QR generator, FAQ, Start free, 10 tools, tool) | `src/**`, `server/sitemap.js`, `src/lib/meta.ts`, `index.html`, `Footer.tsx`, `ChangelogPage.tsx`, `netlify.toml` |
| Physical + Digital section / NFC visual | `NFCShowcase.tsx`, `Mockup.tsx` |
| Easy to start "Pick one tool" | `src/components/*` copy (search at implementation) |
| Solutions / Journey / Industries only 4 products | `Goals.tsx`, `Journey.tsx`, `Industries.tsx` |
| Footer, sitemap, robots, SEO meta, OG | `Footer.tsx`, `netlify/functions/sitemap.js`, `public/robots.txt`, `src/lib/meta.ts`, `index.html` |
| Hide old routes + redirect | `src/lib/routes.ts`, `src/App.tsx`, `netlify.toml` |
| New Company / Industries / About pages | new components + routes + redirects + nav |

**Already shipped earlier (P17/P18, no rewrite needed unless you ask):** 4-product landing grid, nav cleanup, "Start now", unified `/login`, signup + admin approval + popup, forgot/reset, admin Signups tab, 14-Dec Find-store removal / static Live demo.

### PHASE 5 — Auth
| Item | Current home |
| --- | --- |
| One shared login + role redirect + client blocked from admin | `OwnerLoginPage.tsx`, `app.js` `/api/auth/login`, `requireAdmin` (~719), `AdminPage.tsx` token check — needs frontend guard too |
| Signup → pending + admin approval mail | `SignupPage.tsx`, `server/signup.js`, `admin/SignupsPanel.tsx`, `server/mail.js` |
| Client popup "request sent" | `SignupPage.tsx` (verify exact copy) |
| Cannot log in until approved + clear message | `app.js` owner login + signup status gate |
| Approve/reject logged + emailed | `app.js` ~1735/1752 + ActivityLog + mail templates |
| Tokens single-use 15 min | `signup.js` `expiresAt`/`usedAt` |
| Forgot → reset → new password | `PasswordPages.tsx`, `/api/owner/forgot`, `/api/owner/reset` |
| Change password + invalidate other sessions | new endpoint + `OwnerProfilePanel.tsx` |

### PHASE 6 — Testing
Smoke suites live in `scripts/smoke/*.mjs` wired by `scripts/smoke/run-all.mjs`. Add suites for: scan events, ActivityLog, expiry cron, plan gating, disabled/expired public gating, leads, change-password, link crawl. Existing suites: sqlite, resolve, search, queue, sitemap, mail, signup, mirror.

---

## 5. DB/schema changes & migrations needed

Because storage is a KV document store, "schema change" = new key prefixes + a one-time migration script (extend `POST /api/admin/migrate` and/or add `scripts/migrate-2026-12-15.mjs`). **Old fields are kept, not deleted**, per ground rule 1.

**New collections / keys**
- `activity/<paddedTs>~<id>` → `{id, type, businessId, actorId, actorRole, message, createdAt}`
- `scan/<businessId>/<paddedTs>~<id>` → `{id, qrId, businessId, product, userAgent, ts, sessionId}`
- `leads/<id>` → `{id, name, email, phone, products[], why, status(new|contacted|converted), createdAt}`
- `reminder/<businessId>/<YYYY-MM-DD>` → `{sentAt, by, channel}` (same-day duplicate guard)
- persist on `rest/<id>`: `status`, `subscription.planId`, `subscription.status`, `features[]`/`enabledProducts`, `lastRemindedAt`
- optional `ratelimit/<key>` if you want rate limits to survive a cold start

**Migration script outline**
1. Iterate `rest/*`; default `status: "approved" → "active"` for existing live businesses; keep `active|disabled` rows as-is.
2. Persist `subscription.startDate/endDate/planId/status` from the currently computed values; add `features[]` from plan id (default = all 4).
3. Copy legacy `ev/` entries of `type=scan` into `scan/` (keep originals).
4. Seed `activity/` from existing `createdAt` / `decidedAt` where meaningful (optional; confirm).
5. Verify counts before/after; print a summary; safe to re-run (idempotent by key).

**New env vars** (documented in `README.md` + `.env.example`)
```
RESEND_API_KEY=            # or MAIL_WEBHOOK_URL
MAIL_FROM=
MAIL_WEBHOOK_URL=
ADMIN_EMAIL=               # approval requests + leads go here
TOKEN_TTL_MINUTES=15
RESET_TOKEN_TTL_MINUTES=15
CRON_SECRET=               # header secret for the scheduled function
CRON_EXPIRY_HOUR=0         # UTC
```
Existing `LEAD_WEBHOOK_URL`, `AUTH_SECRET`, `NETLIFY_API_TOKEN` stay as-is. Never commit values.

---

## 6. Ambiguities — numbered questions (please answer before I code)

1. **Conflict with the 14-Dec tweak:** we already removed "Find the store" from all UI and made "Live demo" static. Phase 4 asks whether to keep/remove Find a store and says "Live demo → opens the Demo menu (confirm)". Keep as-is, restore Live demo as a link to the demo menu, or restore both behind flags?
2. **New ground rule vs old implementation:** the 14-Dec tweak *deleted* the Find-store / Live-demo code, but your new rule says comment out, don't delete. Should I restore that deleted code behind `// REMOVED per client 13-Dec` markers for consistency?
3. **Frozen scope:** does "Custom Review" let a business edit only draft text/questions, or does it also change the star-rating flow / 1–2★ popup / low-rating private feedback? I will not touch the frozen flow without an explicit yes.
4. **"Demo menu":** should Live demo link to `/menu/silveri-demo` (menu only) or to the `/demo` hub (all four demos)?
5. **"Review console":** exact target URL — `/login` (shared page) or `/owner/login` alias?
6. **"Book a demo":** stays static text, or links to `#start` as it does today?
7. **Monthly/Annual pricing toggle:** keep it or remove it?
8. **"Talk to us" card:** mailto, phone/WhatsApp, or a contact form?
9. **Admin email** for approval requests, rejection notices and leads: `hello@silvericonnect.com`?
10. **Automatic renewal reminders at 20 and 15 days:** enable now, or keep manual "Send mail" only?
11. **Renewal template** approved as written, and what should `[Renew now]` point to (`/login`, `/owner/renew-request`, or a URL you provide)?
12. **Waiting Queue admin "rework to match the new product":** unclear — please describe 3–5 columns and the actions you want (tokens? live position? staff controls? date filter? CSV?).
13. **"Physical + Digital / NFC cards" section:** remove entirely, or rewrite the copy to Digital Menu / Waiting Queue?
14. **Old product routes** (appointment, NFC, hardware, QR generator, FAQ): redirect each to a specific new page, or all to `/`? Please map them.
15. **"Search bar: comment it out"** — which one? (a) global console search in `ConsoleShell`, (b) landing hero search (already removed), (c) menu-item search in `MenuManager`, (d) `/find` page?
16. **"All Users":** today it stores manual customer records, not business owners. Should owners appear there too, or only customers?
17. **Per-product "number of users"** for QR / Waiting Queue / Digital Menu: unique visitors, queue joiners, or both?
18. **Orders:** comment out only nav + tab, or also `/api/owner/orders` and `order/` storage? (I recommend keeping data/API.)
19. **Review Category** is already a tab inside `ReviewsPanel.tsx` — is that acceptable, or do you want a different structure?
20. **Business status mapping:** signup requests use `pending/approved/rejected/expired`; `rest/<id>` only has `active|disabled`. Should an approved signup create `status: "active"` (simplest) or preserve a separate `approved` stage?
21. **Expiry cron:** daily at 00:00 UTC? And please set `CRON_SECRET` yourself (don't paste it in chat).
22. **"Log who sent mail":** admin identity is an anonymous token today — use literal `"admin"` as actor, or add an admin name/email field?
23. **CSV export:** which tables need it — businesses, leads, users, reviews, queue, activity — all or a subset?
24. **New pages Company / Industries / About:** please supply the content, or should I ship clearly-marked placeholders (headings + "content needed" note) in the same design?
25. **Loyalty/Rewards:** marketing-only mockup, or do you want a real stamp-card data model in this round? And does Starter ₹799 include all 4 products, or only one?
26. **Console theme:** keep dark + light toggle for consoles and public pages dark-only? (Assumption: yes.)
27. **Lint:** there is no `lint` script in `package.json` today. Add ESLint (new dev dependency), or use `tsc --noEmit` as the lint gate? (I recommend adding a minimal `npm run lint`.)

---

## 7. Phase size estimates & order

| Phase | Estimate | Depends on | Notes |
| --- | --- | --- | --- |
| 1 — backend / data foundation | **L (4–6 days)** | Q1–Q3, Q9–Q11, Q20–Q23 | new collections, migration, cron, mail module, gating — everything else depends on it |
| 2 — Super Admin | **L (3–5 days)** | Phase 1; Q7–Q8, Q12, Q17, Q19, Q23 | large `AdminPage.tsx` refactor + new views |
| 3 — Client panel | **M–L (2–4 days)** | Phases 1–2; Q3, Q15–Q18 | mostly rework of `OwnerPage.tsx` + owner panels |
| 4 — Marketing | **M (2–3 days)** | Q1–Q2, Q4–Q6, Q13–Q14, Q24–Q26 | can run in parallel after answers; no DB except leads |
| 5 — Auth polish | **M (1–2 days)** | Phase 1; Q1, Q5, Q9, Q20 | much already shipped in P18 |
| 6 — Testing | **S–M (1 day)** | all phases | smoke suites + manual crawl + mobile pass |

Execution order will stay **1 → 2 → 3 → 4 → 5 → 6** as requested. Each phase ends with: lint, `npx tsc --noEmit`, `npm run build`, `npm run test:smoke`, fix errors, then a short changed-files summary.

---

## 8. Content I need from you (for the placeholder pages)

- **Company:** founding story, team, registered address, contact email/phone.
- **Industries:** which industries to feature (restaurants, cafés, salons, retail shops, clinics?) + one line each + images if you have them.
- **About:** mission, values, contact CTA.
- **Demo menu:** 5–8 sample items with names/prices/descriptions (I can invent samples if you prefer).
- **Waiting Queue rework:** the spec asked for in Q12.
- **Mail:** admin email (Q9) + provider key (`RESEND_API_KEY` or `MAIL_WEBHOOK_URL`) — set in env yourself, never in chat.
- **Cron:** `CRON_SECRET` value set in env yourself.

---

## 9. What happens next

I stop here. **No code has been changed.** Please answer questions **1–27** (a short numbered list is enough — "1a, 2yes, 3text-only, 4demo-hub, …" works). After that I start **Phase 1** and give you a changed-files summary at the end of each phase.
