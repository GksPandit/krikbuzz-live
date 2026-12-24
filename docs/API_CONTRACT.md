# API contract
Transcribed from a low-resolution screenshot: verify against the original.

| Endpoint | Request | Response | Status |
|---|---|---|---|
| GET /api/health | | {"status":"ok"} | built |
| POST /api/auth/signup | {email,password,name} | {token,user} | built |
| POST /api/auth/login | {email,password} | {token,user} | built |
| GET /api/matches | | | built |
| GET /api/matches/:id/balls?since=seq | | {balls:[...]} with seq | built |
| WS /ws?matchId=:id&since=seq | | JSON, type "ball", increasing integer seq | built |
| POST /api/matches/:id/predictions | {innings,over,bucket}: 0-5, 6-10, 11+ | | planned |
| GET /api/matches/:id/leaderboard | | | planned |
| POST /api/matches/:id/chat | {text} | abuse: 422 | planned |
| POST /api/matches/:id/ask | {question} | {answer} | planned |
| POST /api/matches/:id/simulate | admin only | | built |

Bearer token auth. Roles: fan, admin. Added by us: GET /api/auth/me, GET /api/admin/me (admin only).

## Day 2 (built)
GET /api/matches, GET /api/matches/:id/balls, WS /ws and POST /api/matches/:id/simulate.
The original gives no simulate body or match-creation endpoint. Our assumption: simulate takes
{action:"start"|"stop", teams:[a,b]}, both optional; an unknown id with teams creates the match.
/api/matches returns {matches:[{id,teams,status,innings,score,lastSeq}]} (our shape).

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

## Built since Day 2 (our additions; the required contract above is unchanged)
- `POST /api/matches/:id/predictions`, `GET .../predictions/me`, `GET .../leaderboard` -> `{leaderboard:[{rank,username,points,correct,total}]}`
- `POST/GET /api/matches/:id/chat` (429 rate limit, 422 moderation, 409 repeat, 403 muted); admin: `DELETE .../chat/:messageId`, `POST .../chat/mute`
- `POST /api/matches/:id/ask` -> `{answer, source, asOfBall}`
- `GET /api/matches/:id/scorecard` -> innings with batting, bowling, fall of wickets, partnerships and result
- `GET /api/cricket/status|matches|matches/:id|series|teams|players?search=|players/:id` (`matches/:id` adds `providerScorecard` for provider matches) (public, cached, 120 requests/min per IP).
  `matches` accepts `state`, `team`, `series`, `date` and always returns `{matches, provider}` so simulator matches survive a provider outage.
- WebSocket extras with `&chat=1`: `chat`, `chat_deleted`, `chat_muted`, `commentary`.
