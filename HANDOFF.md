
# Silveri Connect — complete handoff

One file with everything: what the product is, how to run it, where the data
lives, how to deploy, how to test, and what to watch out for.

Live site: **https://silveri-connect.netlify.app**
Repo: **https://github.com/yash6237/Silveri-Connect** (branch `main`)

---

## 1. What it is

A multi-tenant SaaS for Indian small businesses. One business record powers
three customer-facing tools:

| Product | Customer page | What it does |
| ------- | ------------- | ------------ |
| QR reviews | `/review/:slug` | Guest taps a star rating, gets an editable draft. 1–2★ stays private; 3–5★ opens the Google review page with the draft copied. |
| QR menu | `/menu/:slug` | Owner-managed sections and items, read-only mobile page. |
| Salon queue | `/queue/:slug` | Guest joins with a name (a one-time code is added automatically once an SMS/WhatsApp provider is configured), gets a token and a live position; owner calls next / skip / done, and can add walk-ins without a phone number. The public page shows token + first initial only. |

Chains are first-class: a brand has many stores, each store has its own
`storeCode`, its own rating, menu and queue, but one shared owner login.

### BookMyShow-style discovery

`/find` → search a brand → see how many outlets it has → open the brand →
pick the outlet you are at → only then does that outlet's rating (or
"No ratings yet") appear. The outlet name stays on the page; nothing is
guessed silently.

### Demo (safe to click, nothing is charged)

| Link | What it is |
| ---- | ---------- |
| `/demo` | Guided tour of all three flows |
| `/find` | Global search across brands and outlets |
| `/b/silveri-demo-kitchen` | Demo chain, 3 Bengaluru outlets |
| `?store=sdk-indiranagar-02` | Indiranagar outlet, sample score `Demo · 4.4 (63)` |
| `?store=sdk-koramangala-01` | Koramangala outlet, sample score `Demo · 4.6 (128)` |
| `?store=sdk-whitefield-03` | Whitefield outlet, no sample score → "No ratings yet" |

Demo data is labelled. A `Demo` chip means the score is a sample, not a real
guest; the first real star on that outlet replaces the sample. No SMS is sent
and no money is spent in the demo (`QUEUE_OTP_MODE=dev` returns the code in the
API response instead of sending it).

---

## 2. Stack

| Layer | Choice |
| ----- | ------ |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS |
| 3D / motion | React Three Fiber, Framer Motion |
| API | Express (`server/`), served on Netlify as one function |
| Storage | Netlify Blobs in production; SQLite on your machine |
| Deploy | Netlify via `netlify.toml` + `scripts/deploy.mjs` |

Repo map:

```
server/            Express app, business/store logic, store drivers
  app.js           routes + rating aggregation
  business.js      brand/store normalization, public shapes
  store.js         blobs | sqlite | json drivers (dbGet/dbSet/dbDel/dbList)
src/               React app (pages, components, lib/api)
scripts/           deploy, mirror, db shell, smoke tests
public/404.html    static 404 Netlify serves for unknown paths
netlify.toml       redirects + cache headers
```

---

## 3. Run locally

```bash
npm install
cp .env.example .env      # optional; templates work without any key
npm run dev:all           # API on :3001 + Vite on :5173
```

Useful scripts:

```bash
npm run server            # API only
npm run build             # production build -> dist/
npm run typecheck         # tsc --noEmit
npm run test:smoke        # full API test suite on a throwaway DB
```

The local API writes to a real SQLite file (`server/.data/silveri.db`), so data
survives restarts — no more one JSON blob rewritten on every write.

---

## 4. Where the data lives

`server/store.js` exposes four functions (`dbGet`, `dbSet`, `dbDel`, `dbList`)
over three interchangeable drivers:

| Driver | When it is used | Where data lives |
| ------ | --------------- | ---------------- |
| `blobs` | automatically inside a Netlify function | Netlify Blobs, store `silveri-app` |
| `sqlite` | `npm run server`, or `STORE_DRIVER=sqlite` | `server/.data/silveri.db` |
| `json` | `LOCAL_STORE_FILE=…` or `STORE_DRIVER=json` | one JSON file (legacy) |

Force a driver with `STORE_DRIVER=blobs|sqlite|json`. Override paths with
`LOCAL_DB_FILE` and `LOCAL_STORE_FILE`.

On the first open of an empty SQLite database, the old
`server/.data/app-store.json` is imported once and renamed to
`app-store.json.imported` — nothing is deleted.

Key families inside the store:

