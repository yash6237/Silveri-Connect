# Request checklist — verification record

Every request sent for Silveri Connect, checked against the code on 2026-12-16.
`PASS` means the code and smoke tests confirm it. `FIXED` means it was missing
or wrong and has been corrected in this pass.

| # | Request | Status | Evidence |
|---|---------|--------|----------|
| A1 | Plan in phases, then implement | PASS | Commits `ead11d9`, `43c15da`, `1f6731b`, `8f38037`, `e4f9465`, `81ad2b9` |
| A2 | All copy in English | PASS | No Devanagari text or Hinglish UI strings in `src/`; toasts use English |
| A3 | Do not touch rating / 1–2★ popup / private feedback flows | PASS | No commits touched the public rating or private-feedback files after baseline `19faeb3` |
| A4 | ADMIN sees all data, OWNER only own data | PASS | `smoke-owner-history.mjs`, `smoke-dec13.mjs` — cross-owner reads rejected |
| A5 | New SPA routes have Netlify redirects + headers | PASS | `netlify.toml`: `/admin`, `/login`, `/contact/scale`, `/owner/*` |
| B1 | `/login` is one page with an Admin/Owner select; selecting shows that role's login on the same page; `/admin` and `/owner/login` still work | FIXED | `LoginPage.tsx` now has a role select (Owner/Admin) and renders the selected form on the same page; `routes.ts` still serves `/admin` and `/owner/login` |
| B2 | Scale form moved to `/contact/scale` | PASS | `Pricing.tsx` → `/contact/scale`, `ScaleContactPage.tsx` |
| B3 | English copy on those pages | PASS | Login, owner login and Scale form are English |
| C1 | 9 stat boxes only in QR Review | PASS | Global KPI grids removed in `43c15da`; only QR Review overview remains |
| D1 | Signup approval window 24 hours | PASS | `server/signup.js`: `TOKEN_TTL_MINUTES` default `1440` |
| D2 | Reset links 15 minutes | PASS | `server/signup.js`: `RESET_TOKEN_TTL_MINUTES` default `15` |
| D3 | Leads `Need` reads `message`, `why` is fallback | FIXED | `LeadsPanel.needOf` used `why || message`; now `message || why` |
| E1 | Owner History tab | PASS | `OwnerPage.tsx` → `HistoryPanel` |
| E2 | Review categories child under Reviews | PASS | Owner `texts-categories`, Admin `reviews-categories` child tabs |
| E3 | Owner-scoped activity + category endpoints | PASS | `server/activity.js` filters `businessId`; categories follow business type |
| F1 | Editable live/current plan under Plans & Subscribers | PASS | `plans-editable` child → `LiveSubscriptions` |
| F2 | Same email/phone businesses grouped and shown | PASS | `business-groups.ts`, `LinkedBusinesses.tsx` |
| F3 | Bulk edit only selected stores, validated, admin-only, logged | PASS | `POST /api/admin/restaurants/bulk`; `smoke-linked-businesses.mjs` |
| F4 | Same linked-business update in Business section | PASS | `AdminPage.tsx` renders `LinkedBusinessEditor` in `business-all` |
| F5 | Same type of options in Menu and Queue | PASS | Activity log child tabs, per your explicit choice |
| G1 | Real child tabs in both consoles | PASS | `ConsoleShell.tsx` nested `children` navigation |
| G2 | Reviews → Categories child tab | PASS | Both consoles |
| G3 | Plans & Subscribers → Editable plan child tab | PASS | Admin console |
| G4 | Digital Menu → child tab | PASS | Admin: Businesses + Activity log; Owner: Menu editor + Activity log |
| G5 | Waiting Queue → child tab | PASS | Admin: Businesses + Activity log; Owner: Queue console + Activity log |
| G6 | Owner read-only My plan child | PASS | `OwnerPlanPanel.tsx` — no edit controls |

Run the machine checks with:

```bash
npm run test:smoke
```

`smoke-request-checklist.mjs` guards the easy-to-break source details
(login selector, TTL defaults, Leads field order, route config),
`smoke-console-subtabs.mjs` guards the child-tab wiring, and the API suites
guard auth and data scoping.
