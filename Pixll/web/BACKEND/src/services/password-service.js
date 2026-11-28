import bcrypt from 'bcryptjs';

const COST = 12;

export function hashPassword(plain) {
  return bcrypt.hash(plain, COST);
}

export function comparePassword(plain, hash) {
  return bcrypt.compare(plain, hash);
}