| Key | Contents |
| --- | -------- |
| `rest/<businessId>` | Normalized business: brand, store code, city/area, geo, modules, owner, review texts, menu, `demoRating` |
| `brand/<brandId>` | Brand index (name, store ids) |
| `storecode/<storeCode>` | Store code → business id |
| `slug/<slug>` | Slug → business id (legacy links keep working) |
| `owner/<ownerId>` | Owner login, store list |
| `ev/<businessId>~<ms>~<type>~<rating>~<qrId>~<rand>` | Append-only events: `scan`, `rate`, `select`, `push`, `private` |
| `fb/<businessId>~<ms>~<rand>` | Private 1–2★ feedback |
| `media/<imageId>` | Menu photos |
| `queue/<businessId>/<YYYY-MM-DD>/<paddedMs>~<entryId>` | Queue entries for that day (IST by default). Rows older than 30 days are pruned on the next read. Pre-release flat keys `queue/<businessId>~<paddedMs>~<entryId>` are still read once and moved here. |
| `pool/<id>` | Short QR code → target URL |

Counts are never read-modify-written on a shared document; anything countable is
appended as its own key, because Blobs has no atomic increment.

### Local copy of production (`npm run mirror`)

A serverless function cannot keep a local file, so the deployed site always
writes to Blobs. The mirror pulls a full copy onto this machine:

```bash
npm run mirror                                  # live site -> server/.data/silveri.db
npm run mirror -- --db D:\backups\silveri.db    # somewhere else
npm run mirror -- --prune                       # also drop keys the site no longer has
npm run mirror -- --dry                         # show what would be copied
```

It pages through `GET /api/admin/export` (admin token, 500 keys per page), then
writes each key through the SQLite driver. A second run updates rows in place
instead of duplicating them.

```bash
npm run db                                      # first 20 keys
npm run db -- "select key, updated_at from kv order by updated_at desc limit 10"
npm run db -- "select count(*) from kv where key like 'ev/%'"
npm run db -- "select key from kv where key like 'storecode/%'"
```

`npm run db` runs `select` / `pragma` / `with` read-only; anything else needs
`--write`.

The admin password for the mirror comes from `--password`, then
`ADMIN_PASSWORD`, then the local note file (see §11). It is never printed.

---

## 5. URLs you can share

Every entity has a stable, shareable link. Codes are human-readable and survive
renames (the old slug keeps resolving too).

| What | Link |
| ---- | ---- |
| Store review page | `/r/<storeCode>` |
| Store menu | `/m/<storeCode>` |
| Store queue | `/q/<storeCode>` |
| Brand / outlet finder | `/b/<brandId>` (optional `?purpose=menu\|queue`, `?store=<storeCode>`) |
| Short QR code | `/x/<code>` → server-side redirect to the right store page |
| Customer history | `/c/<customerId>` |
| Global search | `/find?q=<text>&sort=rating\|reviews\|nearest\|name` (`/search` alias) |
| XML sitemap | `/sitemap.xml` (built from the live store list, every outlet link) |
| Demo tour | `/demo` |
| What changed | `/changelog` |

Legacy hash links (`#admin`, `#rest/<id>`, `#menu/<id>`, `#review?b=…`) still
resolve, so QRs printed before the path migration keep working.

Each public page also rewrites its own `<title>`, description, canonical URL,
Open Graph/Twitter tags and a `LocalBusiness` JSON-LD block (`src/lib/meta.ts`),
so a forwarded link previews the right outlet. Only real guest ratings are
published as structured data — a demo sample is not; admin, owner and customer
pages are `noindex`. Store pages and the brand page carry a Share button that
uses the phone's share sheet with copy-link as fallback.

---

## 6. Routes and API

| Path | Who | Purpose |
| ---- | --- | ------- |
| `/` | public | Marketing site |
| `/admin` | super admin | All businesses, analytics, review texts, QR links |
| `/owner/login` | owner | Email + password login (one login, all stores) |
| `/owner/:token` | owner | Scoped dashboard with a store switcher |
| `/review/:slug`, `/menu/:slug`, `/queue/:slug` | customer | Public flows |

API groups:

- **Admin** — `POST /api/admin/login`, `GET|POST /api/admin/restaurants`,
  `PATCH /api/admin/restaurants/:id`, `GET /api/admin/overview`,
  `GET /api/admin/entries`, `POST /api/admin/migrate`,
  `GET /api/admin/export` (paged full dump for the mirror).
- **Owner** — `POST /api/owner/login`, `GET /api/owner`, `GET /api/owner/stores`,
  `POST /api/owner/switch`, menu GET/PUT + image upload,
  queue next/done/skip/recall/reset/open.
