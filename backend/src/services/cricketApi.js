// Configurable client for the CricketData.org (CricAPI) v1 REST API, verified against its published OpenAPI spec.
// Never invents data: anything missing stays null, and failures surface as ProviderError.
export class ProviderError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const HOUR = 3600e3;
const TTL = { currentMatches: 10 * 60e3, matches: 60 * 60e3, series_info: 30 * 60e3, series: 12 * HOUR, match_info: 5 * 60e3, match_scorecard: 5 * 60e3, players: 24 * HOUR, players_info: 168 * HOUR };
const https = u => (typeof u === 'string' && /^https:\/\//.test(u) ? u : null);

export function normalizeMatch(m) {
  let state = m.matchEnded === true ? 'completed' : m.matchStarted === true ? 'live' : m.matchStarted === false ? 'upcoming' : null;
  const inferred = state === null;
  if (inferred) state = /\b(won|draw|tied|no result|abandoned)\b/i.test(m.status ?? '') ? 'completed' : Date.parse(m.dateTimeGMT ?? '') > Date.now() ? 'upcoming' : 'live';
  const notStarted = /^match starts|not started/i.test(m.status ?? '');
  const ageH = (Date.now() - Date.parse(m.dateTimeGMT ?? '')) / 3600e3; // positive = in the past
  // The provider's own status text wins over its flags. A past match that never started is stale, not live or upcoming.
  if (notStarted && state === 'live' && ageH > 6) state = 'stale';
  else if (notStarted && state === 'live') state = 'upcoming';
  else if (state === 'upcoming' && ageH > 24) state = 'stale';
  // A toss has been decided, so play is starting or under way even if the provider has not flipped its flag.
  const tossDone = /\b(?:opt(?:ed)? to (?:bat|bowl|field)|elected to (?:bat|bowl|field)|won the toss)\b/i.test(m.status ?? '');
  const tossLive = state === 'upcoming' && tossDone;
  if (tossLive) state = 'live';
  const info = new Map((m.teamInfo ?? []).map(t => [t.name, t]));
  return { id: m.id, source: 'provider', name: m.name ?? null, format: m.matchType ?? null, status: m.status ?? null, state,
    ...((inferred || tossLive) && { stateInferred: true }), venue: m.venue ?? null, date: m.date ?? null, dateTimeGMT: m.dateTimeGMT ?? null,
    teams: (m.teams ?? []).map(n => ({ name: n, shortname: info.get(n)?.shortname ?? null, img: https(info.get(n)?.img) })),
    score: (m.score ?? []).map(s => ({ inning: s.inning ?? null, runs: s.r ?? null, wickets: s.w ?? null, overs: s.o ?? null })),
    seriesId: m.series_id ?? null, fantasyEnabled: m.fantasyEnabled ?? null };
}

const num = v => { const n = Number(v); return v !== null && v !== '' && Number.isFinite(n) ? n : null; };
// ASSUMED shape: the published spec only says the scorecard "structure varies". Rows that do not match are dropped,
// and an unrecognised response returns null rather than guessed numbers.
export function normalizeScorecard(data) {
  const innings = (Array.isArray(data?.scorecard) ? data.scorecard : []).map(c => ({
    name: c.inning ?? null,
    batting: (c.batting ?? []).map(b => ({ name: b.batsman?.name ?? null, dismissal: b['dismissal-text'] ?? null, runs: num(b.r), balls: num(b.b), fours: num(b['4s']), sixes: num(b['6s']), strikeRate: num(b.sr) }))
      .filter(b => b.name && b.runs !== null),
    bowling: (c.bowling ?? []).map(b => ({ name: b.bowler?.name ?? null, overs: num(b.o), maidens: num(b.m), runs: num(b.r), wickets: num(b.w), economy: num(b.eco) }))
      .filter(b => b.name && b.runs !== null),
  })).filter(i => i.batting.length || i.bowling.length);
  return innings.length ? innings : null;
}

export function normalizePlayer(p) {
  const stats = Array.isArray(p.stats)
    ? p.stats.filter(s => s && s.stat != null && s.value != null).map(s => ({ category: s.fn ?? null, format: s.matchtype ?? null, name: String(s.stat), value: String(s.value) }))
    : [];
  return { id: p.id, name: p.name, country: p.country ?? null, role: p.role ?? null, battingStyle: p.battingStyle ?? null,
    bowlingStyle: p.bowlingStyle ?? null, dateOfBirth: p.dateOfBirth ?? null, placeOfBirth: p.placeOfBirth ?? null,
    image: https(p.playerImg), stats, unavailable: ['recentPerformances', 'playingXI'] };
}

export function createCricketApi({ apiKey, baseUrl = 'https://api.cricapi.com/v1', dailyBudget = 90, matchPages = 2, seriesIds = [], timeoutMs = 10000, fetchFn = fetch, now = Date.now }) {
  const cache = new Map(), inflight = new Map();
  let day = '', used = 0, cooldownUntil = 0;
  const roll = () => { const d = new Date(now()).toISOString().slice(0, 10); if (d !== day) { day = d; used = 0; } };

  async function fetchFresh(path, params) {
    let res;
    try { res = await fetchFn(`${baseUrl}/${path}?${new URLSearchParams({ apikey: apiKey, ...params })}`, { signal: AbortSignal.timeout(timeoutMs) }); }
    catch (e) { throw new ProviderError('provider_error', e.name === 'TimeoutError' ? 'The data provider timed out' : 'Could not reach the data provider'); }
    if (res.status === 429) { cooldownUntil = now() + 60000; throw new ProviderError('rate_limited', 'The data provider is rate limiting us. Try again shortly'); }
    let body;
    try { body = await res.json(); } catch { throw new ProviderError('provider_error', 'The data provider sent an unreadable response'); }
    if (!res.ok || body.status !== 'success') {
      const reason = String(body.reason ?? `HTTP ${res.status}`).split(apiKey).join('[redacted]').slice(0, 120);
      if (/limit|hits/i.test(reason)) { used = dailyBudget; throw new ProviderError('budget_exhausted', 'The provider daily limit has been reached'); }
      throw new ProviderError('provider_error', `The data provider reported: ${reason}`);
    }
    if (Number.isFinite(body.info?.hitsToday)) used = Math.max(used, body.info.hitsToday);
    return { data: body.data, usage: { hitsToday: body.info?.hitsToday ?? null, hitsLimit: body.info?.hitsLimit ?? null, totalRows: body.info?.totalRows ?? null }, fetchedAt: new Date(now()).toISOString() };
  }

  async function call(path, params = {}) {
    if (!apiKey) throw new ProviderError('not_configured', 'Live cricket data is not configured (CRICKET_API_KEY is missing)');
    const key = `${path}?${new URLSearchParams(params)}`, hit = cache.get(key);
    if (hit && hit.expires > now()) return { ...hit.value, cached: true, stale: false };
    if (inflight.has(key)) return inflight.get(key); // one provider hit for many simultaneous fans
    roll();
    const run = (async () => {
      try {
        if (used >= dailyBudget) throw new ProviderError('budget_exhausted', 'The daily data budget is used up');
        if (now() < cooldownUntil) throw new ProviderError('rate_limited', 'The data provider is rate limiting us. Try again shortly');
        used++;
        const value = await fetchFresh(path, params);
        const done = !Array.isArray(value.data) && value.data?.matchEnded === true;
        cache.set(key, { value, expires: now() + (done ? 24 * HOUR : TTL[path]) });
        if (cache.size > 500) cache.delete(cache.keys().next().value);
        return { ...value, cached: false, stale: false };
      } catch (e) {
        if (hit) return { ...hit.value, cached: true, stale: true, staleReason: e.code }; // serve saved data rather than nothing
        throw e;
      }
    })().finally(() => inflight.delete(key));
    inflight.set(key, run);
    return run;
  }
  return {
    configured: !!apiKey,
    usage: () => { roll(); return { used, budget: dailyBudget }; },
    // live list + the first pages of the match list, merged (the live list wins on duplicates)
    async allMatches() {
      const calls = [call('currentMatches', { offset: 0 }), ...Array.from({ length: matchPages }, (_, i) => call('matches', { offset: i * 25 })),
        ...seriesIds.map(id => call('series_info', { id }))]; // tracked series add their own fixtures
      const results = await Promise.allSettled(calls), ok = results.filter(r => r.status === 'fulfilled').map(r => r.value);
      if (!ok.length) throw results[0].reason;
      const byId = new Map();
      for (const r of ok) {
        const list = Array.isArray(r.data) ? r.data : (r.data?.matchList ?? []);
        for (const m of list) if (!byId.has(m.id)) byId.set(m.id, Array.isArray(r.data) ? m : { ...m, series_id: m.series_id ?? r.data?.info?.id ?? null });
      }
      const first = results[1]?.status === 'fulfilled' ? results[1].value.usage.totalRows : null;
      return { data: [...byId.values()], totalRows: first, pagesRead: matchPages, cached: ok.every(r => r.cached), stale: ok.some(r => r.stale), partial: ok.length < calls.length, fetchedAt: ok[0].fetchedAt };
    },
    seriesSearch: term => call('series', { offset: 0, search: term }),
    currentMatches: () => call('currentMatches', { offset: 0 }),
    matches: () => call('matches', { offset: 0 }),
    matchScorecard: id => call('match_scorecard', { id }),
    matchInfo: id => call('match_info', { id }),
    series: () => call('series', { offset: 0 }),
    players: search => call('players', { offset: 0, search }),
    player: id => call('players_info', { id }),
  };
}
