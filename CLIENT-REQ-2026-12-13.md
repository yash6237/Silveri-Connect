# Client Change List — 13 Dec 2026 (3:27 pm – 4:24 pm)

Source: client call ke baad WhatsApp par bheji gayi voice-note list (self-chat me
saved). Neeche har point ko **kaam** me convert kiya gaya hai, existing code ke
saath map kiya gaya hai, aur phase + test criteria diya gaya hai.

Frozen (client ne bola touch nahi karna): star-rating flow, 1–2★ private
feedback popup, low-rating private feedback flow.

---

## A. Admin — Dashboard (boxes + entries)

| # | Client ne kaha | Kaam | Phase |
|---|---|---|---|
| A1 | "Dashboard may hi dekhna chahiye" | Saari counts dashboard par hi | P12 |
| A2 | "Entries remove karna hai dashboard" | Dashboard se Entries section hatao | P12 |
| A3 | "Box may QR, business count, QR review, digital review basics, waiting queue" | KPI boxes: Business, QR codes, Reviews, Digital Menu, Waiting Queue | P12 |
| A4 | "Business, reject, expire add also" | Status boxes: Active, About to expire, Expired, Disabled/Reject | P12 |
| A5 | "Add about to expire" | "About to expire" box (15/20 din) + list | P12 |
| A6 | "Inside business name, day left days etc" | Expiry list me business ka naam + days left + plan + date | P12 |
| A7 | "Menu – subscribe about to expire" | Menu/Queue customers ke expiry boxes | P12 |
| A8 | "Bunssine expire 15, 20 days" | Warning window = 20 din (15 din par urgent) | P12 |
| A9 | "All businesses count nikalne hai box vagera" | Total business count box | P12 |
| A10 | "Waiting queue se bhi count box nikal do" | Waiting queue count box | P12 |
| A11 | "Add history option, kab scan kiya, kitne scan kiya" | Scan history (entries) — Review ke andar "History" tab | P16 |
| A12 | "Review ke side view may history option dalo" | Reviews panel ke side/tab me history | P16 |
| A13 | "Email triger directly" | Admin se direct renewal mail | P13 |
| A14 | "Action btn: Send mail … your business name … please renew" | Pre-filled renewal mail draft + Send | P13 |

## B. Admin — All Business / Plans

| # | Client ne kaha | Kaam | Phase |
|---|---|---|---|
| B1 | "All businesses may edit ka option" | Har business par Edit (already) | done |
| B2 | "2–3 business hai to kaunsa edit / plan disable karna hai" | Multi-business client me business chooser | P13 |
| B3 | "All businesses puchega kaunsa edit / disable" | Disable/plan edit se pehle business select | P13 |
| B4 | "Add business ki count box" | Add Business page par count/summary | P13 |
| B5 | "Editable plan in Plans & Subscriptions tab ke niche — live/current plan edit" | Plans tab me har active subscription inline edit | P13 |

## C. Admin — Users

| # | Client ne kaha | Kaam | Phase |
|---|---|---|---|
| C1 | "Remove box for add user" | "Add User" view/box hatao | P14 |
| C2 | "All user may kaunse business ke user hai, digital ke kitne" | Users table: business + module counts | P14 |
| C3 | "User bas user show karo, and detail vagera" | Simple user list + detail drawer | P14 |
| C4 | "User ke liye sab" | User detail me scans/reviews/queue sab | P14 |
| C5 | "Remove box for add user" (repeat) | Add-user CTA remove | P14 |

## D. Owner console (client dashboard)

| # | Client ne kaha | Kaam | Phase |
|---|---|---|---|
| D1 | "Dashboard se entry remove kar do" | Owner dashboard se entries/feed hatao | P15 |
| D2 | "Orders tab ko remove/comment out kar do" | Orders tab hide | P15 |
| D3 | "Customers tab ka Customer review and waiting list ek data lagalaga" | Customers = reviews + waiting list merged | P15 |
| D4 | "Search bar common out kar do" | Ek common search bar (per page duplicate hatao) | P15 |
| D5 | "Menu and order change to digital menu" | "Menu & Orders" → "Digital Menu" | P15 |
| D6 | "Loyalty to change karke reward" | Loyalty → Rewards | P15 |
| D7 | "Queues and booking → waiting queue" | Naming fix | P15 |
| D8 | "Presence and hardware remove" | Presence/Hardware items hatao | P15 |
| D9 | "Remove" / "+ and NFC together" | Extra items remove / NFC ek jagah | P15 |

## E. Reviews

