// One allow-list of browser origins, shared by Express CORS and the WebSocket upgrade check.
const DEV_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];

export function createOriginPolicy(configured = [], warn = console.warn) {
  const raw = Array.isArray(configured) ? configured : String(configured ?? '').split(',');
  const prod = [];
  for (const item of raw.map(s => s.trim()).filter(Boolean)) {
    try { prod.push(new URL(item).origin.toLowerCase()); } // drops trailing slashes and paths
    catch { warn(`[cors] ignoring invalid CLIENT_ORIGIN entry: ${item}`); }
  }
  const list = [...new Set([...prod, ...DEV_ORIGINS])];
  return {
    list, configuredCount: prod.length,
    // Requests without an Origin header (curl, server-to-server, same-origin) are not browser cross-origin calls.
    allowed: origin => !origin || list.includes(String(origin).toLowerCase()),
  };
}
