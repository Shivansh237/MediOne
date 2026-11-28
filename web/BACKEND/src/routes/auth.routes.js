import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import {
  createUser,
  incrementSessionVersion,
  publicUser,
  updateProfile,
  validateCredentials,
} from '../services/auth-service.js';
import { requireAuth } from '../middleware/require-auth.js';
import { validate } from '../middleware/validate.js';
import { loginLimiter, registerLimiter } from '../middleware/rate-limits.js';
import { isValidTimezone } from '../lib/time.js';

const router = Router();

const LoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8),
});

const RegisterSchema = z.object({
  displayName: z.string().trim().min(2, 'Please enter your name').max(80),
  email: z.string().trim().email('Please enter a valid email'),
  password: z.string().min(8, 'Use at least 8 characters').max(200),
  timezone: z.string().refine(isValidTimezone, 'Unknown timezone').optional(),
  // Someone managing their own medicines, or a family member helping them.
  role: z.enum(['ELDER', 'CAREGIVER']).default('ELDER'),
});

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const ProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(20).nullable().optional(),
  emergencyContactName: z.string().trim().max(80).nullable().optional(),
  emergencyContactPhone: z.string().trim().max(20).nullable().optional(),
  timezone: z.string().refine(isValidTimezone, 'Unknown timezone').optional(),
  routine: z
    .object({ wake: hhmm, breakfast: hhmm, lunch: hhmm, dinner: hhmm, bed: hhmm })
    .optional(),
  settings: z
    .object({
      theme: z.enum(['system', 'light', 'dark']).optional(),
      textSize: z.enum(['normal', 'large', 'xlarge']).optional(),
      reminders: z.boolean().optional(),
      voiceLanguage: z.enum(['en-IN', 'hi-IN']).optional(),
      biometricLock: z.boolean().optional(),
      caregiverLock: z.boolean().optional(),
    })
    .optional(),
});

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
  maxAge: 8 * 60 * 60 * 1000,
};

const invalid = (res) =>
  res.status(401).json({
    error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' },
  });

function startSession(req, res, user) {
  const native = req.get('x-client-platform') === 'native';
  const token = jwt.sign(
    { sub: user.id, role: user.role, sessionVersion: user.sessionVersion },
    process.env.JWT_SECRET,
    { expiresIn: native ? '30d' : '8h' }
  );
  res.cookie('token', token, COOKIE_OPTIONS);
  res.set('Cache-Control', 'no-store');
  // Only the Android app gets the raw token (it stores it in the Keystore).
  return res.json({ role: user.role, user: publicUser(user), ...(native ? { token } : {}) });
}

router.post('/login', loginLimiter, async (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res);

  const user = await validateCredentials(parsed.data.email, parsed.data.password);
  if (!user) return invalid(res);
  return startSession(req, res, user);
});

router.post('/register', registerLimiter, validate(RegisterSchema), async (req, res) => {
  const user = await createUser(req.valid.body);
  res.status(201);
  return startSession(req, res, user);
});

router.post('/logout', requireAuth, async (req, res) => {
  // Bumping the version signs out every device, including the phone.
  await incrementSessionVersion(req.user.id);
  res.clearCookie('token', { path: '/' });
  return res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.set('Cache-Control', 'no-store');
  return res.json(publicUser(req.user));
});

router.patch('/me', requireAuth, validate(ProfileSchema), async (req, res) => {
  const user = await updateProfile(req.user.id, req.valid.body);
  return res.json(publicUser(user));
});

export default router;
