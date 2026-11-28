import prisma from '../lib/prisma.js';
import { comparePassword } from './password-service.js';

export function findActiveUserByEmail(email) {
  return prisma.user.findFirst({
    where: { email, active: true },
  });
}

export async function validateCredentials(email, password) {
  const user = await findActiveUserByEmail(email);
  if (!user) return null;

  const valid = await comparePassword(password, user.passwordHash);
  return valid ? user : null;
}

export function getUserByIdAndVersion(id, sessionVersion) {
  return prisma.user.findFirst({
    where: { id, sessionVersion, active: true },
  });
}

export function incrementSessionVersion(id) {
  return prisma.user.update({
    where: { id },
    data: { sessionVersion: { increment: 1 } },
  });
}
