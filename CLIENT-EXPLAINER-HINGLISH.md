# Silveri Connect — Client Explainer (Hinglish)

Ye document aap client ke saamne rakh sakte ho. Har cheez simple language me: **kya hai, kaun use karta hai, kaise kaam karta hai, kahan milega**. Neeche Q&A bank bhi hai jo client usually poochta hai.

Live site: `https://silveri-connect.netlify.app`

---

## 1. Ek line me product

Ek business ke liye **3 cheezein ek hi platform pe**: QR se Google review, digital menu + orders, aur waiting queue — plus admin ke liye poora business/subscription management aur owner ke liye apna console.

---

## 2. Teen roles — kaun kya kar sakta hai

| Cheez | ADMIN (aap/company) | OWNER (client ka business) | GUEST (aam customer) |
|---|---|---|---|
| Login | Password (admin) | Email + password ya access link | Koi login nahi |
| Business dekhe/edit kare | Sab businesses | Sirf apna business | — |
| Plan, amount, dates | Sab ka change kar sakta hai | Sirf dekh sakta hai (read-only) | — |
| Scans / reviews / ratings | Sab businesses ka | Sirf apne business ka | — |
| Customer name & phone | Sab | Sirf apne business ka | — |
| IP / device ID / browser / session | Sab dikhta hai | **Server se hi hata diya jata hai** (dikh hi nahi sakta) | Kabhi nahi |
| Menu / queue / review settings | Sab | Sirf apne modules | — |
| Public pages | Dekh sakta hai | Dekh sakta hai | Read + submit (review, order, token) |
| Users history | Sab | Sirf apna | — |

**Simple line client ke liye:** Admin sab kuch dekhta hai; owner apna data dekh sakta hai par customer ka IP/device kabhi nahi; customer ko sirf public pages dikhte hain.

---

## 3. Admin console — sidebar kya-kya hai

