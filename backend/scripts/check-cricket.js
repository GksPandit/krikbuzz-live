// Usage (from backend): node --env-file=.env scripts/check-cricket.js ["search text"]   (never prints the key)
import { createCricketApi, normalizeMatch } from '../src/services/cricketApi.js';

const api = createCricketApi({ apiKey: process.env.CRICKET_API_KEY?.trim(), baseUrl: process.env.CRICKET_API_BASE_URL || undefined,
  matchPages: Number(process.env.CRICKET_MATCH_PAGES) || 2 });
if (!api.configured) { console.error('CRICKET_API_KEY is not set. Put it in backend/.env (not frontend/.env) and run this from the backend folder.'); process.exit(1); }
try {
  const r = await api.allMatches();
  const all = (r.data ?? []).map(normalizeMatch), count = s => all.filter(x => x.state === s).length;
  console.log(`OK: ${all.length} matches from the provider (live ${count('live')}, upcoming ${count('upcoming')}, completed ${count('completed')}, stale ${count('stale')})${r.partial ? ' [some pages failed]' : ''}`);
  console.log(`Pages of the match list read: ${r.pagesRead} (up to ${r.pagesRead * 25} rows). Rows reported by the provider for its lists: ${r.totalRows ?? 'unknown'}.`);
  const term = process.argv[2]?.toLowerCase();
  if (process.argv.includes('--series')) { // find series ids to put in CRICKET_SERIES_IDS
    const sr = await api.seriesSearch(process.argv[2] ?? '');
    const found = (sr.data ?? []).filter(s => !term || s.name.toLowerCase().includes(term));
    console.log(found.length ? `Series containing "${term ?? ''}":` : `No series containing "${term ?? ''}" was found.`);
    for (const s of found) console.log(`- ${s.id} | ${s.name} | ${s.startDate ?? '?'} to ${s.endDate ?? '?'}`);
  }
  if (term) {
    const hits = all.filter(x => `${x.name} ${x.teams.map(t => t.name).join(' ')}`.toLowerCase().includes(term));
    console.log(hits.length ? `Matches containing "${term}":` : `No match containing "${term}" is in the provider's current lists.`);
    for (const x of hits) console.log(`- ${x.name} | ${x.state} | ${x.status ?? ''} | ${x.dateTimeGMT ?? x.date}`);
  }
} catch (e) { console.error(`FAILED (${e.code}): ${e.message}`); process.exit(1); }
