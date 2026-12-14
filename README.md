# RE:WEAR

Telegram Mini App about branded fashion, curated resale and restoring pre-loved pieces.

## Live game
- Mini App URL: https://rewear-api.diniabariev.workers.dev/
- API: https://rewear-api.diniabariev.workers.dev/api
- Telegram bot: https://t.me/REWEARS_BOT

## Stack
- HTML/CSS/JavaScript frontend in `index.html`
- Cloudflare Worker API in `worker.js`
- Cloudflare D1 database: `rewear-db`
- Telegram Web App `initData` is validated server-side; never trust a client-supplied Telegram ID.

## Features
- Avatar appearance customization and equipped outfit slots
- Branded clothing and accessories catalog
- Mall, thrift and limited-drop shop selections
- Server-owned wardrobe, repairs, work shifts and player balances
- RE:LIST player resale market, listing cancellation and item-for-item trade offers
- Sell owned pieces to the secondhand store

## Database
For a fresh database, apply `schema.sql`.
For the existing production database, `migration_v2.sql` documents the v2 migration already applied.

## Deploy
The Worker serves the game at its root URL and the API under `/api/*`.
Set `BOT_TOKEN` as a Cloudflare Worker secret and bind D1 as `DB`.
The GitHub Actions workflow validates JavaScript syntax on pushes.
