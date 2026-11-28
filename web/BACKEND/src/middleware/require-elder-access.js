import prisma from '../lib/prisma.js';

export async function requireElderAccess(req, res, next) {
  const { elderId } = req.params;
  const user = req.user;

  if (user.role === 'ELDER') {
    if (user.id !== elderId) {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have access to this elder.',
        },
      });
    }
    return next();
  }

  if (user.role === 'CAREGIVER') {
    const rel = await prisma.careRelationship.findFirst({
      where: { caregiverId: user.id, elderId, active: true },
    });
    if (!rel) {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have access to this elder.',
        },
      });
    }
    return next();
  }

  return res.status(403).json({
    error: {
      code: 'FORBIDDEN',
      message: 'You do not have access to this resource.',
    },
  });
}
