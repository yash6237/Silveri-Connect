# Silveri Connect

Multi-tenant SaaS for Indian small businesses. Three products live on the same
backend and share one business record:

- **QR reviews** (`/review/:slug`) – customers pick a star rating and a draft,
  1–2★ feedback stays private, 3–5★ copies the draft and opens the Google review page.
- **QR digital menu** (`/menu/:slug`) – owner-managed sections and items, read-only
  mobile page for customers.
- **Salon queue** (`/queue/:slug`) – customers verify a mobile number with a one-time code,
  get a token and a live position; the owner calls next / skip / done from a console.

## Stack

| Layer       | Choice |
| ----------- | ------ |
| Frontend    | React 18, TypeScript, Vite, Tailwind CSS |
| 3D / motion | React Three Fiber, Framer Motion |
| API         | Express (`server/`), Netlify Functions |
| Storage     | Netlify Blobs (abstraction in `server/store.js`) |
| Deploy      | Netlify (`netlify.toml`, `scripts/deploy.mjs`) |

## Run locally

```bash
npm install
cp .env.example .env     # optional keys; templates work without them
npm run dev:all          # API on :3001 + Vite on :5173
```

Production build: `npm run build` → `dist/`.

## Routes

| Path | Who | Purpose |
| ---- | --- | ------- |
| `/` | public | Marketing site |
| `/admin` | super admin | All businesses, analytics, review texts, QRs |
| `/owner/login` | owner | Email + password login |
| `/owner/:token` | owner | Scoped dashboard (overview, texts, menu, queue) |
| `/review/:slug` | customer | Public review flow |
| `/menu/:slug` | customer | Public menu |
| `/queue/:slug` | customer | Join queue + live token page |

Legacy hash links (`#admin`, `#rest/<id>`, `#menu/<id>`, `#queue/<id>`) still resolve.

## Storage layout (Netlify Blobs)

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
  `POST /api/admin/migrate`
- Owner: `POST /api/owner/login`, `GET /api/owner`, menu GET/PUT + image upload,
  queue get/next/done/skip/recall/reset/open, review-text CRUD
- Public: `GET /api/public/restaurant/:slug`, `POST /api/events`, `POST /api/feedback`,
  menu `GET`, queue `GET`, `POST /api/public/queue/:slug/otp` + `join`

## Queue OTP and notifications

- `QUEUE_OTP_MODE=auto` (default) turns mobile verification on as soon as an SMS or
  WhatsApp provider exists. `off` skips it, `dev` returns the code in the API
  response for local testing, and `sms` / `whatsapp` / `any` force a channel.
- SMS: `SMS_PROVIDER=fast2sms | twilio | webhook`. WhatsApp: `WHATSAPP_PROVIDER=meta | webhook`.
  OTPs are 6 digits, expire in 5 minutes, allow 5 attempts and have a 30s resend cooldown.
- Turn alerts go to every channel listed in `QUEUE_NOTIFY_CHANNEL`
  (`webhook,telegram,sms,whatsapp` or `all`). With no list set, only webhook and
  Telegram fire, so adding SMS keys never starts spending by surprise.
- `/api/health` reports the active OTP mode and notification channels.

## Notes

- `.env` is not committed; only `.env.example` is.
- `dist/` and `.netlify/` are build artefacts and are ignored.
- Public write endpoints are rate limited; admin/owner routes require a signed token.
- Google compliance: the review draft is always editable and never auto-posted.
