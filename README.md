# Silveri Connect

> New here, or picking this up after a break? Read **[HANDOFF.md](HANDOFF.md)** —
> one file with the product tour, data model, commands, deploy steps and tests.

Multi-tenant SaaS for Indian small businesses. Four products live on the same
backend and share one business record:

- **QR reviews** (`/review/:slug`) – customers pick a star rating and a draft,
  1–2★ feedback stays private. For 3–5★, tapping a review copies it and "Post review" opens Google.
- **QR digital menu** (`/menu/:slug`) – owner-managed categories and items (Active, Disabled,
  Out of stock). Customers pick a category; search looks in all of them. No login.
- **Salon queue** (`/queue/:slug`) – customers verify a mobile number with a one-time code,
  then tap a button to get a token. The owner marks Call, Visited or Not visited.
- **Digital rewards** (`/reward/:slug`) – customers verify their mobile and send a reward
  request; points are added only after the owner approves it.

## Stack

| Layer       | Choice |
| ----------- | ------ |
| Frontend    | React 18, TypeScript, Vite, Tailwind CSS |
| 3D / motion | React Three Fiber, Framer Motion |
| API         | Express (`server/`), Netlify Functions |
| Storage     | Netlify Blobs in production, SQLite on your machine (drivers in `server/store.js`) |
| Deploy      | Netlify (`netlify.toml`, `scripts/deploy.mjs`) |

## Security notes

All authenticated APIs use bearer tokens sent in `Authorization` (owner links may
use a legacy `?token=` query parameter). The app sets **no cookies at all**, so
there is no cookie-based cross-site request state and CSRF tokens are not
required; tokens and OTPs live in env-backed storage, never in source. Internal
admin/owner/customer routes are `noindex`.

## Run locally

```bash
npm install
cp .env.example .env     # optional keys; templates work without them
npm run dev:all          # API on :3001 + Vite on :5173
```

Production build: `npm run build` → `dist/`.

Tests: `npm run typecheck`, `npm run build`, and `npm run test:smoke` (boots a
throwaway API + throwaway database, runs every suite, then deletes it).

The API saves to a real SQLite database at `server/.data/silveri.db` (see
Storage layout), so a local run keeps its data across restarts. Run the API
alone with `npm run server`, and query the database with `npm run db`.

## Routes

| Path | Who | Purpose |
| ---- | --- | ------- |
| `/` | public | Marketing site |
| `/admin` | super admin | All businesses, analytics, review texts, QRs |
| `/owner/login` | owner | Email + password login |
| `/owner/:token` | owner | Dashboard with only the enabled products. A single-product plan opens one read-only page |
| `/signup?plan=&duration=` | public | Signup with the chosen plan |
| `/confirm-email?token=` | public | One-time email confirmation (24 hours) |
| `/review/:slug` | customer | Public review flow |
| `/menu/:slug` | customer | Public menu (with in-menu search). View only: customers cannot place orders |
| `/queue/:slug` | customer | Mobile OTP, token button, live token, own history |
| `/reward/:slug` | customer | Mobile OTP, reward request, own history |
| `/find` | public | Brand + outlet search, sort, recent searches, nearest |
| `/b/:brandId` | public | A chain's outlet list |
| `/r/:storeCode`, `/m/:storeCode`, `/q/:storeCode` | customer | Stable per-outlet links |
| `/x/:code` | customer | Short QR code, resolved server-side |
| `/sitemap.xml` | crawlers | Built from the live store list |

Every public page sets its own title, description, canonical and Open Graph tags
(`src/lib/meta.ts`), and real ratings are published as `LocalBusiness` structured
data. Admin, owner and customer pages are `noindex`.

Legacy hash links (`#admin`, `#rest/<id>`, `#menu/<id>`, `#queue/<id>`) still resolve.

## Storage layout (Netlify Blobs)

`server/store.js` has three drivers behind one API (`dbGet`, `dbSet`, `dbDel`,
`dbList`):

