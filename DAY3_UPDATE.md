# Day 3 update

## What changed
- Predictions: `POST /api/matches/:id/predictions` with `{innings, over, bucket}` (`0-5`, `6-10`, `11+`), login required.
  Only the next over, which has not started, is open (over numbers start at 0). One prediction per fan per over,
  enforced by a unique database index. Scoring runs after the over ends: 10 points for the right bucket, 3 for a
  neighbouring bucket (the 3 is unverified, see `ADJACENT_POINTS`). Each prediction is scored once, so re-processing adds nothing.
- Also added by us: `GET /api/matches/:id/predictions/me` and `GET /api/matches/:id/leaderboard` returning
  `{leaderboard:[{rank, username, points, correct, total}]}`. Equal points share a rank.
- Branding: new logo in the navbar (`Logo.jsx`) and `public/favicon.svg`.
- Not changed: login, admin, engine, WebSocket and replay behaviour.

## Winner prediction
The original problem statement asks for over run-bucket predictions, and its tests use that contract, so
"predict the winner" is not built. It also cannot work for the always-live looping `demo` match.

## Install
Extract over the project, then `cd backend && npm install && npm test`, and `cd frontend && npm run build`.
Restart the backend (new database index and routes).

## Test by hand
1. Log in as a fan, open the match centre, pick a bucket for the offered over, and see "Your pick".
2. Reload: the pick stays and the buttons stay hidden (no second prediction).
3. After that over ends, the leaderboard shows points within 10 seconds.
4. In another browser, log in as a second fan and predict too; the board ranks both.