- **Public** — `GET /api/public/brands`, `GET /api/public/brand/:brandId`,
  `GET /api/public/restaurant/:slug`, `GET /api/public/store/:code`,
  `GET /api/public/search`, `GET /api/public/resolve/:code`,
  `GET /api/public/sitemap.xml`, `POST /api/events`, `POST /api/feedback`,
  menu GET, queue GET + `otp` / `join` / `leave`, `GET /api/public/customer/:id`.
- **Health** — `GET /api/health` → storage driver, OTP mode, notification
  channels, schema version.

Store resolution order on a customer link: QR token → `?store=` → last store on
this device (30 days) → geolocation (~300 m) → brand store finder. An unknown
`?store=` returns **404**; it never lands on a different outlet.

---

## 7. Ratings rules (the important bit)

- A rating exists only because a guest tapped a star on a Silveri review page
  (`rate` events). Scans and private feedback are not opinions and never count.
- An outlet nobody rated shows **"No ratings yet"**, not 0 stars. An empty score
  is not a bad score, and unrated outlets sink to the bottom of a rating sort.
- A demo outlet may carry a seed `avg`/`count`. It is served with
  `demo: true` and the label starts with `Demo`; the first real star replaces
  it. Impossible values (e.g. avg 9) are rejected with 400.
- Ratings are cached ~30 s and invalidated on a new `rate` event, so a fresh
  star shows on the next request.

---

## 8. Deploy

```bash
git push origin main
# then, with NETLIFY_AUTH_TOKEN in the environment:
node scripts/deploy.mjs
```

The script builds, uploads a draft deploy, waits for it and promotes it to
production. Success prints `Promoted draft deploy <id> to production.`

Notes:

- A non-zero exit code can appear even on success because warnings go to stderr;
  trust the "Promoted" line and `/api/health`.
- If Netlify returns 403 "production deploys unavailable" (credits), the same
  script still works — it creates a draft, which is not billed the same way,
  then promotes it.
- `netlify.toml` gives SPA routes `no-store`, hashed `/assets/*` immutable
  caching, and unknown paths a real 404 (`public/404.html`).

After deploying, verify:

```
https://silveri-connect.netlify.app/api/health      -> ok:true, service:silveri-connect-api
https://silveri-connect.netlify.app/find            -> 200, English copy
https://silveri-connect.netlify.app/b/silveri-demo-kitchen
```

The full diagnostics (storage driver, DB path, admin/AI flags, OTP mode,
notification channels, uptime) are admin-only now: log in, then
`GET /api/admin/health` with the bearer token.

A hosted deploy refuses to start when `AUTH_SECRET` or `ADMIN_PASSWORD` is
missing or still the public fallback, so a 502 right after deploy means an env
var is wrong, not that the code broke.

---

## 9. Tests

```bash
npm run typecheck
npm run build
npm run test:smoke
```

`npm run test:smoke` boots the API on port 4199 against a **fresh temp SQLite
database**, runs every suite, then deletes it. It never touches your real
database or the live site. Add `--keep` to keep the temp DB for inspection.

| File | Covers |
| ---- | ------ |
| `scripts/smoke/smoke-sqlite.mjs` | Drivers: one-time legacy import under concurrent reads, upsert, delete, prefix listing, `LIKE` wildcard escaping, rows on disk, timestamps |
| `scripts/smoke/smoke-resolve.mjs` | Store resolution: `?store=` picks the right city, unknown code is 404 (no silent fallback), per-store ratings and queues, one owner login for a chain, scoped switch, private feedback isolation |
| `scripts/smoke/smoke-search.mjs` | Search + ratings: brand store counts, aggregate score, "No ratings yet", sort orders, honest empty result, demo score flag and replacement, impossible score rejected |
| `scripts/smoke/smoke-queue.mjs` | Queue privacy: public snapshot has no phone/`phone` field/full name, own token hides the phone, owner still sees it, walk-in add (name required, phone optional), now-serving shape is exactly `token,nameInitial,status,calledAt`, public health is exactly `ok,service` |
| `scripts/smoke/smoke-sitemap.mjs` | Sitemap: 200 + XML, outlet review/menu links present, queue-disabled outlet has no queue link, brand page listed once, no admin/owner/customer URLs, every `<loc>` absolute |
| `scripts/smoke/smoke-mirror.mjs` | Export endpoint admin-only, paging with no gaps or duplicates, prefix filter, mirror writes every key, second run updates in place |

Current state: 12 + 29 + 28 + 24 + 14 + 19 checks, all passing.

---

## 10. Environment variables

