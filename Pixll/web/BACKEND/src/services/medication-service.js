import { z } from 'zod';
import { query, withTransaction } from '../lib/db.js';
import { HttpError, notFound } from '../lib/errors.js';
import { localToday } from '../lib/time.js';
import { recordAudit } from './audit-service.js';

export const FOOD_TIMINGS = ['any', 'before_food', 'with_food', 'after_food', 'empty_stomach'];
export const MEDICATION_STATUSES = ['ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED'];
const DAYS = ['EVERY_DAY', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour time like 08:30');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-11-28');

const sortedTimes = z
  .array(time)
  .min(1, 'Add at least one time')
  .max(8)
  .transform((times) => [...new Set(times)].sort());

const days = z
  .array(z.enum(DAYS))
  .min(1)
  .transform((list) => (list.includes('EVERY_DAY') ? ['EVERY_DAY'] : [...new Set(list)]));

export const scheduleSchema = z.object({
  times: sortedTimes,
  daysOfWeek: days.default(['EVERY_DAY']),
  startDate: isoDate.optional(),
  endDate: isoDate.nullable().optional(),
  reminderEnabled: z.boolean().default(true),
});

const medicationFields = {
  name: z.string().trim().min(1, 'Enter the medicine name').max(120),
  strength: z.string().trim().max(60).nullable().optional(),
  form: z.string().trim().max(30).default('tablet'),
  doseQuantity: z.coerce.number().positive('Dose must be more than 0').max(100).default(1),
  doseUnit: z.string().trim().min(1).max(30).default('tablet'),
  instructions: z.string().trim().max(500).default(''),
  foodTiming: z.enum(FOOD_TIMINGS).default('any'),
  quantityRemaining: z.coerce.number().min(0).max(100000).nullable().optional(),
  refillThresholdDays: z.coerce.number().int().min(0).max(90).default(5),
};

export const createMedicationSchema = z.object({
  ...medicationFields,
  schedule: scheduleSchema,
});

