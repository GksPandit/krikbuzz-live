import { isGrounded } from './facts.js';

const SYSTEM = `You are a cricket commentator. The user turn is JSON describing ONE delivery.
Write one lively commentary line of at most 25 words using only those facts. Do not add names, numbers,
statistics, scores or events that are not in the JSON. Reply with the line only.`;

function validLine(text, f) {
  if (text.length < 5 || text.length > 200 || /\n/.test(text)) return false;
  if (!f.wicket && /\b(wicket|bowled|caught|lbw|dismissed|stumped|run out|out)\b/i.test(text)) return false;
  if (f.batterRuns !== 4 && /\bfour\b/i.test(text)) return false;
  if (f.batterRuns !== 6 && /\bsix\b/i.test(text)) return false;
  return isGrounded(text, f);
}

// Fire and forget: the live ball is already saved and broadcast before this runs.
export function createCommentator({ store, emit, gemini, watchers, enabled = true, inFlightMax = 3, logger = console }) {
  let inFlight = 0, pausedUntil = 0;
  const on = enabled && gemini.enabled;
  logger.info(`[ai] commentary ${on ? 'on' : 'off (needs GEMINI_API_KEY and AI_COMMENTARY not "off")'}`);
  return {
    async generate(ball) {
      if (!on || inFlight >= inFlightMax || Date.now() < pausedUntil || !watchers(ball.matchId)) return;
      inFlight++;
      try {
        const facts = { over: ball.over, ballInOver: ball.ball, bowler: ball.bowler, batter: ball.striker, runs: ball.runs,
          batterRuns: ball.batterRuns, extra: ball.extra, wicket: ball.wicket, scoreAfterBall: ball.score };
        const text = (await gemini.generate({ system: SYSTEM, user: JSON.stringify(facts), maxOutputTokens: 80 })).replace(/\s+/g, ' ');
        if (!validLine(text, facts)) return logger.warn(`[ai] commentary rejected for ball ${ball.seq}: not grounded in the ball data`);
        await store.setCommentary(ball.matchId, ball.seq, text);
        emit(ball.matchId, { type: 'commentary', seq: ball.seq, text });
      } catch (e) {
        const pause = e.status === 429 ? 60000 : 20000; // back off so a failing AI does not pile up requests
        pausedUntil = Date.now() + pause;
        logger.warn(`[ai] commentary ${gemini.describe(e)}; paused ${pause / 1000}s`);
      } finally { inFlight--; }
    },
  };
}
