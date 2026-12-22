# Admin Business Fixes + Client Parity — Checklist (22–23 Dec 2026)

> Source of truth for progress. Update after every phase.
> Status legend: `[ ]` pending · `[~]` in progress · `[x]` done + verified

## Resume state (update every time work pauses)
- **Last updated:** 2026-12-23 (Phases 0–6 done + local verification 18/18; commit/Deploy pending)
- **Current phase:** Phase 7 — commit, push, deploy, live verify
- **Next step:** commit + push `feat/landing-admin-owner-requests`, run `npm run -s deploy`, verify live `/api/health` + live chunks/UI, then send final consolidated report.
- **Do not redo:** Phases 1–6 + local verification (typecheck, build, smoke 36/36, browser 18/18, diff check).
- **If restarting:** read this section first and continue from `Current phase` / `Next step`.

## Phase 0 — Doubts cleared with Yash (answers given in chat)
- [x] What the "—" dash in the Business table means (missing owner / amount / expiry)
- [x] Why the table header/rows were misaligned (auto-width Actions column)
- [x] What "View" expands + what "Base page" means
- [x] What "Owner link" is
- [x] What the 4 counters under the expanded row are (Subscription fields + module summary cards)
- [x] What "Edit review texts / Hide texts" and "Refresh AI" do
- [x] Full Access Codes tab walkthrough (create code, Rotate, Revoke, test credentials)

## Phase 1 — Business list layout + module-specific QR/content (done)
- [x] Fix table header/row alignment using one shared grid (fixed Actions column + same padding)
- [x] Replace confusing "-" placeholders in the business rows with clear text
- [x] All Business expanded panel: keep all enabled QR tabs (Review / Menu / Queue)
- [x] QR Review tab: show only Review QR + review link + review actions
- [x] Digital Menu tab: show only Menu QR + menu link (no review/queue QR or review actions)
- [x] Waiting Queue tab: show only Queue QR + queue link (no review/menu QR or review actions)
- [x] Remove "Brand & store details" form from QR Review / Digital Menu / Waiting Queue tabs
- [x] Keep "Brand & store details" form in All Business only
- [x] Fix mobile overflow in All Business linked-businesses bulk editor (`min-w-0`)

## Phase 2 — Client Profile + logo upload + parity (done)
- [x] Admin Client Profile: show the full Brand & store details fields (brand, store code, store no., avg min/guest, lat/lng, etc.)
- [x] Fix logo upload failing on Client Profile (root cause: global 32kb JSON limit before 3mb logo route)
- [x] Fix owner-side logo upload too (same server middleware issue)
- [x] Hardening: reset file input after upload, inline upload error/status
- [x] Owner My Profile: same store detail fields (brand, store code, store no., avg min/guest, lat/lng) for parity
- [x] Server `/api/owner/profile` accepts the same store fields

## Phase 3 — Verification (done for Phases 1–2)
- [x] Add smoke test for logo upload >32kb (admin + owner) and store detail patch
- [x] Add source guards for module scoping, shared table grid, store details placement
- [x] `npm run -s typecheck`
- [x] `npm run -s build`
- [x] `npm run -s test:smoke`
- [x] `git diff --check`
- [x] Local browser check (desktop + mobile): table alignment, module tabs, profile upload, store details (33/33 checks)

## Phase 4 — Shared copy/share actions (link + QR) (done)
- [x] Build shared `LinkShareActions` component: Copy link, Share menu → WhatsApp, Email, native "More" share
- [x] Owner module tab top link cards use shared Copy/Share/Open actions
- [x] Admin business row base/purpose link + QR cards use shared Copy/Share actions (clicking a QR selects it and updates actions)
- [x] `QrBundle` (admin Client Profile + owner Profile) uses shared Copy/Share + PNG, works for every plan-enabled QR
- [x] Reward guest link uses shared Copy/Share
- [x] Keep all share links privacy-safe (only link + title, nothing else)

## Phase 5 — Owner/client console parity (done)
- [x] Owner sidebar icons match admin: QR Review = QrCode, Digital Menu = UtensilsCrossed, Waiting Queue = ListOrdered
- [x] Remove "Setup checklist" section from owner login dashboard (API can keep checklist for admin/smoke)
- [x] Clean up dead/hidden quick-links block in OwnerPage
- [x] Rewards tab top box shows the public reward page link (not dashboard link)
- [x] Plan-based "Your links" quick share box on owner dashboard (only enabled products)
- [x] Every enabled product tab has its own top link box on client/owner login

## Phase 6 — Digital Menu category-first flow (done)
- [x] Category picker first: existing categories listed first; "Add category" at the end opens preset chips (Indian, Italian, etc.) + custom name input
- [x] Custom category input appears only when "Add category" is opened
- [x] Add category → opens that section → "Add item" inside it (name, price, photo/URL, diet, description, active)
- [x] Works on mobile (390px no horizontal overflow); save/reload verified in browser
- [x] Clear Step 1 / Step 2 guidance + Save menu

## Phase 7 — Verification + ship
- [x] Extend smoke source guards for share actions, icons parity, checklist removal, menu category flow
- [x] `npm run -s typecheck`
- [x] `npm run -s build`
- [x] `npm run -s test:smoke` (36/36 suites, all passed)
- [x] `git diff --check`
- [x] Local browser check for new UI (18/18: share menus, owner icons, no checklist, plan links box, menu category flow save/reload, rewards link, mobile 390px)
- [ ] Commit with clear message
- [ ] Push branch
- [ ] Deploy to Netlify
- [ ] Live verify `/api/health` + live chunks/UI
- [ ] Update this checklist (all done) + resume rule + inform Yash (doubts + waiting queue + rewards explanation)
