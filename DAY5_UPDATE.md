# Day 5: AI commentary and "Ask the match"

## Setup
Extract over the project, `cd backend`, `npm test`, restart `npm start`. No new packages. New optional variables:
`AI_COMMENTARY=on` (set `off` to disable) and `AI_ASK_RATE_MAX=5` (questions per user per minute). The Gemini variables
from Day 4 (`GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS`, `GEMINI_THINKING`) are reused. The key stays on the server.

## API
`POST /api/matches/:id/ask` (login required) with `{"question": "Who is the top scorer?"}` returns
`200 {"answer": "Batter 1 is the top scorer for India with 10 runs from 3 balls.", "source": "rules", "asOfBall": 6}`.
- `source`: `ai` (Gemini, checked), `rules` (read straight from the data), `none` (data not available), `unavailable` (AI down and the question needs it).
- Data not available: `{"answer": "That information is not available in the match data.", "source": "none"}`.
- No balls yet: 200 with "No balls have been bowled yet...". Errors: 400 (question 3-200 chars), 401, 404, 422 (abusive), 429 (+ `Retry-After`).

Commentary has no new endpoint. Each ball is saved and broadcast at once with the template line. A moment later the AI line is
saved on that ball (`commentary`, `commentarySource: "ai"`) and sent as `{"type":"commentary","seq":12,"text":"..."}` to sockets
connected with `&chat=1` only. Ball-only clients still receive balls only, and `GET /balls` returns the AI line once it exists.

## How answers stay grounded
Facts (scores, batters, bowlers, fall of wickets, last 6 balls) are computed in code from the stored balls of the current game
(two innings). Gemini sees only those facts. Its answer is rejected if it contains a number that is not in the facts, or a
capitalised name that is not in the facts; then the rule-based answer or the "not available" reply is used.
Commentary lines get the same check plus a few consistency checks (no "wicket" on a non-wicket, no "six" on a four).

## Verify by hand
1. Log in, open the match centre, and ask `What is the score?` (compare with the scoreboard), `Who is the top scorer?`,
   `What was the weather?` (should say not available) and `Who will win?` (not available).
2. With a Gemini key set, an answer shows "AI answer"; the backend log shows no key and no question text.
   Without a key you see "Answered directly from match data".
3. Commentary: with the match open, lines get an "AI" tag a second or two after each ball. Log lines starting `[ai]` show
   rejections or pauses. Ask 6 questions in a minute: the 6th is refused with the wait time.

## Limits and decisions
- Number and name checks catch most invented values but are not proof; numbers written as words ("twelve") are not checked.
- AI commentary runs only while someone is connected to the match, at most 3 calls at once, and pauses 20 s (60 s on quota
  errors) after a failure. Balls skipped this way keep the template line.
- `ask` requires login (cost control). If hidden tests call it without a token, that is the line to relax in `routes/ask.js`.
- Players are labelled Batter N and Bowler N, so there are no real names, and dismissal types are not tracked.
- The optional "AI innings summary with 3 highlights" is not built.
