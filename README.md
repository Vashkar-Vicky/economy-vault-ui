# economy-vault-ui

A small live console for the **coinkeep** game-economy backend. Set a player ID,
credit/spend/claim, and watch the wallet update in real time. Built to make the
backend's **exactly-once** behavior visible — replayed requests are tagged in the
activity log.

- **Stack:** Vite + vanilla JS (no framework, no runtime deps)
- **Talks to:** the coinkeep API over CORS, at `VITE_API_BASE_URL`
- **Real-time:** polls `GET /v1/wallets/{playerId}` every ~1.5s + refreshes after each action

## Configure

The API base URL comes from an env var (no trailing slash):

```bash
cp .env.example .env       # then edit VITE_API_BASE_URL
# VITE_API_BASE_URL=http://localhost:8088
```

On a host (Vercel/Netlify/Railway/etc.) set `VITE_API_BASE_URL` as a build env var
to your deployed backend URL. The backend must allow this site's origin via its
`ECONOMY_CORS_ORIGINS` setting.

## Run

```bash
npm install
npm run dev        # dev server on http://localhost:5173
npm run build      # production build -> dist/
npm run preview    # serve the built dist/ locally
```

## Using it

1. Make sure the backend is running and reachable at `VITE_API_BASE_URL`.
2. Enter a Player ID and click **Load**.
3. **Credit** to earn coins, **Purchase** to spend, **Claim** a reward (once per player).
4. Each credit/purchase shows its `Idempotency-Key`. Tick **reuse key** and submit
   twice — the second response is tagged **replay** and the balance does not change.
   That is the exactly-once guarantee, visible.

## Notes

- The backend is the authoritative economy; this UI only sends intents and renders
  what the server returns.
- The demo backend has **no authentication** — anyone with the link can mutate
  wallets. Fine for a demo; not for production.
