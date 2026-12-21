export function loadEnv(e = process.env) {
  if (!e.MONGODB_URI) throw new Error('MONGODB_URI is required');
  if (!e.JWT_SECRET || e.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be 32+ characters');
  return { uri: e.MONGODB_URI, secret: e.JWT_SECRET, origin: e.CLIENT_ORIGIN ?? 'http://localhost:5173', port: e.PORT ?? 4000 };
}
