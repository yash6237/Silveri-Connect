# QA Audit — Silveri Connect (customer, owner, chain)

Date: 2026-12-09
Tester hat: senior QA + customer
Scope: live site `https://silveri-connect.netlify.app`, API, customer flows, owner/admin flows, multi-store readiness.

---

## 1. What was actually tested

| Check | Result |
| --- | --- |
| `/review/silveri-demo` 1–2★ popup, 3–5★ draft | Pass |
| Review API validation (`rating: 9`, unknown `type`) | 400 Pass |
| Empty feedback message | 400 Pass |
| Demo feedback write | `{ok:true,demo:true}`, nothing stored — Pass |
| Demo menu (`/menu/silveri-demo`) | 3 sections / 8 items, 200, no-store — Pass |
| Demo queue OTP → join → live position | code on screen, token 4, ahead 3, replay blocked — Pass |
| OTP wrong code / expired | blocked — Pass |
| Unknown business (`/api/public/*/ghar-ka-khana`) | 404 — Pass |
| Unknown SPA route (`/kuch-bhi-random-page`) | **200 + homepage** — Fail (soft 404) |
| Security headers | HSTS, nosniff, frame options present; **no CSP** |
| `Permissions-Policy` | **`geolocation=()` — browser location blocked** |
| Per-route cache | SPA entries `no-store` — Pass |
| JS payload on customer pages | `index 300 KB` + **`three 1 MB` loaded on every route** — Fail |
| Menu/search/veg marks | none — Gap |
| Queue cancel / ETA | none — Gap |
| Per-store OG / meta / sitemap | none (client-rendered, sitemap has homepage only) — Gap |
| Privacy policy vs data collected | policy says contact form only, but phone + feedback are stored — Fail (DPDP) |
| Review gating | 1–2★ cannot reach Google at all — **Google policy risk** |

---

## 2. P0 — fix before selling to a chain

### 2.1 Review gating is against Google's policy
The flow sends only 3–5★ to Google and keeps 1–2★ private. Google's review policy prohibits
"discouraging or prohibiting negative reviews". A competitor can report this and the business
can lose review privileges.

**Fix:** every rating gets both options — private feedback *and* "post on Google". Make private
feedback the recommended first step, not the only path. Track both so the owner still learns.

### 2.2 Which store is being rated? (the McDonald's problem)
Right now one business record = one store. A 100-store chain means:
- 100 business records, 100 slugs, 100 owner logins (owner email is unique per business)
- no brand rollup, no store code on the page, no store search in admin
- customer sees only the name, e.g. "McDonald's" — not "Koramangala #412"

**Fix:** brand → stores hierarchy (section 5) and a visible store line on every public page:
`McDonald's · Koramangala #412 · 80 ft Road`.

### 2.3 Soft 404
Any unknown path returns 200 with the marketing homepage. A customer who mistypes a store link
lands on the sales page and thinks the QR is broken. Search engines index infinite junk URLs.

**Fix:** catch-all route → real 404 page ("Ye link kaam nahi kar raha, staff ko dikhao") with the
store finder; return 404 status at the edge.

### 2.4 Privacy policy is now wrong (DPDP Act)
The policy says only contact-form data is collected. The product stores phone numbers (OTP),
feedback text, IP/device hashes and queue history. India's DPDP Act needs purpose, consent and
deletion.

**Fix:** rewrite policy, add consent line under phone/feedback, add "delete my data" request path,
keep phone hashes out of logs.

### 2.5 OTP cost abuse
`otpLimit = 12/min per IP`, cooldown 30s per number, no daily cap per number.
- 12 customers on the same store WiFi = everyone blocked for a minute (NAT shares one IP).
- An attacker can request 2 SMS/min to a victim number forever.

**Fix:** per-number daily cap (e.g. 5), per-store cap, IP limit raised for shared WiFi
(e.g. 120/min), temporary block after repeated failures. Keep demo mode free.

---

## 3. P1 — customers will complain

### Customer-side
1. **No way to leave the queue.** Token stuck once joined; only staff can skip/done. Add "Leave queue".
2. **No wait estimate.** "3 people ahead" means nothing without "~15 min". Add per-store average service time.
3. **No store contact / directions.** Add Call, WhatsApp, Maps buttons on menu + queue.
4. **Menu has no veg / non-veg / egg mark, no allergens, no search.** Mandatory expectation in India.
5. **Menu prices are raw strings.** No currency formatting, no "taxes extra" note, no portion size.
6. **No timings / open-closed state.** Queue can be joined at 2am.
7. **No language switch.** Hindi/Marathi menu labels are a real requirement outside metros.
8. **No share.** Customer can't forward the menu on WhatsApp; link preview shows Silveri Connect, not the store.
9. **No photos in reviews/feedback.** Text only.
10. **No service worker.** "Keep this page open" is fragile; a phone lock can drop the tab. Add push/WhatsApp fallback and offline shell.

### Owner-side
1. **One login = one store.** No store switcher, no staff accounts, no roles (manager vs counter).
2. **No reply to private feedback.** Owner reads it and that's it.
3. **No alert when a low rating or negative feedback arrives.** Only queue turn alerts exist.
4. **No menu scheduling** (breakfast vs dinner), no bulk price edit, no CSV import for 100 stores.
5. **Queue has no staff view for multiple counters**, no "average service time" setting.
6. **No export.** Analytics and feedback can't leave the product.

### Admin / chain-side
1. No text search across businesses; only a dropdown filter.
2. No brand grouping or rollup dashboard.
3. No per-store QR inventory (table 1, table 2, billing counter).
4. **Queue QRs are not tracked at all** — QR records exist only for review/menu, so queue scans can't be attributed.
5. No audit log of admin/owner actions.