export const updateMedicationSchema = z
  .object({
    name: medicationFields.name.optional(),
    strength: medicationFields.strength,
    form: z.string().trim().max(30).optional(),
    doseQuantity: z.coerce.number().positive().max(100).optional(),
    doseUnit: z.string().trim().min(1).max(30).optional(),
    instructions: z.string().trim().max(500).optional(),
    foodTiming: z.enum(FOOD_TIMINGS).optional(),
    quantityRemaining: z.coerce.number().min(0).max(100000).nullable().optional(),
    refillThresholdDays: z.coerce.number().int().min(0).max(90).optional(),
    schedule: z
      .object({
        times: sortedTimes.optional(),
        daysOfWeek: days.optional(),
        startDate: isoDate.optional(),
        endDate: isoDate.nullable().optional(),
        reminderEnabled: z.boolean().optional(),
      })
      .optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Nothing to update');

export const listQuerySchema = z.object({
  status: z.enum([...MEDICATION_STATUSES, 'all']).default('all'),
  search: z.string().trim().max(60).optional(),
});

// has_history: at least one dose was marked taken or skipped. Those medicines
// can be removed (archived) but never deleted, so the record stays.
const SELECT_MEDICATION = `
  SELECT m.*, s.times, s.days_of_week, s.start_date, s.end_date,
         s.reminder_enabled, s.active AS schedule_active, s.effective_from,
         EXISTS (SELECT 1 FROM dose_instances d
                 WHERE d.medication_id = m.id AND d.status IN ('TAKEN', 'SKIPPED')) AS has_history
  FROM medications m
  LEFT JOIN schedule_rules s ON s.medication_id = m.id`;

// Supply maths: how many days of medicine are left at the scheduled rate.
export function computeSupply(row) {
  const times = row.times || [];
  const daysOfWeek = row.days_of_week || ['EVERY_DAY'];
  const daysPerWeek = daysOfWeek.includes('EVERY_DAY') ? 7 : daysOfWeek.length;
  const dailyUse = (row.dose_quantity * times.length * daysPerWeek) / 7;
  const quantity = row.quantity_remaining;
  const daysLeft =
    quantity === null || quantity === undefined || dailyUse <= 0
      ? null
      : Math.floor(quantity / dailyUse);
  const refillAlert =
    row.status === 'ACTIVE' && daysLeft !== null && daysLeft <= row.refill_threshold_days;
  return { dailyUse: Math.round(dailyUse * 100) / 100, daysLeft, refillAlert };
}

export function toMedication(row) {
  return {
    id: row.id,
    elderId: row.elder_id,
    name: row.name,
    strength: row.strength,
    form: row.form,
    doseQuantity: row.dose_quantity,
    doseUnit: row.dose_unit,
    instructions: row.instructions,
    foodTiming: row.food_timing,
    status: row.status,
    quantityRemaining: row.quantity_remaining,
    refillThresholdDays: row.refill_threshold_days,
    source: row.source,
    schedule: row.times
      ? {
          times: row.times,
          daysOfWeek: row.days_of_week,
          startDate: row.start_date,
          endDate: row.end_date,
          reminderEnabled: row.reminder_enabled,
        }
      : null,
    supply: computeSupply(row),
    canDelete: !row.has_history,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listMedications(elderId, { status = 'all', search } = {}) {
  const params = [elderId];
  let where = 'm.elder_id = $1';
  if (status !== 'all') {
    params.push(status);
    where += ` AND m.status = $${params.length}`;
  }
  if (search) {
    params.push(`%${search.replace(/[%_]/g, '\\$&')}%`);
    where += ` AND m.name ILIKE $${params.length}`;
  }
  const { rows } = await query(
    `${SELECT_MEDICATION} WHERE ${where}
     ORDER BY (m.status = 'ACTIVE') DESC, lower(m.name)`,
    params
  );
  return rows.map(toMedication);
}

async function fetchMedicationRow(elderId, medicationId, db = { query }) {
  const { rows } = await db.query(`${SELECT_MEDICATION} WHERE m.elder_id = $1 AND m.id = $2`, [
    elderId,
    medicationId,
  ]);
  if (!rows[0]) throw notFound('Medicine');
  return rows[0];
}

export async function getMedication(elderId, medicationId) {
  return toMedication(await fetchMedicationRow(elderId, medicationId));
}

// Future doses that have not been acted on are regenerated from the new
// schedule the next time a day is opened.
async function clearFuturePendingDoses(medicationId, db) {
  await db.query(
    `DELETE FROM dose_instances
     WHERE medication_id = $1 AND status = 'PENDING' AND scheduled_for_utc > now()`,
    [medicationId]
  );
}

export async function createMedication(elder, input, actorId, db = null, source = 'manual') {
  const run = async (client) => {
    const { rows } = await client.query(
      `INSERT INTO medications
         (elder_id, name, strength, form, dose_quantity, dose_unit, instructions,
          food_timing, quantity_remaining, refill_threshold_days, source)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING id`,
      [
        elder.id,
        input.name,
        input.strength ?? null,
        input.form ?? 'tablet',
        input.doseQuantity ?? 1,
        input.doseUnit ?? 'tablet',
        input.instructions ?? '',
        input.foodTiming ?? 'any',
        input.quantityRemaining ?? null,
        input.refillThresholdDays ?? 5,
        source,
      ]
    );
    const medicationId = rows[0].id;
    const schedule = input.schedule;
    await client.query(
      `INSERT INTO schedule_rules
         (medication_id, times, days_of_week, start_date, end_date, reminder_enabled)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        medicationId,
        JSON.stringify(schedule.times),
        JSON.stringify(schedule.daysOfWeek ?? ['EVERY_DAY']),
        schedule.startDate ?? localToday(elder.timezone),
        schedule.endDate ?? null,
        schedule.reminderEnabled ?? true,
      ]
    );
    await recordAudit(
      {
        actorUserId: actorId,
        action: 'MEDICATION_CREATED',
        entityType: 'medication',
        entityId: medicationId,
        metadata: { name: input.name, source },
      },
      client
    );
    return toMedication(await fetchMedicationRow(elder.id, medicationId, client));
  };
  return db ? run(db) : withTransaction(run);
}

const COLUMN_FOR = {
  name: 'name',
  strength: 'strength',
  form: 'form',
  doseQuantity: 'dose_quantity',
  doseUnit: 'dose_unit',
  instructions: 'instructions',
  foodTiming: 'food_timing',
  quantityRemaining: 'quantity_remaining',
  refillThresholdDays: 'refill_threshold_days',
};

export async function updateMedication(elder, medicationId, input, actorId, db = null) {
  const run = async (client) => {
    const existing = await fetchMedicationRow(elder.id, medicationId, client);

    const sets = [];
    const values = [];
    for (const [key, column] of Object.entries(COLUMN_FOR)) {
      if (input[key] === undefined) continue;
      values.push(input[key]);
      sets.push(`${column} = $${values.length}`);
    }
    if (sets.length > 0) {
      values.push(medicationId);
      await client.query(
        `UPDATE medications SET ${sets.join(', ')}, updated_at = now() WHERE id = $${values.length}`,
        values
      );
    }

    if (input.schedule) {
      const next = {
        times: input.schedule.times ?? existing.times ?? [],
        daysOfWeek: input.schedule.daysOfWeek ?? existing.days_of_week ?? ['EVERY_DAY'],
        startDate: input.schedule.startDate ?? existing.start_date ?? localToday(elder.timezone),
        endDate:
          input.schedule.endDate === undefined ? existing.end_date : input.schedule.endDate,
        reminderEnabled: input.schedule.reminderEnabled ?? existing.reminder_enabled ?? true,
      };
      await client.query(
        `INSERT INTO schedule_rules
           (medication_id, times, days_of_week, start_date, end_date, reminder_enabled, effective_from)
         VALUES ($1, $2, $3, $4, $5, $6, now())
         ON CONFLICT (medication_id) DO UPDATE SET
           times = EXCLUDED.times, days_of_week = EXCLUDED.days_of_week,
           start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date,
           reminder_enabled = EXCLUDED.reminder_enabled,
           effective_from = now(), updated_at = now()`,
        [
          medicationId,
          JSON.stringify(next.times),
          JSON.stringify(next.daysOfWeek),
          next.startDate,
          next.endDate,
          next.reminderEnabled,
        ]
      );
      await clearFuturePendingDoses(medicationId, client);
    }

    await recordAudit(
      {
        actorUserId: actorId,
        action: 'MEDICATION_UPDATED',
        entityType: 'medication',
        entityId: medicationId,
        metadata: { fields: Object.keys(input) },
      },
      client
    );
    return toMedication(await fetchMedicationRow(elder.id, medicationId, client));
  };
  return db ? run(db) : withTransaction(run);
}

export async function setMedicationStatus(elder, medicationId, status, actorId) {
  return withTransaction(async (client) => {
    await fetchMedicationRow(elder.id, medicationId, client);
    await client.query(
      'UPDATE medications SET status = $1, updated_at = now() WHERE id = $2',
      [status, medicationId]
    );
    if (status === 'ACTIVE') {
      // Resuming: only doses from now on are expected.
      await client.query(
        'UPDATE schedule_rules SET effective_from = now(), updated_at = now() WHERE medication_id = $1',
        [medicationId]
      );
    } else {
      await clearFuturePendingDoses(medicationId, client);
    }
    await recordAudit(
      {
        actorUserId: actorId,
        action: `MEDICATION_${status}`,
        entityType: 'medication',
        entityId: medicationId,
      },
      client
    );
    return toMedication(await fetchMedicationRow(elder.id, medicationId, client));
  });
}

// For medicines added by mistake. Anything with a recorded dose is refused,
// because deleting it would erase health history.
export async function deleteMedication(elder, medicationId, actorId) {
  return withTransaction(async (client) => {
    const row = await fetchMedicationRow(elder.id, medicationId, client);
    if (row.has_history) {
      throw new HttpError(
        409,
        'HAS_HISTORY',
        'This medicine has doses in your history, so it can be removed but not deleted.'
      );
    }
    await client.query('DELETE FROM medications WHERE id = $1', [medicationId]);
    await recordAudit(
      {
        actorUserId: actorId,
        action: 'MEDICATION_DELETED',
        entityType: 'medication',
        entityId: medicationId,
        metadata: { name: row.name, strength: row.strength },
      },
      client
    );
    return { ok: true };
  });
}

export async function refillMedication(elder, medicationId, quantityAdded, actorId) {
  return withTransaction(async (client) => {
    await fetchMedicationRow(elder.id, medicationId, client);
    await client.query(
      `UPDATE medications
       SET quantity_remaining = COALESCE(quantity_remaining, 0) + $1, updated_at = now()
       WHERE id = $2`,
      [quantityAdded, medicationId]
    );
    await recordAudit(
      {
        actorUserId: actorId,
        action: 'MEDICATION_REFILLED',
        entityType: 'medication',
        entityId: medicationId,
        metadata: { quantityAdded },
      },
      client
    );
    return toMedication(await fetchMedicationRow(elder.id, medicationId, client));
  });
}

export async function refillAlerts(elderId) {
  const active = await listMedications(elderId, { status: 'ACTIVE' });
  return active
    .filter((m) => m.supply.refillAlert)
    .map((m) => ({
      medicationId: m.id,
      name: m.name,
      strength: m.strength,
      quantityRemaining: m.quantityRemaining,
      doseUnit: m.doseUnit,
      daysLeft: m.supply.daysLeft,
    }));
}
