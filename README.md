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

## Docs
- Task breakdown: `TASK_DECOMPOSITION.md`
- AI failure log: `AI_FAILURE_AUDIT.md`
- Engineering rules: `project-rules.md`
- Verification reports: `docs/verification/` · screenshots: `evidence/`