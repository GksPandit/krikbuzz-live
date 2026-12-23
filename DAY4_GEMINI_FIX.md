# Gemini moderation fix

## Cause
`gemini-2.5-flash` is deprecated (Google now routes it to `gemini-3.5-flash-lite`), and Gemini 3.x thinks by default,
which is slow for a yes/no check. The old 3 s timeout fired first. Changes: default model `gemini-3.5-flash-lite`,
thinking `minimal`, `temperature` removed (Gemini 3 advises against it), timeout now `GEMINI_TIMEOUT_MS` (default 15000).
The endpoint (`v1beta ... :generateContent`, key in the `x-goog-api-key` header) was checked against Google's docs.

## Do this
1. Extract the ZIP over the project.
2. In `backend/.env` **change the model line**, because the old example value is still there:
   `GEMINI_MODEL=gemini-3.5-flash-lite` (and optionally `GEMINI_TIMEOUT_MS=15000`, `GEMINI_THINKING=minimal`).
3. `cd backend`, run `npm test`, then restart `npm start`.

## Verify that Gemini is really answering
1. The start-up log says `[moderation] Gemini enabled: model=gemini-3.5-flash-lite timeout=15000ms ...`.
   If it says `GEMINI_API_KEY not set`, `.env` is not being read.
2. Run `node --env-file=.env scripts/check-gemini.js`. Good output: `OK <ms> allowed=true` for the cricket line and
   `OK <ms> allowed=false reason=...` for the abusive one. A failure prints a hint (for example 404: check GEMINI_MODEL).
3. In the chat send `I hope you die`. The basic filter lets it through, so if Gemini is working you get the 422 warning
   and the log shows `gemini ok ... allowed=false`. If it is posted instead, the log shows why Gemini was skipped.
Log lines never contain the key or the message text.

## Notes
A slow Gemini now delays the sender's message by up to the timeout (15 s) before the basic filter decides. Lower
`GEMINI_TIMEOUT_MS` if that feels long. I could not call Gemini from here, so the live call is covered by tests only.
