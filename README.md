# Krikbuzz Live
Live cricket match centre. Stack: React, Vite, Tailwind, Express, MongoDB, JWT.

## Run (Node 22+)
Backend (needs MongoDB):

    cd backend && npm install && cp .env.example .env   # set JWT_SECRET, 32+ chars
    npm start

Frontend:

    cd frontend && npm install && cp .env.example .env && npm run dev

Tests: `npm test` (in backend).

## Admin account
Sign up in the app first, then in PowerShell, from the `backend` folder:

    node --env-file=.env scripts/make-admin.js you@example.com

Reload the app (or log in again). Admins land on `/admin`; `GET /api/admin/me` returns 403 to fans.

## Environment
Backend: MONGODB_URI, JWT_SECRET, CLIENT_ORIGIN, PORT. Frontend: VITE_API_URL.

## Status (Day 1)
- Auth API and roles: tested with an in-memory user store
- Frontend: not yet tried in a browser
- MongoDB connection: not yet verified
- Day 2 feed, replay, match centre: tested with an in-memory store, not yet on MongoDB or in a browser
- Predictions, chat, AI: not started
- Load test (backend folder, server running): `node scripts/load.js ws://localhost:4000`

## AI usage log
- Day 1: Claude generated the scaffold, auth code, tests and docs.
- Day 2: Claude generated the live engine, WebSocket replay, match UI and tests.
