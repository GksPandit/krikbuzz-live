# Architecture
Implemented: auth, roles, User model, React auth shell. Everything else is planned.
```mermaid
flowchart LR
  UI[React] -->|REST + JWT| API[Express] --> DB[(MongoDB)]
  Sim[Simulator - planned] --> DB
  Sim -.-> WS[WebSocket hub - planned] -.-> UI
  API -.planned.-> AI[Gemini]
```
REST: route → validator → auth → controller → model.

## Collections
- users (built): name, email (unique), passwordHash, role
- matches: teams, status, innings, score, currentOver
- ballevents: matchId, seq, innings, over, ball, runs, extra, wicket, striker, nonStriker, bowler, ts, commentary. Unique (matchId, seq)
- predictions: userId, matchId, innings, over, bucket, points. Unique (userId, matchId, innings, over)
- chatmessages: matchId, userId, text, createdAt. Index (matchId, createdAt)

## Planned designs
- Feed: validate, persist, broadcast.
- Replay: subscribe and buffer, read balls after `since`, send, flush the buffer skipping sent seq.
- Locking: server match state decides; the unique index stops duplicates.
- AI: compute stats in code, give only those to the model, refuse otherwise; commentary async.
- Scale: one instance runs the simulator; Redis pub/sub for more hubs.

## Trade-offs
- Token in localStorage: simple with split hosting, but readable by injected scripts.
- Role read from DB per request: one extra query, immediate revocation.
- No login rate limit yet.
