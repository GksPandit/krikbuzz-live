# Architecture
```mermaid
flowchart LR
  UI[React app] -->|REST + JWT| API[Express]
  UI <-->|WebSocket /ws| Hub[WS hub]
  API --> DB[(MongoDB)]
  Eng[Engine: simulator] -->|1 save| DB
  Eng -->|2 broadcast| Hub
  Eng -.->|async, never blocks| AI[Gemini: commentary, Q and A, moderation]
  API -->|cached, budgeted| Prov[CricketData.org]
```
Layers: route -> validator -> auth -> controller/service -> model. Services: `engine` (simulator), `score` (ball maths),
`hub` (WebSocket), `predictions`, `moderation`, `gemini`, `commentary`, `qa`, `facts`, `scorecard`, `cricketApi`.

## Live ball flow
The engine takes a 10 s database lease on the match (one simulator per match), builds the next ball from the previous one,
**saves it** (unique index on matchId + seq), then broadcasts it once-serialised to every socket. Predictions are scored and
AI commentary is requested afterwards, without awaiting them.

## Reconnect and replay
A client connects with `since=<last seq>`. The server subscribes it first and buffers new balls, reads saved balls after `since`,
sends them, then flushes the buffer skipping anything already sent. The client ignores old seq and reconnects on a gap or 10 s of silence.
Chat and commentary events go only to sockets that connect with `&chat=1`; plain clients receive balls only.

## Data
Collections: `users`, `matches` (teams, status, lease, scorecard), `ballevents` (unique matchId+seq, index matchId+innings),
`predictions` (unique user+match+innings+over), `chatmessages` (soft delete).
Scorecards and AI facts are computed from `ballevents` for the current game (two innings), so reads stay small.

## Grounded AI
Code computes facts; Gemini sees only those. Answers and commentary are rejected if they contain a number or name that is not in the
facts. Fallbacks: rule-based answers, template commentary, a basic chat filter.

## Real-world data
`cricketApi` calls CricketData.org with the key in the query string server-side only, caches by endpoint (match lists 10-30 min,
player info 7 days), shares in-flight requests, keeps a daily hit budget (default 90 of the free 100), backs off after HTTP 429, and serves
saved data (marked stale) when the provider fails. The browser only talks to `/api/cricket/*`.

## Trade-offs and limits
JWT in localStorage (simple, readable by injected scripts). One server instance: broadcast, rate limits and the provider cache are in memory
(Redis would fix this). No login rate limit yet. Provider cache is lost on restart.