| Driver | When it is used | Where data lives |
| ------ | --------------- | ---------------- |
| `blobs` | automatically inside a Netlify function | Netlify Blobs, store `silveri-app` |
| `sqlite` | `npm run server`, or `STORE_DRIVER=sqlite` | `server/.data/silveri.db` (real database file) |
| `json` | `LOCAL_STORE_FILE=...` or `STORE_DRIVER=json` | one JSON file (the original local store) |

Force any of them with `STORE_DRIVER=blobs|sqlite|json`; override the paths with
`LOCAL_DB_FILE` and `LOCAL_STORE_FILE`.

A serverless function cannot keep a local file, so the deployed site always
writes to Blobs. To keep a complete copy on this machine:

```bash
npm run mirror                                  # live site -> server/.data/silveri.db
npm run mirror -- --db D:\backups\silveri.db    # somewhere else
npm run mirror -- --prune                       # also drop keys the site no longer has
npm run mirror -- --dry                         # show what would be copied

npm run db                                      # first 20 keys
npm run db -- "select key, updated_at from kv order by updated_at desc limit 10"
npm run db -- "select count(*) from kv where key like 'ev/%'"
```

`npm run mirror` reads the admin password from `ADMIN_PASSWORD`, `--password`,
or `~/.agent-config/silveri-connect-admin.txt` (in that order) and never prints
it. It pages through `GET /api/admin/export`, so it copies every key — business
docs, events, private feedback, queue entries, short codes, owner links.

The first time the SQLite driver opens an empty database and finds the old
`server/.data/app-store.json`, it imports it once and renames the file to
`app-store.json.imported`; nothing is deleted.

| Key | Contents |
| --- | -------- |
| `rest/<businessId>` | Normalized business doc (`schemaVersion: 2`): type, modules, owner, review texts, menu |
| `ev/<businessId>~<ms>~<type>~<rating>~<qrId>~<rand>` | Append-only analytics events (`scan`, `rate`, `select`, `push`, `private`) |
| `fb/<businessId>~<ms>~<rand>` | Private 1–2★ feedback |
| `media/<imageId>` | Menu photos |
| `queue/<businessId>~<paddedMs>~<entryId>` | Queue entries for today (IST by default) |

`POST /api/admin/migrate` upgrades legacy business records in place.

## API overview

- Admin: `POST /api/admin/login`, `GET/POST /api/admin/restaurants`,
  `GET /api/admin/overview`, `GET /api/admin/entries`, review-text CRUD,
  `POST /api/admin/migrate`, `GET /api/admin/export` (paged full dump for the
  local mirror)
- Owner: `POST /api/owner/login`, `GET /api/owner`, menu GET/PUT + image upload,
  queue get/next/done/skip/recall/reset/open, review-text CRUD
- Public: `GET /api/public/restaurant/:slug`, `GET /api/public/search`,
  `GET /api/public/sitemap.xml`, `POST /api/events`, `POST /api/feedback`,
  menu `GET`, queue `GET`, `POST /api/public/queue/:slug/otp` + `join`

## 23-Dec client changes

- **Plans:** `GET /api/public/plans` and `GET/PUT /api/admin/plans` hold one price per
  duration (monthly, quarterly, half-yearly, yearly). A blank price is not shown on the website.
  Starting prices for the longer durations are placeholders (5%, 10% and 20% below monthly);
  change them in Plans.
- **Signup:** the login works only after the email is confirmed and an admin approves.
  Confirmation is asked only when a mail provider is set and the mail really left.
- **Owner lists:** `GET /api/owner/queue/users`, `GET /api/owner/reward/users`,
  `GET /api/owner/scans?product=`, `GET /api/owner/activity?module=&side=client`.
- **Customer history:** `GET /api/customer/history?businessId=` returns one business only.
- **Users are view only for owners:** an owner token on `/api/admin/users` writes gets 403.

