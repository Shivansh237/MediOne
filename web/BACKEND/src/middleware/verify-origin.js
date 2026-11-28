// Origins of the Capacitor Android/iOS app WebView.
const NATIVE_ORIGINS = ['https://localhost', 'capacitor://localhost', 'http://localhost'];

export const allowedOrigins = [
  ...(process.env.ALLOWED_ORIGINS || '').split(',').map((o) => o.trim()).filter(Boolean),
  ...NATIVE_ORIGINS,
];

// CSRF guard for cookie-authenticated writes in production.
// Bearer-token requests (the Android app) cannot be forged by another site,
// so they skip the origin check.
export function verifyOrigin(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }
  if (process.env.NODE_ENV !== 'production') {
    return next();
  }
  if (req.get('authorization')?.startsWith('Bearer ')) {
    return next();
  }

  const origin = req.get('origin');
  const sameOrigin = origin && origin === `${req.protocol}://${req.get('host')}`;

  if (!origin || !(sameOrigin || allowedOrigins.includes(origin))) {
    return res.status(403).json({
      error: { code: 'FORBIDDEN', message: 'Origin not allowed.' },
    });
  }

  next();
}
