# Silveri Connect

Marketing site and product demo for a digital toolkit aimed at Indian small businesses: QR menus,
AI-assisted Google reviews, loyalty cards, digital queues, appointment booking and NFC review cards.

## Stack

| Layer     | Choice |
| --------- | ------ |
| Frontend  | React 19, TypeScript, Vite, Tailwind CSS |
| 3D / motion | React Three Fiber (`@react-three/fiber`, `drei`), Framer Motion, Lenis |
| API       | Express (`server/`), Netlify Functions |
| Storage   | Netlify Blobs |
| Deploy    | Netlify (`netlify.toml`, `scripts/deploy.mjs`) |

## Run locally

```bash
npm install
cp .env.example .env     # add provider keys if you want live reviews
npm run dev:all          # API on :3001 + Vite dev server
```

Production build: `npm run build` → `dist/`.

## What is inside

- `src/components` — landing sections (hero, products, pricing, industries, FAQ), review flow and
  review studio, 3D orb/NFC scenes.
- `src/lib/review.ts` — review-request logic shared by the demo pages.
- `server/` — small Express API plus Netlify function wrappers.

## Notes

- `.env` is not committed; only `.env.example` is.
- `dist/` and `.netlify/` are build artefacts and are ignored.
