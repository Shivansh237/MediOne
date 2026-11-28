import { z } from 'zod';
import { query, withTransaction } from '../lib/db.js';
import { HttpError, notFound } from '../lib/errors.js';
import { checkSchedule } from '../lib/safety-rules.js';
import { guessFoodTiming, parseDose, suggestTimes } from '../lib/schedule-suggest.js';
import { recordAudit } from './audit-service.js';
import {
  createMedication,
  FOOD_TIMINGS,
  listMedications,
  updateMedication,
} from './medication-service.js';

// The boundary between the AI and the user's real schedule:
//   AI reply -> pending draft (here) -> user confirms times -> approve -> medicines.
// Nothing the model returns is written to medications until approve() runs
// for a signed-in elder or their linked caregiver.

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour time like 08:30');
const DAYS = ['EVERY_DAY', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

const entryBase = {
  index: z.number().int().min(0),
  include: z.boolean().default(true),
  name: z.string().trim().min(1).max(120),
  strength: z.string().trim().max(60).nullable().optional(),
  doseQuantity: z.coerce.number().positive().max(100).default(1),
  doseUnit: z.string().trim().min(1).max(30).default('tablet'),
  instructions: z.string().trim().max(500).default(''),
  foodTiming: z.enum(FOOD_TIMINGS).default('any'),
  daysOfWeek: z.array(z.enum(DAYS)).min(1).default(['EVERY_DAY']),
  quantityRemaining: z.coerce.number().min(0).max(100000).nullable().optional(),
  updateExisting: z.boolean().default(true),
};

export const checkDraftSchema = z.object({
  entries: z.array(z.object({ ...entryBase, times: z.array(time).max(8).default([]) })).min(1),
});

export const approveDraftSchema = z.object({
  entries: z
    .array(
      z.object({
        ...entryBase,
        times: z.array(time).max(8),
      })
    )
    .min(1),
});

function toDraft(row) {
  return {
    id: row.id,
    elderId: row.elder_id,
    status: row.status,
    aiStatus: row.draft_json.aiStatus,
    entries: row.draft_json.entries,
    rationale: row.rationale_json,
    warnings: row.warnings_json,
    missingInformation: row.missing_info_json,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    approvedAt: row.approved_at,
  };
}

const sameName = (a = '', b = '') => a.trim().toLowerCase() === b.trim().toLowerCase();

export async function createDraftFromAi(elder, actorId, aiResult) {
  const draft = aiResult?.scheduleDraft;
  if (!draft || !['proposed', 'incomplete'].includes(draft.status) || !draft.entries?.length) {
    return null;
  }

  const active = await listMedications(elder.id, { status: 'ACTIVE' });
  const extracted = Array.isArray(aiResult.medicines) ? aiResult.medicines : [];

  const entries = draft.entries.slice(0, 12).map((entry, index) => {
    const fromRx = extracted.find((m) => sameName(m.name, entry.medicineName)) || {};
    const match = active.find((m) => sameName(m.name, entry.medicineName));
    const suggestion = suggestTimes({ ...entry, instructions: fromRx.instructions }, elder.routine);
    const dose = parseDose(entry.dosage || fromRx.dosage);
    const text = [entry.timing, entry.frequency, fromRx.instructions].filter(Boolean).join(' ');

    return {
      index,
      medicineName: entry.medicineName,
      strength: fromRx.strength || match?.strength || '',
      dosage: entry.dosage,
      frequency: entry.frequency,
      timing: entry.timing,
      duration: entry.duration,
      instructions: fromRx.instructions || match?.instructions || '',
      sourceEvidence: entry.sourceEvidence,
      confidence: fromRx.confidence || 'clear',
      doseQuantity: match?.doseQuantity ?? dose.quantity,
      doseUnit: match?.doseUnit ?? dose.unit,
      foodTiming: guessFoodTiming(text) !== 'any' ? guessFoodTiming(text) : match?.foodTiming || 'any',
      suggestedTimes: suggestion.times,
      suggestionBasis: suggestion.basis,
      suggestionReason: suggestion.reason,
      matchedMedicationId: match?.id ?? null,
      matchedTimes: match?.schedule?.times ?? null,
    };
  });

  const { rows } = await query(
    `INSERT INTO ai_schedule_drafts
       (elder_id, requested_by_user_id, draft_json, rationale_json, warnings_json, missing_info_json)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [
      elder.id,
      actorId,
      JSON.stringify({ aiStatus: draft.status, entries }),
      JSON.stringify(entries.map((e) => ({ medicineName: e.medicineName, evidence: e.sourceEvidence }))),
      JSON.stringify(aiResult.warnings ?? []),
      JSON.stringify(draft.missingInformation ?? []),
    ]
  );
  await recordAudit({
    actorUserId: actorId,
    action: 'DRAFT_CREATED',
    entityType: 'ai_schedule_draft',
    entityId: rows[0].id,
    metadata: { entries: entries.length, aiStatus: draft.status },
  });

  const result = toDraft(rows[0]);
  result.flags = buildFlags(
    entries.map((e) => ({
      ...e,
      name: e.medicineName,
      times: e.suggestedTimes,
      updateExisting: true,
      include: true,
    })),
    result.entries,
    active
  );
  return result;
}

export async function listDrafts(elderId, status = 'PENDING') {
  await expireOldDrafts(elderId);
  const { rows } = await query(
    `SELECT * FROM ai_schedule_drafts WHERE elder_id = $1 AND status = $2
     ORDER BY created_at DESC LIMIT 20`,
    [elderId, status]
  );
  return rows.map(toDraft);
}

async function expireOldDrafts(elderId) {
  await query(
    `UPDATE ai_schedule_drafts SET status = 'EXPIRED'
     WHERE elder_id = $1 AND status = 'PENDING' AND expires_at <= now()`,
    [elderId]
  );
}

async function fetchDraft(elderId, draftId, db = { query }, lock = false) {
  const { rows } = await db.query(
    `SELECT * FROM ai_schedule_drafts WHERE id = $1 AND elder_id = $2 ${lock ? 'FOR UPDATE' : ''}`,
    [draftId, elderId]
  );
  if (!rows[0]) throw notFound('Draft');
  return rows[0];
}

export async function getDraft(elderId, draftId) {
  await expireOldDrafts(elderId);
  return toDraft(await fetchDraft(elderId, draftId));
}

function buildFlags(confirmed, draftEntries, active) {
  const plan = [];
  const updating = new Set();
  for (const entry of confirmed) {
    if (!entry.include) continue;
    const original = draftEntries[entry.index] || {};
    const replaces = entry.updateExisting && original.matchedMedicationId;
    if (replaces) updating.add(original.matchedMedicationId);
    plan.push({
      name: entry.name,
      times: entry.times,
      foodTiming: entry.foodTiming,
      instructions: entry.instructions,
      confidence: original.confidence,
      replacesTimes: replaces ? original.matchedTimes : null,
    });
  }
  const unchanged = active
    .filter((m) => !updating.has(m.id))
    .map((m) => ({
      name: m.name,
      times: m.schedule?.times ?? [],
      foodTiming: m.foodTiming,
      instructions: m.instructions,
    }));
  return checkSchedule(plan, unchanged);
}

function assertPending(row) {
  if (row.status !== 'PENDING') {
    throw new HttpError(409, 'DRAFT_CLOSED', `This draft was already ${row.status.toLowerCase()}.`);
  }
  if (+new Date(row.expires_at) <= Date.now()) {
    throw new HttpError(410, 'DRAFT_EXPIRED', 'This draft has expired. Ask the assistant again.');
  }
}

export async function checkDraft(elder, draftId, entries) {
  const row = await fetchDraft(elder.id, draftId);
  const active = await listMedications(elder.id, { status: 'ACTIVE' });
  return buildFlags(entries, row.draft_json.entries, active);
}

export async function approveDraft(elder, draftId, entries, actorId) {
  const included = entries.filter((e) => e.include);
  if (included.length === 0) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Choose at least one medicine to save.');
  }
  const missingTimes = included.find((e) => e.times.length === 0);
  if (missingTimes) {
    throw new HttpError(400, 'VALIDATION_ERROR', `Choose a time for ${missingTimes.name}.`);
  }

  const activeBefore = await listMedications(elder.id, { status: 'ACTIVE' });

  return withTransaction(async (client) => {
    const row = await fetchDraft(elder.id, draftId, client, true);
    assertPending(row);
    const draftEntries = row.draft_json.entries;

    const saved = [];
    for (const entry of included) {
      const original = draftEntries[entry.index];
      if (!original) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'A medicine in this draft no longer matches.');
      }
      const schedule = { times: [...new Set(entry.times)].sort(), daysOfWeek: entry.daysOfWeek };

      if (entry.updateExisting && original.matchedMedicationId) {
        // Existing medicine: only its timing changes. The dose stays as saved.
        saved.push(
          await updateMedication(
            elder,
            original.matchedMedicationId,
            { foodTiming: entry.foodTiming, instructions: entry.instructions || undefined, schedule },
            actorId,
            client
          )
        );
      } else {
        saved.push(
          await createMedication(
            elder,
            {
              name: entry.name,
              strength: entry.strength || null,
              doseQuantity: entry.doseQuantity,
              doseUnit: entry.doseUnit,
              instructions: entry.instructions,
              foodTiming: entry.foodTiming,
              quantityRemaining: entry.quantityRemaining ?? null,
              schedule: { ...schedule, reminderEnabled: true },
            },
            actorId,
            client,
            'ai_draft'
          )
        );
      }
    }

    await client.query(
      `UPDATE ai_schedule_drafts
       SET status = 'APPROVED', approved_by_user_id = $1, approved_at = now()
       WHERE id = $2`,
      [actorId, draftId]
    );
    await recordAudit(
      {
        actorUserId: actorId,
        action: 'DRAFT_APPROVED',
        entityType: 'ai_schedule_draft',
        entityId: draftId,
        metadata: { medicines: saved.map((m) => ({ id: m.id, name: m.name, times: m.schedule?.times })) },
      },
      client
    );

    return { medications: saved, flags: buildFlags(entries, draftEntries, activeBefore) };
  });
}

export async function discardDraft(elder, draftId, actorId) {
  return withTransaction(async (client) => {
    const row = await fetchDraft(elder.id, draftId, client, true);
    assertPending(row);
    await client.query(`UPDATE ai_schedule_drafts SET status = 'DISCARDED' WHERE id = $1`, [draftId]);
    await recordAudit(
      { actorUserId: actorId, action: 'DRAFT_DISCARDED', entityType: 'ai_schedule_draft', entityId: draftId },
      client
    );
    return { ok: true };
  });
}
