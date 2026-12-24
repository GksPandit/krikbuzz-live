# Krikbuzz Live

A cricket platform: live ball-by-ball match centre, predictions, leaderboard, fan chat with AI moderation, AI commentary,
"Ask the match", full scorecards, schedule, results and player profiles.
Stack: React, Vite, Tailwind, Express, MongoDB (Mongoose), WebSocket (`ws`), JWT, Gemini, CricketData.org (optional).

## Run (Node 22+, MongoDB or Atlas)
    cd backend && npm install && cp .env.example .env     # set MONGODB_URI and JWT_SECRET (32+ characters)
    npm start
    cd frontend && npm install && cp .env.example .env && npm run dev     # http://localhost:5173
Tests: `cd backend && npm test`. Build: `cd frontend && npm run build`. Admin: sign up, then
`node --env-file=.env scripts/make-admin.js you@example.com` (from `backend`). Check Gemini: `node --env-file=.env scripts/check-gemini.js`.

## Environment (names only, see `backend/.env.example`)
Backend: `MONGODB_URI`, `JWT_SECRET`, `CLIENT_ORIGIN`, `PORT`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS`, `GEMINI_THINKING`,
`CHAT_RATE_MAX`, `AI_COMMENTARY`, `AI_ASK_RATE_MAX`, `CRICKET_API_KEY`, `CRICKET_API_BASE_URL`, `CRICKET_DAILY_BUDGET`, `CRICKET_MATCH_PAGES`, `CRICKET_SERIES_IDS`.
Frontend: `VITE_API_URL`. Keys live only in the backend.

## Real cricket data: get the key and turn it on
1. Sign up free at https://cricketdata.org (CricAPI), open your dashboard and copy the **API key** (a GUID like `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`). The free plan allows 100 requests per day.
2. Put it in **`backend/.env`** (not `frontend/.env`, and not `.env.example`): `CRICKET_API_KEY=your-key`, no quotes or spaces.
3. Restart the backend from the `backend` folder. The start-up log must say `[cricket] provider key loaded`.
4. Check it: `node --env-file=.env scripts/check-cricket.js` prints how many current matches the provider returned.
Never commit the key. The browser never sees it; it only calls this app's `/api/cricket/*`.

## Two kinds of matches
- **Simulator** (`demo`, plus admin-created matches): ball events generated and stored by our backend. They are labelled
  "DEMO · SIMULATED" and power the realtime feed, predictions, chat and AI features. Admin start/stop controls are the scoring fallback.
- **Provider** matches: real fixtures, scores and players from CricketData.org, only if `CRICKET_API_KEY` is set. Read-only.
  Without a key the app works and says real-world data is unavailable. Nothing real is ever made up.

## Status
Evidence for each item is in `PLATFORM_REPORT.md`. In short: all backend tests pass and the frontend builds, but nothing has been run
against a deployed server, a real Gemini key, or the live cricket provider yet, and no deployment has been done.

## AI usage log
Claude generated the scaffold, features, tests and docs across Days 1-5 and the platform upgrade. Review and understand every
file before you submit it.
