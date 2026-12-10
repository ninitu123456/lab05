# #JusticeForHimassTanVuu — Evidence Dashboard (UIT S3T Lab 5)

Real-time & agentic web lab: React 19 + Vite 8, Express 5 + Mongoose 8, MongoDB Change Streams,
Pusher Channels, Firebase Auth (modular SDK), W3C WebMCP tools.

## Live deployment
- Frontend (Vercel): https://lab05-pi.vercel.app
- Backend API (Railway): https://lab05-production.up.railway.app/api/health
- Database: MongoDB Atlas M0 (replica set → Change Streams)

> Evidence clips and telemetry are **synthetic demo data** for a lab exercise. The case timeline cites published news sources.

## Run locally
```bash
npm install && cd server && npm install && cd ..
cp .env.example .env                  # fill VITE_* keys
cp server/.env.example server/.env    # fill server keys; local MongoDB must run as replica set rs0
cd server && npm run seed && npm run dev   # terminal 1 → http://localhost:5000
npm run dev                                # terminal 2 → http://localhost:5173
```
Keep `VITE_API_BASE_URL` empty in the local `.env`: the dev server then proxies `/api` to `API_PROXY_TARGET`.
Pointing it at the Railway URL makes every API call from `localhost:5173` fail on the production CORS allowlist.

## Docs
- Task breakdown: `TASK_DECOMPOSITION.md`
- AI failure log: `AI_FAILURE_AUDIT.md`
- Engineering rules: `project-rules.md`
- Verification reports: `docs/verification/` (one per exercise / homework, e.g. `hw1-telemetry-reels.md`, `hw2-webmcp.md`, `hw3-deploy.md`)
- Evidence index for reviewers: [`evidence/README.md`](evidence/README.md): every screenshot by part, with the command that regenerates it
- Regenerate all evidence: `npm run verify:evidence` (`npm run verify:evidence -- --local` skips the production checks)