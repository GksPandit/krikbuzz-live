export function createLimiter(max, windowMs) {
  const hits = new Map();
  return {
    hit(key) {
      const now = Date.now(), list = (hits.get(key) ?? []).filter(t => now - t < windowMs);
      if (list.length >= max) { hits.set(key, list); return { ok: false, retryAfter: Math.ceil((list[0] + windowMs - now) / 1000) }; }
      list.push(now); hits.set(key, list);
      if (hits.size > 10000) hits.clear();
      return { ok: true };
    },
  };
}
