import jwt from 'jsonwebtoken';
// The role is read from the database, never from the request or token.
export const requireAuth = (users, secret) => async (req, res, next) => {
  const [type, token] = (req.headers.authorization ?? '').split(' ');
  let id;
  try {
    if (type !== 'Bearer') throw new Error();
    id = jwt.verify(token, secret, { algorithms: ['HS256'] }).sub;
  } catch { return res.status(401).json({ error: 'Authentication required' }); }
  const user = await users.findById(id);
  if (!user) return res.status(401).json({ error: 'Authentication required' });
  req.user = user;
  next();
};
export const requireRole = role => (req, res, next) =>
  req.user.role === role ? next() : res.status(403).json({ error: 'Forbidden' });
