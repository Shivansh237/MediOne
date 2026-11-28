import jwt from 'jsonwebtoken';
import { getUserByIdAndVersion } from '../services/auth-service.js';

export async function requireAuth(req, res, next) {
  const token = req.cookies?.token;
  if (!token) {
    res.clearCookie('token');
    return res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Authentication required.' },
    });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await getUserByIdAndVersion(
      payload.sub,
      payload.sessionVersion
    );

    if (!user) {
      res.clearCookie('token');
      return res.status(401).json({
        error: {
          code: 'SESSION_EXPIRED',
          message: 'Session expired. Please log in again.',
        },
      });
    }

    req.user = user;
    next();
  } catch {
    res.clearCookie('token');
    return res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Authentication required.' },
    });
  }
}
