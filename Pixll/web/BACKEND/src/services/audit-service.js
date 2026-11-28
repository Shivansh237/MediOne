import { query } from '../lib/db.js';

// Append-only record of who changed what. Accepts a transaction client so the
// audit row commits or rolls back together with the change it describes.
export async function recordAudit(
  { actorUserId, action, entityType, entityId, metadata = null },
  db = { query }
) {
  await db.query(
    `INSERT INTO audit_events (actor_user_id, action, entity_type, entity_id, metadata)
     VALUES ($1, $2, $3, $4, $5)`,
    [actorUserId, action, entityType, String(entityId), metadata ? JSON.stringify(metadata) : null]
  );
}