| New data | Purpose |
| --- | --- |
| `cuisine` on the business | Optional, shown on customer pages of restaurants |
| `active` on a menu category, `outOfStock` on an item | Missing means active and in stock |
| `monthlyNo`, `scannedAt` on a queue entry | Owner side only. Missing on older tokens |
| `queuescan/<businessId>/<deviceId>` | Time the guest opened the queue page |
| `meta.changes` on an activity row | Before and after of every edited field |

## 13-Dec backend foundation

The client-requested foundation adds four new key families and one scheduled job.
None of the frozen review-flow keys (`ev/`, `fb/`) changed shape:

| Key | Purpose |
| --- | --- |
| `activity/<paddedTs>~<id>` | Append-only admin/owner action log (`server/activity.js`) |
| `scan/<businessId>/<paddedTs>~<id>` | Dedicated QR-visit log with product + QR id (`server/events.js`) |
| `leads/<id>` | Pricing / "Talk to us" requirement requests (`server/leads.js`) |
| `reminder/<businessId>/<date>` | Same-day renewal-mail guard |

Business docs now persist `status` (`pending/approved/rejected/active/disabled/expired`),
`subscription.planId`, `subscription.status` and a `features[]` allow-list. Old
fields stay untouched. Run `npm run migrate:dec13` once after pulling this change;
it is idempotent and also copies legacy `ev/...~scan~...` events into `scan/`.

New admin endpoints: `GET /api/admin/summary`, `GET /api/admin/scans`,
`GET /api/admin/activity`, `GET/PATCH /api/admin/leads`, and
`POST /api/admin/expire-subscriptions`. Owner scans come from
`GET /api/owner/scans` with device/browser/session fields removed server-side.
Disabled, pending, rejected and expired stores return a clear 403 on public
review/menu/queue/store endpoints and disappear from search, brand pages and the sitemap.

Mail stays in draft-copy mode unless `RESEND_API_KEY` or `MAIL_WEBHOOK_URL` is set.
`ADMIN_EMAIL` receives signup confirmations once a provider exists. Approval and
reset links remain single-use and expire in 15 minutes.

Daily expiry runs at 00:00 UTC through `netlify/functions/expire-subscriptions.js`
(`schedule` in `netlify.toml`). Set `CRON_SECRET` in Netlify env to also trigger it
manually with `?secret=...`; never commit that value.

## Queue OTP and notifications

- `QUEUE_OTP_MODE=auto` (default) turns mobile verification on as soon as an SMS or
  WhatsApp provider exists. `off` skips it, `dev` returns the code in the API
  response for local testing, and `sms` / `whatsapp` / `any` force a channel.
- SMS: `SMS_PROVIDER=fast2sms | twilio | webhook`. WhatsApp: `WHATSAPP_PROVIDER=meta | webhook`.
  OTPs are 6 digits, expire in 5 minutes, allow 5 attempts and have a 30s resend cooldown.
- Turn alerts go to every channel listed in `QUEUE_NOTIFY_CHANNEL`
  (`webhook,telegram,sms,whatsapp` or `all`). With no list set, only webhook and
  Telegram fire, so adding SMS keys never starts spending by surprise.
- `/api/health` answers `{ ok, service }` only. The full detail (storage driver,
  DB path, OTP mode, notification channels, uptime) is admin-only:
  `GET /api/admin/health` with a bearer token.
- The public queue page returns tokens and first initials, never names or phone
  numbers. Owner routes keep the full entry so staff can call the right guest.
- Queue rows are stored per day (`queue/<business>/<YYYY-MM-DD>/...`) and rows
  older than 30 days are pruned on read. Walk-ins can be added by staff with
  `POST /api/owner/queue/add` (name required, phone optional).

## Notes

- `.env` is not committed; only `.env.example` is.
- `dist/` and `.netlify/` are build artefacts and are ignored.
- Public write endpoints are rate limited; admin/owner routes require a signed token.
- Google compliance: the review draft is always editable and never auto-posted.
