# Audit and feature completion report

Rule used: "Verified" means an automated test or a run in this environment; "Not verified" means it was never run end to end.
Everything below ran against an in-memory store, not a real MongoDB. Not run anywhere: a deployed server, a real Gemini key, the real cricket provider.

## Part 1: assignment requirements (as built, Days 1-5)
| Item | Evidence | Gaps |
|---|---|---|
| M1 auth and roles | Tests: signup/login, bcrypt hash, no admin via signup, 401/403/200 on admin routes. You logged in as a fan on Atlas (screenshot). | Admin screen after promotion not confirmed by you. No login rate limit. Token in localStorage. |
| M2 live feed, scorecard | Tests: runs, wickets, wides/no-balls not legal, 10.5 -> 11.0 overs, innings change, chase target, unique seq. | No byes, leg byes, free hits. T20 only. |
| M3 realtime, replay | Test with 50 clients plus replay while balls arrive. Audit run today (real Express + hub + engine, ball every 300 ms): 50 clients got every ball, no gaps, worst latency 5 ms; a fan who dropped at ball 10 reconnected and got 11 onwards, in order, no duplicates. | Local and in-memory. Not run on a deployed link or Atlas. One instance only (no Redis bonus). Replay with `since=0` is unbounded. |
| M4 predictions | Tests: lock after the first ball, one per fan per over, scoring, ranking, re-scoring adds nothing. | "3 points for the next bucket" is a blurry guess. Leaderboard refreshes every 10 s (polling). An over is left unscored if the server crashes mid-settle. |
| M5 chat | Tests: auth, validation, two-client delivery, match separation, history, 429, 422, 409, mute and delete broadcast. | Rate limit N unreadable (5 per 10 s is a placeholder). Repeat-message rule may clash with hidden tests. Limits are per process. |
| M6 AI | Tests with fake Gemini: grounded answers accepted, invented ones rejected, fallbacks, non-blocking commentary. | Gemini never called live from here (model and timeout fix need your key check). Optional innings summary not built. |
| M7 UI | Frontend builds. Labels, `role="alert"`/`status` and keyboard-usable forms exist. | No browser test, no mobile device, no screen-reader or automated accessibility audit: **not complete**. |
Also missing for submission: deployment (Vercel, Render, Atlas), public repo with commits across days, deployed 50-client test, confirming the two blurry rules.

## Part 2: platform modules
| Module | Status | Evidence | Limitations |
|---|---|---|---|
| Match centre (live, upcoming, completed, status, date, venue) | Done for simulator; done for provider if key set | Tests for normalisation, filters, states. UI builds. | Simulator has no venue. Tournament name is not on provider match objects (only a series id), so tournament shows as a filter, not on cards. |
| Full scorecard | **Done for simulator/admin matches; provider matches added (assumed format)** | Test: batting (R, B, 4s, 6s, SR), bowling (O, M, R, W, Econ), extras, fall of wickets, partnerships, result text. | Provider matches use `match_scorecard`, whose response shape is not documented ("structure varies"), so the parser follows an **assumed** shape; unrecognised data is dropped and the page says so. It needs fantasy-enabled matches and may use extra credits. No fall of wickets or partnerships for provider matches. |
| Player profiles | Partial, provider only | Test of normalisation with synthetic data. | Fields verified from the provider spec: name, country, role, styles, birth date and place. Image and statistics are shown only if the provider sends them (unverified). Recent performances and playing XI are **not available** and the UI says so. |
| Teams | Done, needs key | Test: teams are collected from the provider's match lists only. | No dedicated team endpoint was found, so a team appears only if it is in the current lists. |
| Schedule and results with filters | Done, needs key | Tests: team, date, series filters, ordering. | The provider's first page (about 25 matches) only. |
| Data integration | Done | Tests: key sent server-side only and never returned, cache, shared requests, 100/day budget, 429 back-off, stale data, error mapping, no-key mode. | Written from CricketData.org's published OpenAPI spec; the `players?search=`, `series` list and `matchStarted/matchEnded` fields are unverified (state is inferred and marked if the flags are missing). Never called live. Cache is in memory. |
| UI and navigation | Done | Build passes; Home, Live, Schedule, Results, Players, match and player pages; existing centre, predictions, leaderboard, Q&A and chat kept. | Not checked in a browser. |

## Data honesty
Real-world matches and players come only from the provider. Simulated matches are always labelled "DEMO · SIMULATED".
Test fixtures use made-up names ("Team Alpha") and are never served by the app.
