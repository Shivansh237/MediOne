import { query, withTransaction } from '../lib/db.js';
import { HttpError, notFound } from '../lib/errors.js';
import {
  addDays,
  localDateTimeToUtc,
  localToday,
  utcToLocal,
  weekdayOf,
} from '../lib/time.js';
import { recordAudit } from './audit-service.js';
import { refillAlerts } from './medication-service.js';

// A dose nobody marked within this window counts as missed.
export const MISSED_AFTER_MINUTES = Number(process.env.MISSED_AFTER_MINUTES || 60);

// Doses are created lazily: the first time a day is looked at, we expand each
// active schedule into that day's dose rows. Re-running is harmless.
export async function ensureDosesForDate(elder, date, db = { query }) {
  const { rows: rules } = await db.query(
    `SELECT m.id AS medication_id, s.times, s.effective_from, m.created_at
     FROM medications m
     JOIN schedule_rules s ON s.medication_id = m.id
     WHERE m.elder_id = $1 AND m.status = 'ACTIVE' AND s.active
       AND s.start_date <= $2::date
       AND (s.end_date IS NULL OR s.end_date >= $2::date)
       AND (s.days_of_week ? 'EVERY_DAY' OR s.days_of_week ? $3)`,
    [elder.id, date, weekdayOf(date)]
  );

  const medIds = [];
  const instants = [];
  const times = [];
  for (const rule of rules) {
    const startsAt = Math.max(+new Date(rule.effective_from), +new Date(rule.created_at));
    for (const time of rule.times) {
      const at = localDateTimeToUtc(date, time, elder.timezone);
      if (+at < startsAt) continue;
      medIds.push(rule.medication_id);
      instants.push(at.toISOString());
      times.push(time);
    }
  }
  if (medIds.length === 0) return;

  await db.query(
    `INSERT INTO dose_instances (medication_id, elder_id, scheduled_for_utc, local_date, local_time)
     SELECT med, $2, at, $3::date, t
     FROM unnest($1::uuid[], $4::timestamptz[], $5::text[]) AS x(med, at, t)
     ON CONFLICT (medication_id, scheduled_for_utc) DO NOTHING`,
    [medIds, elder.id, date, instants, times]
  );
}

export async function markMissedDoses(elderId, db = { query }) {
  await db.query(
    `UPDATE dose_instances SET status = 'MISSED'
     WHERE elder_id = $1 AND status = 'PENDING'
       AND scheduled_for_utc < now() - make_interval(mins => $2)`,
    [elderId, MISSED_AFTER_MINUTES]
  );
}

const SELECT_DOSE = `
  SELECT d.*, m.name, m.strength, m.dose_quantity, m.dose_unit, m.instructions,
         m.food_timing, m.status AS medication_status
  FROM dose_instances d
  JOIN medications m ON m.id = d.medication_id`;

export function formatDose(quantity, unit) {
  const amount = Number.isInteger(quantity) ? quantity : quantity.toString();
  const plural = quantity !== 1 && !unit.endsWith('s') && !['ml', 'mg', 'drops'].includes(unit);
  return `${amount} ${unit}${plural ? 's' : ''}`;
}

export function toDose(row) {
  return {
    id: row.id,
    medicationId: row.medication_id,
    name: row.name,
    strength: row.strength,
    dose: formatDose(row.dose_quantity, row.dose_unit),
    instructions: row.instructions,
    foodTiming: row.food_timing,
    date: row.local_date,
    time: row.local_time,
    scheduledForUtc: row.scheduled_for_utc,
    status: row.status,
    loggedAt: row.logged_at,
    source: row.source,
  };
}

export async function getDosesForDate(elder, date) {
  await ensureDosesForDate(elder, date);
  await markMissedDoses(elder.id);
  const { rows } = await query(
    `${SELECT_DOSE} WHERE d.elder_id = $1 AND d.local_date = $2
     ORDER BY d.scheduled_for_utc, lower(m.name)`,
    [elder.id, date]
  );
  return rows.map(toDose);
}

