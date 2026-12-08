# Deploying SeatSmart (no database)

SeatSmart saves everything to one JSON file, so it must run on a host with a **persistent disk**.

## Option A: Run on any PC / VPS (simplest)

```bash
npm install
npm run build
npm start          # http://localhost:3000
```

Data is stored in `data/seatsmart.json`. Back it up by copying that file.
Use `DATA_FILE=/var/lib/seatsmart/data.json` in `.env` to store it elsewhere.

## Option B: Docker / Railway / Render / Fly.io

Mount a persistent volume and point `DATA_FILE` at it, e.g. `DATA_FILE=/data/seatsmart.json`
with the volume mounted at `/data`. Build command `npm run build`, start command `npm start`.

## Option C: Vercel (demo only)

Vercel's filesystem is read-only except the temporary `/tmp` folder. The app detects Vercel and
writes there automatically, but **data can reset on cold starts or redeploys**. Fine for a demo:
click **Load Demo Campus Data** after each reset (or the first visit). Do not use it for real exam data.

## After deploying

1. Open `/admin`, click **Load Demo Campus Data**, then look up `CS2026-001` / `Aarav Sharma` on `/student`.
2. Set `READ_ONLY_MODE=true` once your data is loaded (the app has no login).
3. Smoke test (replaces data with the demo set; do not run on real data):
   ```bash
   npx tsx scripts/smoke-test.ts https://your-app-url
   ```
4. `GET /api/health?storage=1` confirms the data file is readable.

## Pre-submission checklist

- [ ] `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` pass
- [ ] `.env` and `data/` are not committed
- [ ] Live link works in an incognito window
- [ ] README live link and screenshots filled in
