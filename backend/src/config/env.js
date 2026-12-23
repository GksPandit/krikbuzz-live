export function loadEnv(e = process.env) {
  if (!e.MONGODB_URI) throw new Error('MONGODB_URI is required');
  if (!e.JWT_SECRET || e.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be 32+ characters');
  return { uri: e.MONGODB_URI, secret: e.JWT_SECRET, origin: e.CLIENT_ORIGIN ?? 'http://localhost:5173', port: e.PORT ?? 4000,
    geminiKey: e.GEMINI_API_KEY, geminiModel: e.GEMINI_MODEL || undefined, chatMax: Number(e.CHAT_RATE_MAX) || 5,
    geminiTimeoutMs: Math.min(60000, Math.max(1000, Number(e.GEMINI_TIMEOUT_MS) || 15000)),
    geminiThinking: e.GEMINI_THINKING ?? 'minimal' };
}