### Technical
1. Three.js (~1 MB) is imported eagerly, so a QR scan on 3G pays for the landing page animation.
2. Client-side rendering means no per-store OG/meta; WhatsApp previews all say "Silveri Connect".
3. Sitemap only lists `/`; store pages are invisible to search.
4. No CSP header.
5. Queue entries are never cleaned up (storage grows forever).

---

## 4. What "unique link for everything" should mean

Today: `/review/:slug?q=qr_x&b=<id>`, `/menu/:slug`, `/queue/:slug`, `/owner/:token`, `/admin`.
Unique per store already, but tied to mutable slugs and with no brand/customer layer.

Proposed URL map (old links keep working):

| Entity | Today | Target |
| --- | --- | --- |
| QR (physical) | `?q=qr_ab12` (review only) | `/x/AB12CD` → resolves to store + purpose + qr id |
| Review | `/review/{slug}` | `/r/{storeCode}?q={qrId}` |
| Menu | `/menu/{slug}` | `/m/{storeCode}` |
| Queue | `/queue/{slug}` | `/q/{storeCode}` |
| Brand / store finder | — | `/b/{brand}` |
| Owner | `/owner/{token}` | `/o/{token}` with store switcher |
| Customer | — | `/c/{custId}` (tokens, history, feedback) |
| Admin | `/admin` | `/admin/brands/{brand}` |

Rules:
- `storeCode` is stable and human-readable: `mcd-koramangala-412`.
- Short QR code `/x/AB12CD` is the only thing printed; the server maps it to store + purpose.
  Reprints never need a new QR, and you can re-point a table card at a different store.
- Every QR gets its own record (`qr_...`) and `?q=` on review, menu **and** queue, so "table 4"
  vs "billing counter" is measurable.
- Slug stays as an alias for printed links, but `storeCode` becomes canonical.

### Data model additions
```
brands/{brandId}          { name, logo, cities, ownerGroupId, createdAt }
store (on business doc)   { brandId, storeCode, storeNumber, city, area,
                            geo:{lat,lng}, phone, whatsapp, hours, avgServiceMin,
                            googlePlaceId }
qr/{shortCode}            { businessId, purpose, label, active, scans, createdAt }
owners/{ownerId}          { email, passHash, brandId, role, stores:[storeId] }
customers/{phoneHash}     { phoneHash, consent, lastStoreId, tokens[], createdAt }
```
Analytics keys already carry `businessId` — add `brandId` and `qrId` to every event so the brand
dashboard and per-QR stats are a group-by, not a new pipeline.

---

## 5. Auto-suggest: which store is the customer at?

Order of resolution (first match wins, always shown, always changeable):

1. **QR token in URL** → exact store, no guessing.
2. **`?store=` / path store code** → exact store.
3. **Last store in localStorage (30 days)** → "Wapas aa gaye? McDonald's Koramangala #412" with Change.
4. **Geolocation** (needs `geolocation=(self)` in Permissions-Policy) → nearest store within 300 m →
   "Aap Koramangala #412 pe ho? [Yes] [Change]".
5. **Brand page fallback** → city + area search, list sorted by distance or recent.
6. **Never silent** → the page always prints `You're reviewing: <brand> · <store> · <area>`.
   A wrong store rating is worse than one extra tap.

If the customer answers "no", show the list; if they scan a brand-level QR at the counter,
staff picks the store once and the QR re-points (rule: `/x/` mapping is editable).

---

## 6. Prioritised roadmap

**P0 (must fix, ~3–5 days)**
1. Ungate reviews (Google option for every rating) + consent copy.
2. Store identity block on review/menu/queue + `brandId`/`storeCode` fields.
3. Real 404 + catch-all.
4. Privacy policy + DPDP consent + data deletion request.
5. OTP caps per number/store, demo stays free.

**P1 (customers feel it, ~1–2 weeks)**
6. Queue: leave queue, ETA, open hours, call/map.
7. Menu: veg/egg marks, search, timings, tax note, share card.
8. Per-store OG/meta via prerender/edge function; per-store sitemap.
9. Code-split landing-only code; target < 120 KB on customer pages.
10. Owner low-rating + feedback alerts (Telegram first, free).

**P2 (chain-ready, 3–4 weeks)**
11. Brand → stores model, store finder, auto-suggest, short QR codes.
12. Owner/manager/staff roles + store switcher.
13. Customer ID (phone-verified) + token history.
14. Brand rollup dashboard, CSV export, QR inventory.
15. Billing (Razorpay) + plan limits.

---

## 7. Verdict

The single-store demo is solid and the unique-per-store link already exists. It is **not** ready
for a 100-store chain, and two things are risky today: review gating (policy) and the stale
privacy policy (legal). Both are cheap to fix. The multi-store layer is an architecture change,
not a UI change — do it before onboarding the first chain, not after.

---

## 8. Fixed in the first pass (2026-12-09)

| Item | Status |
| --- | --- |
| Real 404 (unknown paths now return 404 + a help page) | Done |
| Review gating removed — every rating can post publicly on Google, private note stays optional | Done |
| Privacy policy rewritten for phone, ratings, feedback, IP/device hashes, deletion path | Done |
| Queue: customer can leave the queue | Done |
| OTP abuse: per-number daily cap (6), per-store daily cap (300), IP limit 12 → 60/min | Done |
| three.js no longer preloaded on customer pages (modulepreload filtered) | Done |

Still open: brand → stores model, store auto-suggest, customer ID, roles, menu veg/search,
queue ETA, per-store OG/sitemap, low-rating alerts, CSP, queue cleanup. See sections 3–5.
