# API contract
Transcribed from a low-resolution screenshot: verify against the original.

| Endpoint | Request | Response | Status |
|---|---|---|---|
| GET /api/health | | {"status":"ok"} | built |
| POST /api/auth/signup | {email,password,name} | {token,user} | built |
| POST /api/auth/login | {email,password} | {token,user} | built |
| GET /api/matches | | | planned |
| GET /api/matches/:id/balls?since=seq | | {balls:[...]} with seq | planned |
| WS /ws?matchId=:id&since=seq | | JSON, type "ball", increasing integer seq | planned |
| POST /api/matches/:id/predictions | {innings,over,bucket}: 0-5, 6-10, 11+ | | planned |
| GET /api/matches/:id/leaderboard | | | planned |
| POST /api/matches/:id/chat | {text} | abuse: 422 | planned |
| POST /api/matches/:id/ask | {question} | {answer} | planned |
| POST /api/matches/:id/simulate | admin only | | planned |

Bearer token auth. Roles: fan, admin. Added by us: GET /api/auth/me, GET /api/admin/me (admin only).

## Requirements
- M1 auth, roles enforced on server. M2 sequenced stored balls; runs, wickets, overs (legal balls), run rate.
- M3 every fan within 1 s; replay from last seq before live.
- M4 predict next over's run bucket; locked at over start; one per fan per over; live leaderboard.
- M5 per-match chat, rate limit, AI moderation. M6 non-blocking AI commentary; grounded Q&A that refuses the unanswerable.
- M7 mobile UI; loading, empty, error states; accessibility basics.
- Demo match id `demo`, a ball at least every 3 s, looping forever.
- Good to have: Redis pub/sub across 2 instances; AI innings summary.

## Evaluation areas
Auth and roles; feed and data model; realtime (50 clients, within 1 s, replay); predictions; chat; AI; engineering (contract and unit tests, docs, commits, UX); bonus.

## Unreadable or unspecified
- Scoring: 10 for the right bucket; points for the adjacent bucket unclear.
- Chat limit: N messages per 10 s; N and the status code unclear.
- Point values per area; `user` fields; error format; simulate body.
- No required tool names visible.
