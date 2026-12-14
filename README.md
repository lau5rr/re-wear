# RE:WEAR

A Telegram Mini App fashion / resale game.

## Project files

- `index.html` — browser game client.
- `worker.js` — Cloudflare Worker API with Telegram Mini App signature validation.
- `schema.sql` — D1 schema and initial clothing catalog.
- `wrangler.toml` — Worker configuration template.

## Cloudflare API setup

1. Create a Cloudflare D1 database named `rewear-db`.
2. Replace `REPLACE_WITH_D1_DATABASE_ID` in `wrangler.toml` with its database ID.
3. Apply the schema: `npx wrangler d1 execute rewear-db --remote --file=./schema.sql`.
4. Add the Worker secret: `npx wrangler secret put BOT_TOKEN` (paste the Telegram bot token into the CLI prompt; never commit it).
5. Deploy: `npx wrangler deploy`.

The Worker expects a D1 binding named `DB` and the secret `BOT_TOKEN`. Telegram requests must include the raw Web App `initData` in the `X-Telegram-Init-Data` header.

## Current API

- `GET /health` — deployment health check.
- `GET /api/me` — authenticated player profile and inventory.
- `GET /api/market` — public active listings from other players.
- `POST /api/store/buy` — server-side store purchase.
- `POST /api/market/list` — list an owned item.
- `DELETE /api/market/:id` — cancel your own listing.

## Important

The API is a backend foundation, not yet connected to every client action. The existing browser build remains playable with local saves. Do not treat local-only listings as real trades until the client is configured with the deployed Worker URL and Telegram Mini App authentication.