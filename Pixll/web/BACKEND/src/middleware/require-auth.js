import jwt from 'jsonwebtoken';
import { getUserByIdAndVersion } from '../services/auth-service.js';

// The website sends an httpOnly cookie. The Android app cannot rely on
// cross-site cookies inside its WebView, so it sends the same JWT as a
// Bearer token, kept in the Android Keystore behind the fingerprint.
function readToken(req) {
  const header = req.get('authorization');
  if (header?.startsWith('Bearer ')) {
    return { token: header.slice(7).trim(), method: 'bearer' };
  }
  return { token: req.cookies?.token, method: 'cookie' };
}

export async function requireAuth(req, res, next) {
  const { token, method } = readToken(req);
  if (!token) {
    res.clearCookie('token');
    return res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Authentication required.' },
    });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await getUserByIdAndVersion(payload.sub, payload.sessionVersion);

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
    req.authMethod = method;
    next();
  } catch {
    res.clearCookie('token');
    return res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Authentication required.' },
    });
  }
}
