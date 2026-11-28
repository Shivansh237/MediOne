import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import cors from 'cors';
import multer from 'multer';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ZodError } from 'zod';

import { allowedOrigins, verifyOrigin } from './middleware/verify-origin.js';
import { requireAuth } from './middleware/require-auth.js';
import { requireElderAccess } from './middleware/require-elder-access.js';
import { requireRole } from './middleware/require-role.js';
import { aiLimiter } from './middleware/rate-limits.js';
import { HttpError } from './lib/errors.js';
import { query } from './lib/db.js';

import authRoutes from './routes/auth.routes.js';
import aiRoutes from './routes/ai.routes.js';
import elderRoutes from './routes/elder.routes.js';
import caregiverRoutes from './routes/caregiver.routes.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const frontendDist = process.env.FRONTEND_DIST || path.resolve(here, '../../FRONTEND/dist');

const app = express();

// Render and most hosts sit behind one proxy; needed for secure cookies and
// per-IP rate limits.
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        // blob: lets the prescription photo preview show before upload.
        'img-src': ["'self'", 'data:', 'blob:'],
      },
    },
  })
);
app.use(
  cors({
    origin: (origin, done) => done(null, !origin || allowedOrigins.includes(origin)),
    credentials: true,
  })
);
app.use(express.json({ limit: '64kb' }));
app.use(express.urlencoded({ extended: true, limit: '64kb' }));
app.use(cookieParser());
app.use(verifyOrigin);

app.get(['/health', '/api/health'], (req, res) => {
  res.json({ status: 'ok', message: 'MediOne backend is running.' });
});

app.get('/ready', async (req, res) => {
  try {
    await query('SELECT 1');
    res.json({ status: 'ready' });
  } catch {
    res.status(503).json({ status: 'not ready' });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/ai', requireAuth, aiLimiter, aiRoutes);
app.use('/api/elders/:elderId', requireAuth, requireElderAccess, elderRoutes);
app.use('/api/caregiver', requireAuth, requireRole('CAREGIVER'), caregiverRoutes);

app.use('/api', (req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found.' } });
});

// In production the same server hosts the built React app, so the website
// and the API share one URL and one cookie.
if (existsSync(path.join(frontendDist, 'index.html'))) {
  app.use(express.static(frontendDist, { maxAge: '1h', index: false }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

app.use((req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found.' } });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({
      message: err.message,
      error: { code: err.code, message: err.message, details: err.details },
    });
  }
  if (err instanceof ZodError) {
    return res.status(400).json({
      message: 'Invalid request.',
      error: { code: 'VALIDATION_ERROR', message: 'Invalid request.', details: err.issues },
    });
  }
  if (err instanceof multer.MulterError) {
    const tooLarge = err.code === 'LIMIT_FILE_SIZE';
    const message = tooLarge
      ? 'Prescription image must be smaller than 5 MB.'
      : 'There was a problem uploading the image.';
    return res.status(tooLarge ? 413 : 400).json({ message, error: { code: 'UPLOAD_ERROR', message } });
  }
  if (err.name === 'ApiError') {
    // Errors from the Gemini API itself (quota, outage, bad key).
    console.error('Gemini error:', err.status, err.message);
    // 503 means Google's model is overloaded right now, not that we broke.
    const busy = err.status === 429 || err.status === 503;
    const message = busy
      ? 'The assistant is very busy right now. Please try again in a minute. Your medicines and reminders still work as normal.'
      : 'The assistant had trouble answering. Please try again.';
    return res.status(busy ? 503 : 502).json({ message, error: { code: 'AI_UNAVAILABLE', message } });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      message: 'Invalid JSON.',
      error: { code: 'BAD_JSON', message: 'Invalid JSON.' },
    });
  }

  const status = err.status || 500;
  if (status < 500) {
    return res.status(status).json({ message: err.message, error: { code: 'ERROR', message: err.message } });
  }
  console.error('Unhandled error:', err);
  const message =
    status === 503 ? err.message : status === 502 ? 'The assistant had trouble answering. Please try again.' : 'Something went wrong.';
  return res.status(status).json({ message, error: { code: 'INTERNAL_ERROR', message } });
});

export default app;