// Applies a status change to one locked dose row and keeps stock in step:
// marking a dose taken uses up one dose; undoing it puts it back.
async function applyDoseStatus(client, dose, { status, actorId, source, loggedAt, idempotencyKey, note }) {
  const wasTaken = dose.status === 'TAKEN';
  const isTaken = status === 'TAKEN';
  const delta = wasTaken === isTaken ? 0 : isTaken ? -dose.dose_quantity : dose.dose_quantity;

  if (delta !== 0) {
    await client.query(
      `UPDATE medications
       SET quantity_remaining = GREATEST(0, quantity_remaining + $1), updated_at = now()
       WHERE id = $2 AND quantity_remaining IS NOT NULL`,
      [delta, dose.medication_id]
    );
  }

  const { rows } = await client.query(
    `UPDATE dose_instances
     SET status = $1::dose_status,
         logged_at = CASE WHEN $1::dose_status = 'PENDING' THEN NULL ELSE COALESCE($2::timestamptz, now()) END,
         logged_by_user_id = CASE WHEN $1::dose_status = 'PENDING' THEN NULL ELSE $3::uuid END,
         source = $4,
         idempotency_key = COALESCE($5, idempotency_key),
         note = COALESCE($6, note)
     WHERE id = $7
     RETURNING id`,
    [status, loggedAt ?? null, actorId, source ?? 'app', idempotencyKey ?? null, note ?? null, dose.id]
  );

  await recordAudit(
    {
      actorUserId: actorId,
      action: `DOSE_${status}`,
      entityType: 'dose',
      entityId: dose.id,
      metadata: { from: dose.status, source: source ?? 'app' },
    },
    client
  );
  return rows[0].id;
}

async function findByIdempotencyKey(client, key) {
  if (!key) return null;
  const { rows } = await client.query('SELECT id FROM dose_instances WHERE idempotency_key = $1', [key]);
  return rows[0]?.id ?? null;
}

async function fetchDose(client, elderId, doseId) {
  const { rows } = await client.query(`${SELECT_DOSE} WHERE d.id = $1 AND d.elder_id = $2`, [
    doseId,
    elderId,
  ]);
  if (!rows[0]) throw notFound('Dose');
  return toDose(rows[0]);
}

export async function logDose(elder, doseId, input, actorId) {
  return withTransaction(async (client) => {
    const repeated = await findByIdempotencyKey(client, input.idempotencyKey);
    if (repeated) return fetchDose(client, elder.id, repeated);

    const { rows } = await client.query(
      `SELECT d.*, m.dose_quantity FROM dose_instances d
       JOIN medications m ON m.id = d.medication_id
       WHERE d.id = $1 AND d.elder_id = $2 FOR UPDATE OF d`,
      [doseId, elder.id]
    );
    if (!rows[0]) throw notFound('Dose');
    if (+new Date(rows[0].scheduled_for_utc) > Date.now() + 12 * 60 * 60 * 1000) {
      throw new HttpError(400, 'TOO_EARLY', 'This dose is not due yet.');
    }

    await applyDoseStatus(client, rows[0], { ...input, actorId });
    return fetchDose(client, elder.id, doseId);
  });
}

// Replays actions queued on the phone while it was offline. Each action names
// its dose by medicine + scheduled time, which the phone can work out without
// the server, and carries an idempotency key so retries never count twice.
export async function syncDoseActions(elder, actions, actorId) {
  const results = [];
  for (const action of actions) {
    try {
      const dose = await withTransaction(async (client) => {
        const repeated = await findByIdempotencyKey(client, action.idempotencyKey);
        if (repeated) return fetchDose(client, elder.id, repeated);

        const owned = await client.query(
          `SELECT 1 FROM medications WHERE id = $1 AND elder_id = $2`,
          [action.medicationId, elder.id]
        );
        if (!owned.rows[0]) throw notFound('Medicine');

        const local = utcToLocal(action.scheduledForUtc, elder.timezone);
        await client.query(
          `INSERT INTO dose_instances (medication_id, elder_id, scheduled_for_utc, local_date, local_time)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (medication_id, scheduled_for_utc) DO NOTHING`,
          [action.medicationId, elder.id, action.scheduledForUtc, local.date, local.time]
        );
        const { rows } = await client.query(
          `SELECT d.*, m.dose_quantity FROM dose_instances d
           JOIN medications m ON m.id = d.medication_id
           WHERE d.medication_id = $1 AND d.scheduled_for_utc = $2 FOR UPDATE OF d`,
          [action.medicationId, action.scheduledForUtc]
        );
        const doseId = await applyDoseStatus(client, rows[0], {
          ...action,
          source: action.source ?? 'offline_sync',
          actorId,
        });
        return fetchDose(client, elder.id, doseId);
      });
      results.push({ idempotencyKey: action.idempotencyKey, ok: true, dose });
    } catch (error) {
      results.push({ idempotencyKey: action.idempotencyKey, ok: false, error: error.message });
    }
  }
  return results;
}

