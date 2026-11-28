import { rateLimit } from 'express-rate-limit';

const limited = (message) => ({ error: { code: 'RATE_LIMITED', message } });

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: limited('Too many login attempts. Try again later.'),
});

export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: limited('Too many sign-up attempts. Try again later.'),
});

// Protects the Gemini quota. Runs after requireAuth, so it counts per user.
export const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: Number(process.env.AI_REQUESTS_PER_MINUTE || 20),
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `user:${req.user.id}`,
  message: limited('Too many assistant requests. Please wait a minute.'),
});
