import { createHash, randomInt } from 'node:crypto';
import { query, withTransaction } from '../lib/db.js';
import { HttpError, notFound } from '../lib/errors.js';
import { recordAudit } from './audit-service.js';

// No 0/O or 1/I, so the code is easy to read out over the phone.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
export const INVITE_HOURS = 24;

const hashCode = (code) => createHash('sha256').update(code).digest('hex');

// "k7p 2qx" and "K7P-2QX" both become "K7P2QX".
export const normaliseCode = (code) => String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');

function newCode() {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

// The elder makes a fresh code; any older unused code stops working.
export async function createInvite(elder, actorId) {
  return withTransaction(async (db) => {
    await db.query(
      `DELETE FROM care_invites WHERE elder_id = $1 AND used_at IS NULL`,
      [elder.id]
    );

    // A clash is very unlikely (32^6 codes), but retry rather than fail.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = newCode();
      const { rows } = await db.query(
        `INSERT INTO care_invites (elder_id, code_hash, expires_at)
         VALUES ($1, $2, now() + make_interval(hours => $3))
         ON CONFLICT (code_hash) DO NOTHING
         RETURNING expires_at`,
        [elder.id, hashCode(code), INVITE_HOURS]
      );
      if (rows[0]) {
        await recordAudit(
          { actorUserId: actorId, action: 'family.invite_created', entityType: 'user', entityId: elder.id },
          db
        );
        return { code, expiresAt: rows[0].expires_at };
      }
    }
    throw new HttpError(500, 'INTERNAL_ERROR', 'Could not make a code. Please try again.');
  });
}

export async function listFamily(elderId) {
  const { rows } = await query(
    `SELECT u.id, u.display_name, u.email, u.phone, r.created_at
     FROM care_relationships r JOIN users u ON u.id = r.caregiver_id
     WHERE r.elder_id = $1 AND r.active AND u.active
     ORDER BY r.created_at`,
    [elderId]
  );
  return rows.map((r) => ({
    id: r.id,
    displayName: r.display_name,
    email: r.email,
    phone: r.phone,
    linkedAt: r.created_at,
  }));
}

// A caregiver types the code the elder gave them.
export async function acceptInvite(caregiverId, rawCode) {
  const code = normaliseCode(rawCode);
  if (code.length !== CODE_LENGTH) {
    throw new HttpError(400, 'INVALID_CODE', 'That code does not look right. It has 6 letters and numbers.');
  }

  return withTransaction(async (db) => {
    const { rows } = await db.query(
      `SELECT i.id, i.elder_id, i.expires_at, i.used_at, u.display_name
       FROM care_invites i JOIN users u ON u.id = i.elder_id
       WHERE i.code_hash = $1 AND u.active
       FOR UPDATE OF i`,
      [hashCode(code)]
    );
    const invite = rows[0];
    if (!invite || invite.used_at) {
      throw new HttpError(404, 'INVALID_CODE', 'That code is not valid. Ask for a new one.');
    }
    if (new Date(invite.expires_at) < new Date()) {
      throw new HttpError(410, 'CODE_EXPIRED', 'That code has expired. Ask for a new one.');
    }
    if (invite.elder_id === caregiverId) {
      throw new HttpError(400, 'INVALID_CODE', 'You cannot link to yourself.');
    }

    await db.query(
      `INSERT INTO care_relationships (caregiver_id, elder_id)
       VALUES ($1, $2)
       ON CONFLICT (caregiver_id, elder_id) DO UPDATE SET active = true`,
      [caregiverId, invite.elder_id]
    );
    await db.query(`UPDATE care_invites SET used_by = $1, used_at = now() WHERE id = $2`, [
      caregiverId,
      invite.id,
    ]);
    await recordAudit(
      {
        actorUserId: caregiverId,
        action: 'family.linked',
        entityType: 'user',
        entityId: invite.elder_id,
        metadata: { caregiverId },
      },
      db
    );
    return { elderId: invite.elder_id, displayName: invite.display_name };
  });
}

// Either side can end the link. The elder removes a caregiver, or the
// caregiver stops following.
export async function unlink({ caregiverId, elderId, actorId }) {
  const { rowCount } = await query(
    `UPDATE care_relationships SET active = false
     WHERE caregiver_id = $1 AND elder_id = $2 AND active`,
    [caregiverId, elderId]
  );
  if (!rowCount) throw notFound('Link');
  await recordAudit({
    actorUserId: actorId,
    action: 'family.unlinked',
    entityType: 'user',
    entityId: elderId,
    metadata: { caregiverId },
  });
}
