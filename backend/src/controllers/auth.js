import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

export const publicUser = u => ({ id: String(u._id), name: u.name, email: u.email, role: u.role });

export function authController(users, secret) {
  const session = u => ({ token: jwt.sign({}, secret, { subject: String(u._id), expiresIn: '7d' }), user: publicUser(u) });
  return {
    async signup(req, res) {
      const { email, password, name } = req.body;
      if (await users.findByEmail(email)) return res.status(409).json({ error: 'Email already registered' });
      const user = await users.create({ email, name, passwordHash: await bcrypt.hash(password, 10), role: 'fan' });
      res.status(201).json(session(user));
    },
    async login(req, res) {
      const user = await users.findByEmail(req.body.email);
      if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash)))
        return res.status(401).json({ error: 'Invalid email or password' });
      res.json(session(user));
    },
    me: (req, res) => res.json({ user: publicUser(req.user) }),
  };
}
