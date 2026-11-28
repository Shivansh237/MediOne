import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { verifyOrigin } from './middleware/verify-origin.js';
import authRoutes from './routes/auth.routes.js';
import medicationRoutes from './routes/medication.routes.js';
import doseRoutes from './routes/dose.routes.js';
import prisma from './lib/prisma.js';

const app = express();

app.use(helmet());
app.use(express.json({ limit: '64kb' }));
app.use(cookieParser());
app.use(verifyOrigin);

app.use('/api/auth', authRoutes);
app.use('/api/medications', medicationRoutes);
app.use('/api/doses', doseRoutes);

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
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' },
  });
});

app.use((req, res) => {
  res.status(404).json({
    error: { code: 'NOT_FOUND', message: 'Route not found.' },
  });
});

export default app;
