export function errorHandler(err, req, res, next) {
  if (err.code === 11000) return res.status(409).json({ error: 'Email already registered' });
  const status = err.status ?? 500;
  if (status === 500) console.error(err.message);
  res.status(status).json({ error: status === 500 ? 'Something went wrong' : 'Invalid request' });
}
