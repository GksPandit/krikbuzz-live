export function loadEnv(e = process.env) {
  if (!e.MONGODB_URI) throw new Error('MONGODB_URI is required');
  if (!e.JWT_SECRET || e.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be 32+ characters');
  return { uri: e.MONGODB_URI, secret: e.JWT_SECRET, origin: e.CLIENT_ORIGIN ?? 'http://localhost:5173', port: e.PORT ?? 4000,
    geminiKey: e.GEMINI_API_KEY, geminiModel: e.GEMINI_MODEL || undefined, chatMax: Number(e.CHAT_RATE_MAX) || 5,
    geminiTimeoutMs: Math.min(60000, Math.max(1000, Number(e.GEMINI_TIMEOUT_MS) || 15000)),
    geminiThinking: e.GEMINI_THINKING ?? 'minimal',
    aiCommentary: e.AI_COMMENTARY !== 'off', askMax: Number(e.AI_ASK_RATE_MAX) || 5,
    cricketKey: e.CRICKET_API_KEY?.trim() || undefined, cricketBase: e.CRICKET_API_BASE_URL || undefined, cricketPages: Math.min(4, Math.max(1, Number(e.CRICKET_MATCH_PAGES) || 2)), cricketSeries: (e.CRICKET_SERIES_IDS ?? '').split(',').map(x => x.trim()).filter(x => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 5),
    cricketBudget: Number(e.CRICKET_DAILY_BUDGET) || 90 };
}
