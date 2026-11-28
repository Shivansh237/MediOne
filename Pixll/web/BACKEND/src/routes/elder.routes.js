import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { aiLimiter } from '../middleware/rate-limits.js';
import { uploadPrescription, validatePrescriptionImage } from '../middleware/upload.middleware.js';
import { badRequest, forbidden } from '../lib/errors.js';
import { localToday } from '../lib/time.js';
import {
  createMedication,
  createMedicationSchema,
  deleteMedication,
  getMedication,
  listMedications,
  listQuerySchema,
  MEDICATION_STATUSES,
  refillMedication,
  setMedicationStatus,
  updateMedication,
  updateMedicationSchema,
} from '../services/medication-service.js';
import {
  getAdherence,
  getDashboard,
  getDosesForDate,
  getHistory,
  logDose,
  syncDoseActions,
} from '../services/dose-service.js';
import {
  approveDraft,
  approveDraftSchema,
  checkDraft,
  checkDraftSchema,
  discardDraft,
  getDraft,
  listDrafts,
} from '../services/draft-service.js';
import { chatAboutMedicines } from '../services/assistant-service.js';
import { createInvite, listFamily, unlink } from '../services/family-service.js';

// Mounted at /api/elders/:elderId behind requireAuth + requireElderAccess,
// so req.elder is always the elder whose records are being read or changed.
const router = Router({ mergeParams: true });

// Family members can look, not touch: everything except reading is the
// elder's alone.
router.use((req, res, next) => {
  if (req.user.role === 'CAREGIVER' && req.method !== 'GET' && req.method !== 'HEAD') {
    return next(forbidden('Family members can see this, but only the account owner can change it.'));
  }
  next();
});

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const uuid = z.string().uuid();

router.get('/dashboard', async (req, res) => {
  res.json(await getDashboard(req.elder));
});

// Medicines
router.get('/medications', validate(listQuerySchema, 'query'), async (req, res) => {
  res.json(await listMedications(req.elder.id, req.valid.query));
});

router.post('/medications', validate(createMedicationSchema), async (req, res) => {
  res.status(201).json(await createMedication(req.elder, req.valid.body, req.user.id));
});

router.get('/medications/:medicationId', async (req, res) => {
  res.json(await getMedication(req.elder.id, uuid.parse(req.params.medicationId)));
});

router.patch('/medications/:medicationId', validate(updateMedicationSchema), async (req, res) => {
  const id = uuid.parse(req.params.medicationId);
  res.json(await updateMedication(req.elder, id, req.valid.body, req.user.id));
});

router.patch(
  '/medications/:medicationId/status',
  validate(z.object({ status: z.enum(MEDICATION_STATUSES) })),
  async (req, res) => {
    const id = uuid.parse(req.params.medicationId);
    res.json(await setMedicationStatus(req.elder, id, req.valid.body.status, req.user.id));
  }
);

router.delete('/medications/:medicationId', async (req, res) => {
  const id = uuid.parse(req.params.medicationId);
  res.json(await deleteMedication(req.elder, id, req.user.id));
});

router.post(
  '/medications/:medicationId/refill',
  validate(z.object({ quantityAdded: z.coerce.number().positive().max(10000) })),
  async (req, res) => {
    const id = uuid.parse(req.params.medicationId);
    res.json(await refillMedication(req.elder, id, req.valid.body.quantityAdded, req.user.id));
  }
);

// Doses
router.get('/doses', validate(z.object({ date: isoDate.optional() }), 'query'), async (req, res) => {
  const date = req.valid.query.date ?? localToday(req.elder.timezone);
  res.json({ date, doses: await getDosesForDate(req.elder, date) });
});

const doseAction = {
  status: z.enum(['TAKEN', 'SKIPPED', 'PENDING']),
  idempotencyKey: z.string().min(8).max(100).optional(),
  source: z.enum(['app', 'notification', 'voice', 'caregiver', 'offline_sync']).optional(),
  loggedAt: z.string().datetime({ offset: true }).optional(),
  note: z.string().max(300).optional(),
};

