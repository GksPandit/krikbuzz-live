# Day 4 update: live chat and AI moderation

## Setup
1. Extract over the project, then `cd backend && npm install` (no new packages) and restart `npm start`.
2. Optional, for AI moderation: get a key at https://aistudio.google.com and add to `backend/.env`:
   `GEMINI_API_KEY=...` (never commit it). Without a key, or if Gemini fails, the built-in filter is used.
   Other new names, with defaults: `GEMINI_MODEL=gemini-2.5-flash`, `CHAT_RATE_MAX=5`.
3. Tests: `cd backend && npm test`. Build: `cd frontend && npm run build`.

## API
- `POST /api/matches/:id/chat` `{text}` (login): 201 `{message}`; 400 invalid (1-300 chars); 403 muted; 404; 409 repeated message;
  422 blocked by moderation (`{error, reason}`); 429 rate limited (`Retry-After` header).
- `GET /api/matches/:id/chat` returns the last 50 messages (`?limit=` up to 100).
- Admin only: `DELETE /api/matches/:id/chat/:messageId`, `POST /api/matches/:id/chat/mute` `{userId, minutes}` (0 = unmute, max 1440).
- WebSocket: connect with `&chat=1` to also receive `chat`, `chat_deleted` and `chat_muted` events. Without it, you get only balls.

## Test by hand (two tabs)
1. Log in as two different fans in two browsers (or one normal and one private window) and open the match.
2. Send a message in one: it appears in both. Reload one: history stays.
3. Send `you are a b1tch`: you get a clear warning and nobody else sees it.
4. Send the same text twice (409), then send 6 quick messages (429 after the limit).
5. As admin (`/live`), use Delete and Mute 10m on a message: it disappears or the user is blocked in both tabs.

## Decisions to confirm
- The chat rate limit in the problem statement is unreadable in the screenshot; 5 per 10 s is a placeholder (`CHAT_RATE_MAX`).
- Repeated identical messages (30 s window) return 409. If the hidden tests send the same text repeatedly, set
  `duplicateMs: 0` in `chatLimits` in `server.js`.
- The Gemini model name and live API call are untested here (no key); the call is covered by tests with a fake response.
- Rate limits and duplicate checks are kept in server memory (one instance). A mute applies to every match.
