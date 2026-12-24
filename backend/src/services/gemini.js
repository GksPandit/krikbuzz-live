import { thinkingFor, describeError } from './moderation.js';

// Plain-text Gemini client. Same key, model, timeout and thinking settings as moderation.
export function createGemini({ apiKey, model = 'gemini-3.5-flash-lite', timeoutMs = 15000, thinking = 'minimal', fetchFn = fetch }) {
  const think = thinkingFor(model, thinking);
  return {
    enabled: !!apiKey,
    describe: e => describeError(e, { timeoutMs, apiKey }),
    async generate({ system, user, maxOutputTokens = 150 }) {
      if (!apiKey) throw new Error('Gemini is not configured');
      const res = await fetchFn(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: { maxOutputTokens, ...(think && { thinkingConfig: think }) },
        }),
      });
      if (!res.ok) {
        let code = '', detail = '';
        try { const j = await res.json(); code = j.error?.status ?? ''; detail = String(j.error?.message ?? '').slice(0, 150); } catch { /* no body */ }
        throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status, code, detail });
      }
      const data = await res.json();
      if (data.promptFeedback?.blockReason) throw new Error('Blocked by Gemini safety filters');
      const text = (data.candidates?.[0]?.content?.parts ?? []).map(p => p.text ?? '').join('').trim();
      if (!text) throw new Error('Empty Gemini response');
      return text;
    },
  };
}