export async function getHistory(elder, { from, to, status, medicationId, limit = 200 }) {
  const today = localToday(elder.timezone);
  const end = to && to < today ? to : today;
  const start = from ?? addDays(end, -13);
  for (let date = start; date <= end; date = addDays(date, 1)) {
    await ensureDosesForDate(elder, date);
  }
  await markMissedDoses(elder.id);

  const params = [elder.id, start, end];
  let filters = '';
  if (status) {
    params.push(status);
    filters += ` AND d.status = $${params.length}`;
  }
  if (medicationId) {
    params.push(medicationId);
    filters += ` AND d.medication_id = $${params.length}`;
  }
  params.push(limit);
  const { rows } = await query(
    `${SELECT_DOSE}
     WHERE d.elder_id = $1 AND d.local_date BETWEEN $2 AND $3
       AND d.scheduled_for_utc <= now() ${filters}
     ORDER BY d.scheduled_for_utc DESC
     LIMIT $${params.length}`,
    params
  );
  return { from: start, to: end, doses: rows.map(toDose) };
}

export async function getAdherence(elder, days = 7) {
  const today = localToday(elder.timezone);
  const start = addDays(today, -(days - 1));
  for (let date = start; date <= today; date = addDays(date, 1)) {
    await ensureDosesForDate(elder, date);
  }
  await markMissedDoses(elder.id);

  const { rows } = await query(
    `SELECT local_date,
            count(*) FILTER (WHERE scheduled_for_utc <= now())::int AS due,
            count(*) FILTER (WHERE status = 'TAKEN')::int AS taken,
            count(*) FILTER (WHERE status = 'MISSED')::int AS missed,
            count(*) FILTER (WHERE status = 'SKIPPED')::int AS skipped
     FROM dose_instances
     WHERE elder_id = $1 AND local_date BETWEEN $2 AND $3
     GROUP BY local_date`,
    [elder.id, start, today]
  );
  const byDate = new Map(rows.map((r) => [r.local_date, r]));

  const series = [];
  for (let date = start; date <= today; date = addDays(date, 1)) {
    const r = byDate.get(date) ?? { due: 0, taken: 0, missed: 0, skipped: 0 };
    series.push({ date, due: r.due, taken: r.taken, missed: r.missed, skipped: r.skipped });
  }
  const due = series.reduce((sum, d) => sum + d.due, 0);
  const taken = series.reduce((sum, d) => sum + d.taken, 0);
  return {
    days,
    series,
    summary: { due, taken, takenPercent: due ? Math.round((taken / due) * 100) : null },
  };
}

export async function getDashboard(elder) {
  const date = localToday(elder.timezone);
  const doses = await getDosesForDate(elder, date);
  const count = (s) => doses.filter((d) => d.status === s).length;

  const now = Date.now();
  const nextDose =
    doses.find(
      (d) =>
        d.status === 'PENDING' &&
        +new Date(d.scheduledForUtc) >= now - MISSED_AFTER_MINUTES * 60 * 1000
    ) ?? null;

  const [alerts, adherence, drafts] = await Promise.all([
    refillAlerts(elder.id),
    getAdherence(elder, 7),
    query(
      `SELECT count(*)::int AS n FROM ai_schedule_drafts
       WHERE elder_id = $1 AND status = 'PENDING' AND expires_at > now()`,
      [elder.id]
    ),
  ]);

  return {
    date,
    timezone: elder.timezone,
    progress: {
      total: doses.length,
      taken: count('TAKEN'),
      skipped: count('SKIPPED'),
      missed: count('MISSED'),
      remaining: count('PENDING'),
    },
    nextDose,
    doses,
    refillAlerts: alerts,
    adherence: adherence.summary,
    pendingDrafts: drafts.rows[0].n,
  };
}