router.post('/doses/sync', validate(z.object({
  actions: z
    .array(z.object({ ...doseAction, medicationId: uuid, scheduledForUtc: z.string().datetime({ offset: true }) }))
    .max(200),
})), async (req, res) => {
  res.json({ results: await syncDoseActions(req.elder, req.valid.body.actions, req.user.id) });
});

router.post('/doses/:doseId', validate(z.object(doseAction)), async (req, res) => {
  const id = uuid.parse(req.params.doseId);
  res.json(await logDose(req.elder, id, req.valid.body, req.user.id));
});

router.get(
  '/history',
  validate(
    z.object({
      from: isoDate.optional(),
      to: isoDate.optional(),
      status: z.enum(['TAKEN', 'SKIPPED', 'MISSED', 'PENDING']).optional(),
      medicationId: uuid.optional(),
    }),
    'query'
  ),
  async (req, res) => {
    const { from, to } = req.valid.query;
    if (from && to && from > to) throw badRequest('"from" must be before "to".');
    if (from && to && (new Date(to) - new Date(from)) / 864e5 > 62) {
      throw badRequest('Choose a range of at most 62 days.');
    }
    res.json(await getHistory(req.elder, req.valid.query));
  }
);

router.get(
  '/adherence',
  validate(z.object({ days: z.coerce.number().int().min(1).max(31).default(7) }), 'query'),
  async (req, res) => {
    res.json(await getAdherence(req.elder, req.valid.query.days));
  }
);

// AI assistant: same request format as /api/ai/chat (message, history,
// prescription), but the app's saved medicines are given as context and any
// schedule proposal is stored as a pending draft.
router.post('/assistant/chat', aiLimiter, uploadPrescription, validatePrescriptionImage, async (req, res) => {
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  let history = [];
  if (req.body?.history) {
    try {
      history = typeof req.body.history === 'string' ? JSON.parse(req.body.history) : req.body.history;
    } catch {
      throw badRequest('Invalid conversation history.');
    }
  }
  if (!Array.isArray(history)) throw badRequest('Conversation history must be a list.');
  if (message.length > 3000) throw badRequest('Message is too long. Keep it under 3000 characters.');
  if (!message && !req.file) throw badRequest('Please type a message or add a prescription photo.');

  res.json(
    await chatAboutMedicines({
      elder: req.elder,
      actorId: req.user.id,
      message,
      history,
      file: req.file ?? null,
    })
  );
});

// Drafts
router.get('/drafts', async (req, res) => {
  res.json(await listDrafts(req.elder.id));
});

router.get('/drafts/:draftId', async (req, res) => {
  res.json(await getDraft(req.elder.id, uuid.parse(req.params.draftId)));
});

router.post('/drafts/:draftId/check', validate(checkDraftSchema), async (req, res) => {
  const id = uuid.parse(req.params.draftId);
  res.json({ flags: await checkDraft(req.elder, id, req.valid.body.entries) });
});

router.post('/drafts/:draftId/approve', validate(approveDraftSchema), async (req, res) => {
  const id = uuid.parse(req.params.draftId);
  res.json(await approveDraft(req.elder, id, req.valid.body.entries, req.user.id));
});

router.post('/drafts/:draftId/discard', async (req, res) => {
  res.json(await discardDraft(req.elder, uuid.parse(req.params.draftId), req.user.id));
});

// Family: only the elder decides who can see their day.
function elderOnly(req) {
  if (req.user.role !== 'ELDER') throw forbidden('Only the account owner can manage family access.');
}

router.get('/family', async (req, res) => {
  elderOnly(req);
  res.json({ caregivers: await listFamily(req.elder.id) });
});

router.post('/family/invite', async (req, res) => {
  elderOnly(req);
  res.status(201).json(await createInvite(req.elder, req.user.id));
});

router.delete('/family/:caregiverId', async (req, res) => {
  elderOnly(req);
  const caregiverId = uuid.parse(req.params.caregiverId);
  await unlink({ caregiverId, elderId: req.elder.id, actorId: req.user.id });
  res.json({ ok: true });
});

export default router;