| # | Client ne kaha | Kaam | Phase |
|---|---|---|---|
| E1 | "Review modified karo custom review" | Custom review text flow polish | P16 |
| E2 | "Add user reviews jaha pata chalega user ne kya review diya" | Review row me actual user review text | P16 |
| E3 | "Review ke niche tab may review category daal dena, review se nikal do" | Category manager alag tab, reviews table se hatao | P16 |
| E4 | "Review may box rahne do" | Rating summary boxes reviews me rahenge | P16 |

## F. Public pages / landing

| # | Client ne kaha | Kaam | Phase |
|---|---|---|---|
| F1 | "Digital menu may se review page nikla do" | Menu page se review CTA/link hatao | P17 |
| F2 | "Demo menu kar do" | Demo menu page | P17 |
| F3 | "Add waiting queue" (landing) | Landing me Waiting Queue product | P17 |
| F4 | "Header may review QR generate QR aur FAQ remove" | Header se ye items hatao | P17 |
| F5 | "Live demo, book a demo static rakho" | Static links | P17 |
| F6 | "Find the store" | Header/link label | P17 |
| F7 | "Start free → Start now" | CTA rename | P17 |
| F8 | "Starter ₹799, 2nd plan me form (kyu chahiye: waiting queue, review…), 3rd Talk to us" | Pricing: 3 tiers, middle me requirement form | P17 |
| F9 | "4 product hai: AI review, digital QR, digital rewards, waiting queue" | Products section = 4 items | P17 |
| F10 | "Company, industries, live demo, review console, add about" | Landing sections | P17 |

## G. Auth / signup

| # | Client ne kaha | Kaam | Phase |
|---|---|---|---|
| G1 | "Same login page for client and super admin" | Ek login page, role auto-detect | P18 |
| G2 | "Sign up ke baad email dala, confirm email admin ko aana chahiye" | Signup → admin ko approval mail | P18 |
| G3 | "We have given confirm to admin popup" | Signup success popup | P18 |
| G4 | "Admin approve then only client can login" | Approval gate | P18 |
| G5 | "Email ka timing 15 min" | Approval link 15 min valid | P18 |
| G6 | "Login page pe forget password" | Forgot password flow | P18 |
| G7 | "Change password dalega tho password changed hoga" | Change password works | P18 |

---

## Phase plan + test criteria

| Phase | Scope | Test |
|---|---|---|
| P12 | Dashboard KPI boxes (business/QR/review/menu/queue/active/expiring/expired/disabled), about-to-expire list with days left, Entries section removed | tsc + build + local API: counts match All Business list; dashboard renders 9 boxes; no Entries on dashboard |
| P13 | Renewal mail action (draft + send), multi-business chooser, Plans tab inline subscription edit, Add Business count | API test: reminder draft body contains business name + expiry + renew line; send endpoint 200 in draft mode; plan patch updates endDate/daysLeft |
| P14 | Remove Add User, users table business/module counts, detail | tsc + API users summary has per-business + module split |
| P15 | Owner IA cleanup (orders hide, customers merge, common search, renames) | build + owner page smoke |
| P16 | Reviews: custom review, user review text column, Category & History tabs | API test: review row text present; categories endpoint; history entries |
| P17 | Landing/pricing/header/demo menu | build + page 200s + copy checks |
| P18 | Unified login, signup approval mail (15 min), forgot/change password | API test: signup → pending; approve → login OK; expired token 410; reset flow |

## Notes / decisions

- Plan prices: client ne Starter ₹799 bola, baaki 2 plans ka price TBD — placeholder rakhenge, admin se editable.
- Email: koi paid mail provider configured nahi hai. Isliye mail **draft + copy** mode
  default rahega; `RESEND_API_KEY` (ya `SMTP_URL`) set hote hi seedha send hoga.
  Isse flow aaj test ho jayega aur key milte hi live ho jayega.
- Theme console-only rehta hai; public pages dark.
- Har phase ke baad: `npx tsc --noEmit`, `npm run build`, `npm run test:smoke`,
  phir commit + deploy.

## Status (13 Dec, end of day)

- **P12–P17: done** (dashboard KPIs + renewal mail, plans editor, users cleanup,
  owner IA, reviews tabs, landing/pricing/header/4 products).
- **P18: done** — `/login` unified, `/signup` with 15-min admin approval +
  popup + mail draft, admin **Signups** tab (approve creates business + login),
  `/owner/forgot` + `/owner/reset` one-time 15-min link. `smoke-signup.mjs`
  covers it; deploy is live.
- **Pending before handover:** rotate the live `ADMIN_PASSWORD` (still demo),
  add one mail provider key for automatic approval/reset mail.