Names only — values live in `.env` (never committed) or Netlify settings.

| Variable | Purpose |
| -------- | ------- |
| `PORT` | Local API port (default 3001) |
| `ALLOWED_ORIGIN` | CORS origin for local Vite |
| `ADMIN_PASSWORD` | Super-admin console password |
| `AUTH_SECRET` | Signs admin/owner tokens |
| `GROQ_API_KEY`, `GROQ_MODEL` | Review draft generation; falls back to templates |
| `LEAD_WEBHOOK_URL` | Lead form forwarding |
| `QUEUE_TZ` | Queue day boundary (default `Asia/Kolkata`) |
| `QUEUE_OTP_MODE` | `auto` \| `off` \| `dev` \| `sms` \| `whatsapp` \| `any` |
| `SMS_PROVIDER` | `fast2sms` \| `twilio` \| `webhook` \| `none` |
| `FAST2SMS_API_KEY`, `TWILIO_*`, `SMS_WEBHOOK_URL` | SMS provider credentials |
| `WHATSAPP_PROVIDER` | `meta` \| `webhook` \| `none` |
| `WHATSAPP_*` | WhatsApp credentials |
| `QUEUE_NOTIFY_CHANNEL`, `QUEUE_NOTIFY_WEBHOOK_URL`, `TELEGRAM_BOT_TOKEN`, `QUEUE_NOTIFY_TELEGRAM_CHAT_ID` | Turn alerts. With no channel list only webhook + Telegram fire, so adding SMS keys never starts spending by surprise |
| `STORE_DRIVER` | Force `blobs` \| `sqlite` \| `json` |
| `LOCAL_DB_FILE` | SQLite file path |
| `LOCAL_STORE_FILE` | Legacy JSON path |
| `NETLIFY_AUTH_TOKEN` | Deploy + mirror auth |
| `SILVERI_URL` | Mirror target (default: live site) |

---

## 11. Secrets — where they are, never in the repo

- Deploy token + API keys: `C:\Users\Yash\.agent-config\api-keys.env`
  (`NETLIFY_API_TOKEN`, AI providers).
- Admin password note: `C:\Users\Yash\.agent-config\silveri-connect-admin.txt`
  (line `Admin password: …`).
- Routing/provider notes: `C:\Users\Yash\.agent-config\routing-rules.md`.

Never print, echo, or commit these values.

---

## 12. Gotchas worth knowing

1. **Netlify Blobs is eventually consistent.** A create or patch followed
   immediately by a public read can return the old data. Retry; never make the
   UI depend on a read straight after a write.
2. **Do not cache the Blobs client in Lambda compatibility mode.** The client is
   bound to the invocation context; `server/store.js` deliberately re-creates it.
3. **Store resolution must never guess.** Unknown `?store=` → 404. Falling back
   to another outlet is a data-integrity bug, not a UX nicety.
4. **PowerShell quirks.** `$pid` is read-only, `??` is unsupported, and
   non-ASCII text edits should go through the editor (not `-replace`), because
   the console code page can mangle `—` / `₹`.
5. **The demo chain has no owner login.** Use `/admin` for it; `pvg-college-cafe`
   has an owner account but only one store.
6. **`/api/health` is deliberately boring** — it returns `{ ok, service }` and
   nothing else. Probes do not need the driver, the DB path or which keys are
   configured. Full detail lives at `/api/admin/health` behind the admin token.
7. **The public queue page is a public page.** It may show a token, a first
   initial, a status and a count — never a full name, a phone number or another
   guest's entry id. `queueSnapshot()` maps every entry through
   `publicQueueEntry()`; only the requesting guest's own token goes through
   `ownQueueEntry()`, which still has no phone.
8. **Public writes are rate limited**; admin/owner routes need a signed token.
9. **Google compliance:** the review draft is always editable and never
   auto-posted.
10. **Route-level code splitting is load-bearing.** `src/App.tsx` lazy-loads
    every page and `src/components/LandingPage.tsx` owns the marketing sections.
    If a QR-page component starts importing something from the landing page,
    the 3D orb (~890 kB) comes back for every guest. Keep shared helpers in
    `src/lib/`.

---

## 13. Suggested next steps

- Schedule `npm run mirror` (nightly) so the local DB stays fresh.
- Production data backup: `npm run mirror -- --db D:\backups\silveri-<date>.db`.
- Real SMS/WhatsApp for the queue once a provider is paid (demo stays on `dev`).
- Owner-side photo editing for menu items (upload already exists).
- Chain-level analytics: compare outlets by rating, review volume and wait time.
