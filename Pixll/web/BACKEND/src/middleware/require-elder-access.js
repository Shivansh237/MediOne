import { query } from '../lib/db.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function deny(res) {
  return res.status(403).json({
    error: { code: 'FORBIDDEN', message: 'You do not have access to this elder.' },
  });
}

// Every /api/elders/:elderId route passes through here. An elder can only
// reach their own records; a caregiver only those of elders linked to them.
export async function requireElderAccess(req, res, next) {
  const { elderId } = req.params;
  const user = req.user;

  if (!UUID.test(elderId || '')) return deny(res);

  if (user.role === 'ELDER') {
    if (user.id !== elderId) return deny(res);
    req.elder = {
      id: user.id,
      displayName: user.displayName,
      timezone: user.timezone,
      routine: user.routine,
      settings: user.settings,
    };
    return next();
  }

  if (user.role === 'CAREGIVER') {
    const { rows } = await query(
      `SELECT u.id, u.display_name, u.timezone, u.routine, u.settings
       FROM care_relationships r JOIN users u ON u.id = r.elder_id
       WHERE r.caregiver_id = $1 AND r.elder_id = $2 AND r.active AND u.active`,
      [user.id, elderId]
    );
    if (!rows[0]) return deny(res);
    const row = rows[0];
    req.elder = {
      id: row.id,
      displayName: row.display_name,
      timezone: row.timezone,
      routine: row.routine,
      settings: row.settings,
    };
    return next();
  }

  return deny(res);
}
