import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import {
  validateCredentials,
  incrementSessionVersion,
} from '../services/auth-service.js';
import { requireAuth } from '../middleware/require-auth.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many login attempts. Try again later.',
    },
  },
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
  maxAge: 8 * 60 * 60 * 1000,
};

router.post('/login', loginLimiter, async (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(401).json({
      error: {
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      },
    });
  }

  const { email, password } = parsed.data;
  const user = await validateCredentials(email, password);

  if (!user) {
    return res.status(401).json({
      error: {
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      },
    });
  }

  const token = jwt.sign(
    { sub: user.id, role: user.role, sessionVersion: user.sessionVersion },
    process.env.JWT_SECRET,
    { expiresIn: '8h' }
  );

  res.cookie('token', token, COOKIE_OPTIONS);
  res.set('Cache-Control', 'no-store');

  return res.json({ role: user.role });
});

router.post('/logout', requireAuth, async (req, res) => {
  await incrementSessionVersion(req.user.id);
  res.clearCookie('token', { path: '/' });
  return res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  const { id, email, role, displayName, timezone } = req.user;
  res.set('Cache-Control', 'no-store');
  return res.json({ id, email, role, displayName, timezone });
});

export default router;
