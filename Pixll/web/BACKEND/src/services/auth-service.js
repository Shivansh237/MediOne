import { query } from '../lib/db.js';
import { HttpError } from '../lib/errors.js';
import { comparePassword, hashPassword } from './password-service.js';

const USER_COLUMNS = `
  id, email, password_hash, role, display_name, timezone, phone,
  emergency_contact_name, emergency_contact_phone, routine, settings,
  session_version, active, created_at`;

export function toUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    displayName: row.display_name,
    timezone: row.timezone,
    phone: row.phone,
    emergencyContactName: row.emergency_contact_name,
    emergencyContactPhone: row.emergency_contact_phone,
    routine: row.routine,
    settings: row.settings,
    sessionVersion: row.session_version,
    active: row.active,
    createdAt: row.created_at,
  };
}

// What the API returns about a user. Never includes the password hash.
export function publicUser(user) {
  const {
    id, email, role, displayName, timezone, phone,
    emergencyContactName, emergencyContactPhone, routine, settings,
  } = user;
  return {
    id, email, role, displayName, timezone, phone,
    emergencyContactName, emergencyContactPhone, routine, settings,
  };
}

export async function findActiveUserByEmail(email) {
  const { rows } = await query(
    `SELECT ${USER_COLUMNS} FROM users WHERE lower(email) = lower($1) AND active`,
    [email]
  );
  return toUser(rows[0]);
}

export async function validateCredentials(email, password) {
  const user = await findActiveUserByEmail(email);
  if (!user) return null;
  const valid = await comparePassword(password, user.passwordHash);
  return valid ? user : null;
}

export async function getUserByIdAndVersion(id, sessionVersion) {
  const { rows } = await query(
    `SELECT ${USER_COLUMNS} FROM users WHERE id = $1 AND session_version = $2 AND active`,
    [id, sessionVersion]
  );
  return toUser(rows[0]);
}

export async function getUserById(id) {
  const { rows } = await query(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [id]);
  return toUser(rows[0]);
}

export async function incrementSessionVersion(id) {
  await query(
    'UPDATE users SET session_version = session_version + 1, updated_at = now() WHERE id = $1',
    [id]
  );
}

export async function createUser({ email, password, displayName, role = 'ELDER', timezone }) {
  const passwordHash = await hashPassword(password);
  try {
    const { rows } = await query(
      `INSERT INTO users (email, password_hash, role, display_name, timezone)
       VALUES (lower($1), $2, $3, $4, COALESCE($5, 'Asia/Kolkata'))
       RETURNING ${USER_COLUMNS}`,
      [email, passwordHash, role, displayName, timezone ?? null]
    );
    return toUser(rows[0]);
  } catch (error) {
    if (error.code === '23505') {
      throw new HttpError(409, 'EMAIL_TAKEN', 'An account with this email already exists.');
    }
    throw error;
  }
}

const PROFILE_FIELDS = {
  displayName: 'display_name',
  phone: 'phone',
  emergencyContactName: 'emergency_contact_name',
  emergencyContactPhone: 'emergency_contact_phone',
  timezone: 'timezone',
  routine: 'routine',
  settings: 'settings',
};

export async function updateProfile(id, changes) {
  const sets = [];
  const values = [];
  for (const [key, column] of Object.entries(PROFILE_FIELDS)) {
    if (changes[key] === undefined) continue;
    values.push(
      key === 'routine' || key === 'settings' ? JSON.stringify(changes[key]) : changes[key]
    );
    // Settings are merged so one toggle never wipes the others.
    sets.push(
      key === 'settings'
        ? `settings = settings || $${values.length}::jsonb`
        : `${column} = $${values.length}`
    );
  }
  if (sets.length === 0) return getUserById(id);
  values.push(id);
  const { rows } = await query(
    `UPDATE users SET ${sets.join(', ')}, updated_at = now()
     WHERE id = $${values.length} RETURNING ${USER_COLUMNS}`,
    values
  );
  return toUser(rows[0]);
}