| Group | Item | Kya karta hai |
|---|---|---|
| Main | Dashboard | Sab businesses ka overview: scans, ratings, QR codes, positives/negatives, entries log |
| Business | All Business | Poori table — search, status/plan filter, sort, pagination; View / Edit / Disable / Enable / Delete |
| Business | Add Business | Naya client add — name, owner, phone, email, location, category, services, plan, amount, dates |
| Business | Waiting Queue | Queue module wale clients ki list + live stats (open, served, avg min) |
| Business | QR Review | Review module wale clients + scan/rating counts |
| Business | Digital Menu | Menu module wale clients + sections/items/available counts |
| Users | All Users | Har customer ka funnel: device ID, IP, scans, review diya?, Google pe post kiya?, rating, orders |
| Users | Add User | Manual walk-in customer (naam + phone) add |
| Feedback | Reviews | Saare reviews ki table — search, business/category/rating/posted/**date range** filter, sort, pagination |
| Billing | Plans & Subscriptions | Plan catalogue (1/2/3 mahine, 1 saal — naam, price, months, hide/show), plan usage, expiring clients, **renewal requests** |
| Account | Client Profile | Ek client ka poora detail: profile, QRs, menu, users, reviews, scans, queue — sab ek page pe |
| Account | My Profile | Admin ka apna account + sign out |
| Account | Settings | Permissions matrix, grace/retention settings, privacy & security notes |

**Theme:** header me **sun/moon icon** — console dark (default) ya bright/white. Choice browser me save rehti hai. Public pages nahi badalte.

---

## 4. Owner console — owner ko kya dikhta hai

Owner ko sirf wahi modules dikhte hain jo uske business me on hain (404 link kabhi nahi).

| Item | Kya karta hai |
|---|---|
| Dashboard | Apne business ke scans, clicks, positive/negative ratings |
| Reviews (count) | Review texts aur apni activity dekh sakta hai |
| Digital Menu | Sections + items CRUD — photo upload, price, Veg/Non-veg, available on/off |
| Orders | Public menu se aaye orders — New / All / Served / Cancelled, Mark served / Cancel / Reopen, search + pagination |
| Waiting Queue | Token issue, call next, done/skip, pause/resume, reset day, walk-in add, search |
| Customers | Apne business ke customers ka funnel (naam, phone, scans, review, posted) — IP/device hidden |
| My Profile | Apni business details edit, logo upload, saare QR cards download/copy |

Plan/amount/dates owner ke liye **read-only** — "Managed by Silveri Connect".

---

## 5. Feature-by-feature: kya hai aur kaise kaam karta hai

### 5.1 QR Review (Google review flow)
- Har outlet ke liye ek **permanent QR link** banta hai (`/r/<code>`). Business ka naam/slug badle to bhi QR same rehta hai — dobara print nahi karna padta.
- Customer QR scan karta hai → star rating deta hai → review text choose karta hai → **Google pe post** karta hai.
- Har step track hota hai: scan, rating, text pick, Google click, private feedback. Admin/owner ko counts dikhte hain.
- **Review categories:** public page pe store identity ke neeche aur rating card se pehle **Filter** row — `All` (default) + business type ke topics (Restaurant: Food, Taste, Service, Staff Behaviour, Ambience, Hygiene, Pricing; Salon: Haircut, Staff Behaviour, Hygiene, Service, Pricing; Shop: Product, Staff Behaviour, Cleanliness, Pricing, Service). Chip tap karte hi **review texts usi topic ke aa jate hain** (All pe neutral pool). Admin CRUD kar sakta hai; naya custom topic bhi kaam karta hai.
- **Frozen:** star-rating flow, 1–2★ popup aur low-rating private feedback — client ke kehne pe inhe touch nahi kiya.

### 5.2 Digital Menu + Orders
- Owner/admin menu sections banate hain, items add karte hain: **photo, naam, price, description, Veg/Non-veg, available toggle**.
- Public menu page pe customer Add karta hai, cart me quantity badalta hai, naam/phone/note daal ke order place karta hai.
- **Server price dobara calculate karta hai** — browser se price tamper nahi ho sakta, sirf quantity badal sakti hai.
- Order owner ke **Orders** tab me New aata hai; owner Mark served / Cancel / Reopen kar sakta hai.
- Payment counter pe hi hota hai (online payment abhi nahi).
- Demo menu (`silveri-demo`) pe order save nahi hota — demo ke liye hai.

### 5.3 Waiting Queue
- Customer QR se queue join karta hai → token milta hai (naam/phone optional).
- Owner console se **Call next**, Done, Skip, Resume/Pause, Reset day.
- Customer ko live token position dikhti hai; next 2 logon ko notification channel se heads-up jata hai (provider configure hone pe).
- Queue join karne wala device ID scan history se link ho jata hai — same customer ka naam/phone scan data ke saath attach.

### 5.4 Businesses + Plans + Subscription
- Business fields: naam, owner, phone, email, location, category, **services multi-select**, plan, amount, start/end date.
- Plans admin-editable: 1 mahina / 2 / 3 / 1 saal — naam, months, price, hide/show. Price abhi decided nahi, isliye editable rakha hai.
- Plan choose karte hi amount catalogue se prefill hota hai (per client change bhi kar sakte ho), end date plan duration se auto-compute hoti hai.
- Har plan/amount save pe **payment history** entry banti hai.
- **Expiry:** days left har read pe calculate hote hain (koi cron nahi chahiye). Plan khatam → owner login block.
- **Grace period:** default 3 din (0–30 settable). Grace me owner normal chalta hai, amber banner dikhta hai + "Request renewal".
- Grace ke baad owner ko "Your plan has expired, please renew." + **"Subscribe now and unlock"** dikhta hai — wahan se renewal request aati hai.
- Admin ke **Plans & Subscriptions** me Renewal requests panel: **Renew** (edit modal khulta hai) ya **Dismiss**. Plan save karte hi request close + owner turant login kar sakta hai.
- Ek business ke liye 12 ghante me sirf ek open request — spam nahi.

### 5.5 Users module (customers ka data)
- Har (business + visitor) ka ek row, event log se on-read compute hota hai.
- **Identity:** browser ka random device ID (localStorage). Storage block ho to IP + user-agent hash + session fallback.
- Dikhata hai: first/last seen, scans, rating/review diya ya nahi, Google pe posted ya nahi, private feedback, QR vs direct source, orders, latest review text.
- Filters: business, source, review, posted, date; sort: newest/oldest/name/scans/rating; search: name/phone/device/IP/business.
- Row kholne pe full detail: contact, device ID, IP, browser/platform, funnel, timeline.
- **Manual Add User:** naam+phone se walk-in customer; baad me wahi phone scan kare to merge ho jata hai, duplicate nahi banta.

### 5.6 Client Profile (admin) — "sab ek page pe"
Client select karo, turant dikhta hai:
- Logo, owner, contact, location, plan + days left, modules, status, services chips
- **Activity snapshot:** customers / scans / reviews / posted / orders counts, latest reviews, latest customers
- **Digital menu** summary (sections, items, available, veg/non-veg dots)
- **Waiting queue** status (open/now serving/day)
- **QR bundle** — har QR card ka PNG download + copy link
- Edit modal se poora profile change; plan/amount/dates alag modal me
- Har table pe search/filter/sort/pagination

### 5.7 Theme
- Console header me sun/moon toggle — **dark (default)** aur **bright/white**.
- Sidebar, tables, cards, inputs, date pickers, badges, modals — sab follow karte hain.
- Choice `localStorage` me save — reload ke baad bhi same.
- Sirf admin/owner console; public pages untouched.

### 5.8 Privacy & data
- Store hota hai: random device ID, IP, browser/user-agent, session ID, rating/review/order events; naam/phone sirf jab guest ya owner de.
- Admin sab dekhta hai; **owner ko IP/device/browser/session server-side hi strip karke bheja jata hai**; public pages pe customer data kabhi nahi.
- Retention: console default **90 din** ka data dikhata hai (1 week / 1 month / 1 year settable). Purane events disk pe rehte hain — auto-delete job abhi nahi, chaho to manual erase kar sakte hain.
- Data Netlify Blobs (KV collections) me; koi third-party analytics/ad pixel nahi.
- Privacy policy me device ID/IP/orders/retention/deletion contact likha hai; public review + menu pe guest notice hai.

---

## 6. "Kaise banaya" — client ko technical answer (short)

- **Frontend:** React + Vite + Tailwind — ek hi SPA, admin/owner/public routes.
- **Backend:** Express app Netlify Function ke through; har route pe auth + validation (zod).
- **Storage:** Netlify Blobs (key-value collections) — `rest/`, `event/`, `order/`, `queue/`, `plans/`, `payment/`, `renewal/`, `media/`, `review_categories/`, `settings/`. SQL/database migration ki zaroorat nahi.
- **Auth:** admin password → bearer token; owner email+password ya signed access link → 12h token, sirf uske business tak scoped.
- **Expiry:** koi cron nahi — days left har read pe compute hote hain, isliye plan/amount/date change turant effect me aata hai.
- **QR:** har QR ke peeche short code (`/x/CODE`) resolve hota hai, isliye rename ke baad bhi purana print chalta rehta hai.
- **Orders:** server saved menu se price recompute karta hai (tamper-proof totals).
- **Deploy:** Netlify (build + function), health endpoint se verify.

---

## 7. Client cross-question bank (Q → A)

**Q: Google pe ek account se kitne review?**
A: Ek Google account, ek business/location pe **ek review**. Dobara post karne pe wahi review edit hota hai, naya nahi banta. Chain ke alag locations alag listing hain, to har location pe ek-ek kar sakta hai.

**Q: Ek device pe 2 Gmail ho to 2 review?**
A: Haan, per account 1 — device se Google review count nahi karta. Lekin same device + same IP + short time me bahut saare reviews Google ke spam filter me ja sakte hain, isliye hum "guaranteed posting" promise nahi karte — hum sirf honest funnel track karte hain.

**Q: Review gating (sirf khush customer ko Google bhejna) allowed hai?**
A: Nahi. Google policy me review gating prohibited hai — sab customers ko neutrally ask karna allowed hai. Hamara tracking sirf clicks/reviews record karta hai, kisi ko force nahi karta.

**Q: Review pe "Filter" ka kya kaam hai?**
A: Guest pehle topic chunta hai (All default, ya Food / Service / Staff Behaviour / Hygiene etc.) aur uske baad jo review drafts dikhte hain wo usi topic ke hote hain — jaise "Staff Behaviour" pe staff ke baare me, "Food" pe khane ke baare me. Isse review zyada specific lagta hai, copy-paste jaisa generic nahi.

**Q: Owner login kaise band hota hai jab plan expire ho?**
A: Days left har request pe compute hote hain. Plan expire + grace khatam → `/api/owner/*` sab 403, owner ko "Your plan has expired, please renew." + Subscribe now and unlock dikhta hai.

**Q: Owner customer ka IP/device dekh sakta hai?**
A: Nahi. Server response se hi `deviceId`, `ip`, `ipHash`, `browser`, `platform`, `sessionId` hata diye jate hain — UI me hide nahi, API me hi nahi hote.

**Q: QR print dobara karana padega agar naam badla?**
A: Nahi. QR short code pe fixed hai, business rename/slug change se QR same rehta hai.

**Q: Customer QR scan karta hai to kya track hota hai?**
A: Timestamp, business, QR, device ID, IP, browser, session, entry source (QR vs direct), aur funnel — scan → rating → text pick → Google click → private feedback.

**Q: Order ka price customer change kar sakta hai?**
A: Nahi. Server saved active menu se har item ka price lagata hai aur total recompute karta hai; browser sirf quantity badal sakta hai.

**Q: Menu item hide kaise kare bina delete?**
A: Owner Digital Menu me Available toggle off — public page se hat jata hai, data rehta hai.

**Q: Plan price baad me change ho sakta hai?**
A: Haan, Plans & Subscriptions me catalogue editable hai. Purane clients ka plan ID same rehta hai, payment history bhi resolve hoti hai.

**Q: Kitne din ka data dikhta hai / delete hota hai?**
A: Console window default 90 din (1 week / 1 month / 1 year set kar sakte ho). Events disk pe rehte hain; auto-delete job abhi nahi — chaho to hum manual erase kar sakte hain.

**Q: Admin console kis device se chalega?**
A: Kisi bhi browser me `/admin` — password se login. (Password abhi demo `1234` hai, real client se pehle rotate karna hai.)

**Q: Owner ko apna plan dikhta hai?**
A: Haan, read-only — plan, amount, dates, days left. Change sirf admin kar sakta hai.

**Q: Client ka poora data ek jagah?**
A: Haan — Admin → Client Profile: profile, QRs, menu, users, reviews, scans, queue sab ek page pe.

**Q: Customer data ka koi public profile URL?**
A: Nahi, by design — privacy ke liye customer ka koi public page nahi. Admin detail modal me hi history dikhti hai.

**Q: Data export/backup?**
A: Admin-only export API hai (JSON dump, support/backup ke liye). UI me button abhi nahi.

---

## 8. 5-minute client demo script

1. **Public review:** QR link kholo → rating → text → Google button. (1 min)
2. **Admin dashboard:** scans/ratings counters, entries log search/sort. (30 sec)
3. **Admin → All Business:** search, filter, View, Edit — new client add karke dikhao. (1 min)
4. **Admin → Client Profile:** activity snapshot (users/reviews/menu/queue), QR download. (1 min)
5. **Admin → Plans:** catalogue edit + renewal request renew karke dikhao. (45 sec)
6. **Owner console:** menu item add + photo + veg tag → public menu pe order → Orders tab me New → Mark served. (1 min)
7. **Theme:** header sun icon dabao — bright console; reload — yaad rehta hai. (15 sec)
8. **Permissions:** owner token se `/api/admin/*` → 401; owner API response me IP/device nahi. (15 sec)

---

## 9. Abhi kya pending hai (honest list)

- Plan prices final nahi — catalogue me editable, client decide kare.
- Online payment, table numbers, order print/notification — nahi.
- Retention: disk pe auto-delete job nahi (read window only).
- Owner login password self-service — admin-managed.
- Review text category-aware nahi (text pool rating-wise hai).
- Admin ko renewal request pe email/Telegram notification nahi.
- Admin password rotate karna hai real clients se pehle.
- Self-service "delete my data" form nahi (email request manual).

---

## 10. Test/verify commands (dev ke liye)

```
npx tsc --noEmit
npm run build
npm run test:smoke
node p3-api-test.mjs
node p7-api-test.mjs
node p8-api-test.mjs
node p9-api-test.mjs
node p10-api-test.mjs
```

Live checks: `/api/health` 200, `/`, `/admin`, `/owner/login` 200, admin routes anon → 401.

---

## 11. Admin Dashboard page — har button aur number ka matlab

Client jab `/admin` pe pehli baar dekhega to yahi page khulta hai. Neeche sab kuch order me:

### 11.1 Upar ka header (har page pe same)

| Cheez | Kya karta hai |
|---|---|
| Page title + subtitle | Batata hai kaunsa section khula hai (Dashboard, All Business, etc.) |
| **Refresh** | Server se latest data dobara laata hai. Kuch change nahi karta, sirf numbers update. |
| **Sign out** | Admin login band (token hat jata hai). Data server pe safe rehta hai. |
| **Sun / Moon icon** | Console dark ↔ bright theme. Choice browser me save. |
| **Hamburger (☰)** | Sirf mobile pe — sidebar kholta hai. |

### 11.2 Left sidebar

- **S** logo / Silveri Connect → public website pe le jata hai.
- Groups: **Main** (Dashboard), **Business** (All Business, Add Business, Waiting Queue, QR Review, Digital Menu), **Users** (All Users, Add User), **Feedback** (Reviews), **Billing** (Plans & Subscriptions), **Account** (Client Profile, My Profile, Settings).
- Jo item **white highlight** me hai = wahi page khula hai.
- Neeche **Back to site** → public website.

### 11.3 Top 5 number cards (har admin page pe dikhte hain)

| Number | Matlab | Kaise badhta hai |
|---|---|---|
| **Businesses** | Kitne clients/businesses total add hain | Add Business se naya banane pe |
| **QR codes** | Kitne QR codes generate hue (review/menu/queue, sab) | Business add / QR banane pe |
| **QR scans** | QR link kitni baar khula (har visit counted) | Customer QR scan kare to |
| **Button clicks** | Review page pe action button kitni baar dabaya | Customer "Post on Google" dabaye to |
| **Feedback** | Private feedback kitne aaye (1–2★ wale) | Customer low rating pe feedback likhe to |

**Important:** ye numbers **events** se aate hain, kisi manual entry se nahi. Isliye scan = 10 aur review = 4 ho sakta hai — 10 logon ne QR khola, 4 ne rating di.

### 11.4 Dashboard ke filters

- **Business** dropdown → "All businesses" ya ek client choose karo. Neeche ke 4 cards + Entries usi client ka data dikhate hain.
- **From / To** → date range (start se end tak, dono din include).
- **Apply** → filter lagta hai (jab tak Apply nahi dabaya, data purana rehta hai).
- **Reset** → saare filters clear.

### 11.5 Dashboard ke 4 rating cards

| Card | Matlab |
|---|---|
| **Positive (3–5★)** | 3, 4, 5 star kitne logon ne diye (total) |
| **Negative (1–2★)** | 1 aur 2 star kitne aaye |
| **Average rating** | Sab ratings ka average (1–5). Rating na ho to "—" |
| **Button clicks** | Isi filter me kitni baar Google button dabaya |

### 11.6 Rating breakdown

5★ se 1★ tak har row me: **kitne logon ne wo rating di** (right me number) aur bar usi ke proportion me. 3–5★ **green**, 1–2★ **red**.

### 11.7 Entries table (activity log)

Har row = customer ki ek action. Columns:

| Column | Matlab |
|---|---|
| **When** | Kab hua (date + time) |
| **Store** | Kaunsa business (store code + area bhi) |
| **Action** | Kya kiya: **QR scan** (QR khola), **Rating** (star diye), **Text picked** (review text chuna), **Posted to Google** (Google pe gaya), **Feedback submitted** (private feedback) |
| **Rating** | Us action pe kitne star the (na ho to —) |
| **Picked text** | Kaunsa review text chuna (hover karke poora dikhta hai) |
| **Clicked** | Sirf "Posted to Google" / "Feedback" pe — **Yes/No** = final button click hua ya nahi |
| **IP** | Customer ka internet address (WiFi ka address) |
| **Device** | Browser ka random device ID (pehle 10 characters). `s:xxxx` = temporary session ID |
| **User agent** | Browser + phone/OS info (e.g. Android Chrome) |

Table ke controls: **Search** (store, action, text, IP, device), **Newest first / Oldest first**, **20 rows per page**, **Prev / Next**.

### 11.8 "Device", "IP", "User agent" — client ko simple answer

- **Device ID** phone ka IMEI/serial **nahi** hai. Ye browser khud banata hai aur us customer ke browser me save karta hai. Same browser se dobara aaye → same ID. Incognito ya browser data clear → naya ID. Isliye hum "same visitor" pehchan sakte hain, par kisi ka naam/phone khud se nahi pata karte.
- `s:xxxxxxxx` tab dikhta hai jab browser storage block ho — us case me session ID temporary hota hai.
- **IP** internet connection ka address hai (ISP deta hai). Same WiFi pe 5 log = same IP. Isse vyakti nahi, network pehchanta jata hai; network badalne pe IP badal jata hai.
- **User agent** = browser + operating system ki string (Chrome/Android, Safari/iPhone). Isse pata chalta hai kis type ke device se aaya.
- **Owner ko ye teen cheezein kabhi nahi dikhti** — server hi owner ke response se hata deta hai.

### 11.9 Client ke expected sawaal (dashboard-specific)

**Q: Ye numbers real-time hain?**
A: Page khulte hi latest aate hain; **Refresh** dabane pe turant update. Continuous auto-refresh nahi hai (server load kam rakhne ke liye).

**Q: Scan 20 hain par review 3 — kyun?**
A: Scan sirf QR kholna hai. Review tab banta hai jab customer star + text + Google post kare. Funnel aise hi girta hai — yahi normal hai.

**Q: Ek customer 2 baar scan kare to?**
A: 2 scan events count honge, lekin Users me wo **ek hi row** rahega (same device ID). Isliye scan > customers ho sakta hai.

**Q: "Button clicks" aur "Posted to Google" me farq?**
A: Click = button dabaya. Posted = push event confirm hua. Isliye click thoda zyada ho sakta hai (customer dobara dabaye, ya page reload kare).

**Q: Rating average kaise nikala?**
A: Sab ratings ka weighted average (1★=1 ... 5★=5). Sirf di gayi ratings ka, scan ka nahi.

**Q: Entries kitne purane dikhte hain?**
A: Default **90 din** ka window (Settings me 1 week / 1 month / 1 year). Newest first, 20 per page.

**Q: Date filter kaise lagta hai?**
A: From/To select karke **Apply**. Dono din include hote hain. **Reset** se clear.

**Q: Data delete ho jata hai kya Refresh/Sign out se?**
A: Nahi. Refresh sirf dobara padhta hai, Sign out sirf login band karta hai. Data Netlify Blobs me server-side rehta hai.

**Q: Naya business kahan se add karun?**
A: Sidebar → **Business → Add Business** (dashboard se nahi).

**Q: Ye page mobile pe chalega?**
A: Haan — ☰ se sidebar, tables sideways scroll, cards 2-2 karke stack ho jate hain.

**Q: Kya customer ko pata chalta hai ki track ho raha hai?**
A: Public review/menu page pe guest notice hai; privacy policy me device ID/IP/orders/retention likha hai. Naam/phone sirf tab jab customer khud de.

---

## 12. "All Business" page — ek-ek cheez

Sidebar: **Business → All Business**. Ye poore client base ki master table hai.

### 12.1 Upar ki 5 cards
Businesses / QR codes / QR scans / Button clicks / Feedback — same company-wide totals jo dashboard pe hain.

### 12.2 Filters (table ke upar)

| Control | Kaam |
|---|---|
| Search box | Name, owner, phone ya city se dhundo |
| Status dropdown | All statuses / Active / Plan expired / Disabled |
| Plan dropdown | All plans / koi ek plan / No plan |
| Sort dropdown | Newest first / Name A–Z / Expiry soonest / Amount high → low |
| Rows per page | 10 / 25 / 50 |
| "X of Y shown" | Filter ke baad kitne dikh rahe, total kitne |

### 12.3 Har row me kya likha hota hai

1. **Business block** — naam ke initials ka box, business ka naam, brand · category · area/city, aur neeche `/store-code · reviews · menu · queue · N scans` (kaunse module on hain + total scans).
2. **Owner** — owner ka naam, uske neeche phone ya owner email ("No contact" agar dono nahi).
3. **Plan** — plan ka naam (1 Month / 3 Months / 1 Year etc.) aur ₹ amount.
4. **Expiry** — end date + coloured status pill:
   - **N days left** → green (7 din se zyada)
   - **N days left** → amber (7 din ya kam)
   - **Plan expired** → red
   - **Disabled** → red
   - **No plan** → grey
5. **Actions** — 4 buttons:
   - **View / Hide** → row ke andar detail kholta/band karta hai
   - **Edit** → modal: owner name, phone, category, services, plan, amount, start/end date, status
   - **Disable / Enable** → login + public pages band / wapas on (data safe rehta hai)
   - **🗑 Delete** → confirm ke baad **permanent**: QR codes, scans, menu, queue, feedback sab hat jate hain

### 12.4 View kholne pe kya milta hai

- **QR card** (Review / Menu / Queue tabs, agar ek se zyada module on hain)
- **Download \<purpose\> QR** → PNG file, print ke liye
- **Review link** + Copy button
- **Short link** + Copy (print me chhota padta hai, purane print bhi chalta rehta hai)
- **Menu page / Queue page** → public page naye tab me
- **Owner link** → copy karke owner ko bhejo, wo seedha login kar sakta hai
- **Owner email** (agar set hai)
- **QR codes list** — har QR ka naam + us QR ke scans/clicks; naya QR add karne ke liye label (jaise "Table 4") + Add
- **Edit review texts** → us business ke review text pool kholta hai
- **Refresh AI** → review texts ka pool dobara generate
- **Delete** → same permanent delete

### 12.5 Subscription block (View ke andar)

Plan · Amount · Period (start → end) · **Days left** · **Edit plan** button (wahi edit modal) · **Payment history**:
Date · Plan · Amount · Note — har plan/amount save pe naya entry banta hai.

### 12.6 Neeche pagination
`Page X of Y` · `1–10 of 45` · **Prev / Next**.

### 12.7 Client ke sawaal

**Q: Disable aur Plan expired me farq?**
A: Disable = admin ne manually band kiya (login + public pages band, data safe). Plan expired = plan ki date khatam ho gayi, system ne khud roka. Dono me owner login nahi kar sakta; Enable ya plan renew karte hi chalu.

**Q: Disable karne se data delete hota hai?**
A: Nahi. Sirf access band hota hai. Delete alag cheez hai — wo permanent hai.

**Q: Delete ke baad wapas?**
A: Nahi, permanent. Isliye client ko pehle Disable karne ko bolo, delete sirf tab jab pakka ho.

**Q: View aur Client Profile me farq?**
A: **View** = isi list me chhota detail (QR + subscription + payment). **Client Profile** = poora page — users, reviews, menu, queue, scans sab.

**Q: Ek business ke 2 QR kaise?**
A: View → QR codes → label likho (Table 4, Counter) → Add. Har QR ka scan/click alag count hota hai.

**Q: Owner ko login kaise denge?**
A: View → **Owner link** copy karke bhej do (ya email+password Add Business ke time set kiya tha).

**Q: Payment history kaun banata hai?**
A: Jab bhi plan/amount save hota hai (Add ya Edit), entry automatic banti hai. Manual entry nahi.

---

## 13. Waiting Queue — kya hai, kaun kya karta hai

### 13.1 Ek line me
Customer QR scan karke **phone se hi line me lag jata hai** aur token pa leta hai; owner console se "Call next" karta hai. Koi paper slip, koi app download nahi. Salon / barber / clinic / spa ke liye banaya gaya hai.

### 13.2 Customer ko kya dikhta hai (`/q/<store-code>`)

1. Business ka naam + address.
2. **Name** aur **phone** (phone optional; agar OTP on hai to 6-digit code se verify).
3. **"Get my token"** → token number mil jata hai.
4. Live screen:
   - **Your token** (bada number) + **Now serving** (counter pe kaun hai)
   - **People ahead** (aapse pehle kitne) + **Waiting** (total line me kitne)
   - **"Roughly X min before your turn"** (average service time se estimate)
   - Status line: "You are next. Stay nearby." / "It's your turn — please go to the counter."
   - Page **har 3 second me khud refresh** hota hai.
5. **Leave queue** button (token cancel). Turn ke baad "All done — thank you!" + **Join again**.

### 13.3 Owner console (`Waiting Queue` tab)

Upar: **Accepting customers / Paused** pill, `N waiting · N served · N today`, **Search** (token/name/phone), **Refresh**, **Pause / Resume**, **Reset day**.

- **Pause** = naye customer join nahi kar sakte (line chalti rahegi).
- **Reset day** = confirm ke baad aaj ke sab token clear, numbering 1 se shuru.
- **Add walk-in** = guest ka naam (+ phone optional) daal ke token do — jo QR scan nahi kar paya.
- **Now serving** card = bada token, guest ka naam, "Called at" time; **Call next**, **Done**, **Skip**.
- **Waiting list** = har token ke saath Call (dobara announce) aur Skip.
- **Served list** = aaj ke done/skip hue tokens.

### 13.4 Admin console (`Business → Waiting Queue`)

- 4 cards: **Businesses** (queue module wale clients), **Open right now**, **Served today**, **Avg min / guest**.
- Neeche sirf un clients ki list jinke queue module on hai — har row me `Queue open · N served · day`.
- Row ke actions same: View (queue QR download + queue page link + owner link), Edit, Disable, Delete.
- Admin queue **chalata nahi** — sirf monitor karta hai; asli control owner ke paas hai.

### 13.5 Numbers ka matlab

| Number | Matlab |
|---|---|
| Waiting | Abhi line me kitne khade hain |
| Served | Aaj kitne ka kaam ho gaya (done) |
| Today | Aaj ke total tokens (waiting + served + skipped) |
| Ahead | Customer se pehle kitne log hain |
| Avg min / guest | Business ki average service time (owner set karta hai, default 5 min) |
| Estimate | Ahead × avg service time |

### 13.6 Client ke sawaal

**Q: Token number roz reset hota hai?**
A: Haan — har din 1 se shuru. Manual **Reset day** bhi kar sakte ho.

**Q: Done aur Skip me farq?**
A: Done = customer ki service ho gayi (served count badhta hai). Skip = wo nahi aaya / chhod diya (token band, served me nahi ginta).

**Q: Customer page band kar de to token chala jata hai?**
A: Nahi, token line me rehta hai. Wapas wahi link kholne pe apna token/position dikh jata hai.

**Q: Customer ko notification jata hai?**
A: Page khula ho to 3 second me khud update hota hai + "You are next" alert. SMS/WhatsApp push abhi nahi (OTP SMS alag cheez hai, agar configure ho).

**Q: Kya appointment/booking bhi hai?**
A: Nahi. Ye sirf **walk-in line** hai — time slot booking feature nahi.

**Q: Pause karne se line khatam?**
A: Nahi, sirf naye joining band. Andar wale customers normal serve hote hain.

**Q: Queue band kaise?**
A: Business Edit me queue module off kar do — public queue page band, data rehta hai.

---

## 14. Aaj ke changes (13 Dec) — website saaf + login/signup

### 14.1 Website (public pages)

1. **Header** — "Review QR" aur "FAQ" link hata diye. "Find a store" ab **Find the store** hai. Sab "Start free" buttons ab **Start now**.
2. **Products** — sirf **4 tools** dikhte hain: AI Review, Digital QR Menu, Digital Rewards, Waiting Queue. Baaki purane items (NFC card, stand) landing se hata diye — kharab nahi hue, bas grid me nahi dikhte.
3. **Pricing** — 3 plans:
   - **Starter — ₹799** per client.
   - **Growth — Custom** — *Requirement* form khulta hai (kyun chahiye, kitne outlets, kaunse modules). Submit karne pe `hello@silvericonnect.com` ka mail draft khulta hai. Fake "request received" nahi dikhata — seedha mail.
   - **Scale — Talk to us**.
4. **Footer** — "Review console" ki jagah **Sign in** aur **Create account**.

### 14.2 Ek hi login — admin + client

- **`/login`** — ek hi form sabke liye.
  - Email **blank** chhodo (ya admin email daalo) + admin password → **admin console**.
  - Client apna email + password daale → **owner console**.
- `/owner/login` bhi wahi page kholta hai — purane link kaam karte rahenge.

### 14.3 Signup — admin approval ke saath

1. **`/signup`** — business name, type, owner ka naam, phone, email, city, password bharo → **Request an account**.
2. Submit hote hi popup: "Request received" + admin ke liye **mail draft** (copy button). Approval window **15 minute**.
3. **Admin → Users → Signups** me request aati hai:
   - Search + status chips (Pending / Approved / Rejected / Expired) + "kitne minute bache".
   - **Mail** = draft copy, **Approve** = business + owner login ban jata hai, **Reject** = band.
4. Approve hone se pehle login karne pe saaf message: "waiting for admin approval" — andar nahi aane deta.
5. **Forgot password** — `/owner/forgot` se 15-minute ka one-time reset link. `/owner/reset?token=…` se naya password. Link ek baar hi chalta hai, purana password turant band.

### 14.4 Client ke sawaal

**Q: Signup ke baad mail turant jayegi?**
A: Abhi mail provider key nahi hai, isliye draft copy hota hai (signup popup + admin Signups tab me). Key lagte hi wahi mail apne aap jayegi.

**Q: Admin kaise login karega?**
A: `/login` pe email blank chhod ke admin password daaldo. Ya admin email + password.

**Q: Approval 15 minute baad kya?**
A: Request **Expired** ho jati hai, login band. Client dobara signup kar sakta hai.

**Q: Client ka password kahan save hota hai?**
A: Sirf hash (scrypt) — plain password kahin store nahi hota, na kisi response me aata hai.

**Q: Reset link purana password kyun band kar deta hai?**
A: Security — ek baar reset hone ke baad purana password kabhi kaam nahi karega.

## 15. 14 Dec ka chhota change

**Q: "Find the store" option kahan gaya?**
A: Site ke kisi bhi button/menu se hata diya — desktop header, mobile nav, hero search box, footer, 404 page, demo hub aur brand finder. Purana `/find` link seedha khola ho to kaam karega, par ab koi clickable option nahi hai.

**Q: "Live demo" ab click nahi hota?**
A: Haan — ab wo sirf **static text** hai (header, mobile nav, footer, demo section, 404 page). Direct URL `/demo` kholne pe demo page ab bhi khulega, bas menu se link nahi jata.
