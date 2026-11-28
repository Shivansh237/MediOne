import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { verifyOrigin } from './middleware/verify-origin.js';
import authRoutes from './routes/auth.routes.js';
import aiRoutes from './routes/ai.routes.js';
import { requireAuth } from './middleware/require-auth.js';
import multer from 'multer';
import prisma from './lib/prisma.js';

const app = express();

app.use(helmet());
app.use(express.json({ limit: '64kb' }));
app.use(cookieParser());
app.use(verifyOrigin);

app.use('/api/auth', authRoutes);
// Abhinav's AI assistant (Gemini). Signed-in users only.
app.use('/api/ai', requireAuth, aiRoutes);

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/ready', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ready' });
  } catch {
    res.status(503).json({ status: 'not ready' });
  }
});

app.use((err, req, res, _next) => {
  if (err instanceof multer.MulterError) {
    const tooLarge = err.code === 'LIMIT_FILE_SIZE';
    return res.status(tooLarge ? 413 : 400).json({
      message: tooLarge
        ? 'Prescription image must be smaller than 5 MB.'
        : 'There was a problem uploading the image.',
    });
  }
  const status = err.status || 500;
  if (status < 500) {
    return res.status(status).json({ message: err.message });
  }
  console.error('Unhandled error:', err);
  res.status(status).json({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' },
  });
});

app.use((req, res) => {
  res.status(404).json({
    error: { code: 'NOT_FOUND', message: 'Route not found.' },
  });
});

export default app;
