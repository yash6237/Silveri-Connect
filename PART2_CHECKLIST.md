# Part 2 — Super admin / console rollout checklist

Working checklist for the client's "part 2" request. Each item is checked only after
code + build + smoke verification. Keep copy in English; rating / 1–2 star / private
feedback flows stay frozen.

## Phase 1 — Map
- [x] Map auth/roles and login routes
- [x] Map admin dashboard tabs, search, notifications, plans, users/leads
- [x] Map counter/public pages, per-module tabs, copy/share links
- [x] Map shared UI (ConsoleShell, DataTable, search patterns)

## Phase 2 — Auth and roles
- [x] Email-only role detection: owner / admin / super admin, no role selector
- [x] New `admin` role created by super admin, same interface as super admin
- [x] Admin writes queue for super-admin approval; approve/reject flow
- [x] Login redirects by detected role; `/login`, `/admin`, `/owner/login` aliases intact

## Phase 3 — Dashboard
- [x] Remove dashboard search box
- [x] Remove red notification dot (activity badge); keep lead notifications
- [x] Refresh gives visible click/loading feedback
- [x] Upper half split: activity feed (left) + last scan (right)
- [x] Lower half split: rating breakdown (left, circular if clearer) + related panel (right)

## Phase 4 — Global UI
- [x] Child nav tabs open on hover and close when hover leaves
- [x] All-business tab: linked-business plan flows, per-module enable/disable, plan shown per row
- [x] Rows-per-page control moved to the end of the table
- [x] Easy search: presets/chips + Apply everywhere, no manual date typing
- [x] Shared components reused so pages stay identical

## Phase 5 — Counter / public
- [x] Counter page replaced by login page
- [x] Copy + Share buttons in fixed order: QR, dashboard link, review, menu… gated by bought plan
- [x] Dashboard link click opens the real dashboard
- [x] Each tab shows only its own module info; add any new element to every tab symmetrically
- [x] Search only on QR review; QR keeps an active log

## Phase 6 — Users and leads
- [x] All users: remove "user by business"; add Apply to search
- [x] Remove order column from all users and client profile
- [x] Show plan and bought features per user/client
- [x] Lead red icon only on genuinely new activity; mark as seen clears it

## Phase 7 — Finish
- [x] Consistency sweep for duplicated UI across pages
- [x] `npm run -s typecheck`
- [x] `npm run -s build`
- [x] `npm run -s test:smoke`
- [x] Commit, push, deploy, live route/flow verification
