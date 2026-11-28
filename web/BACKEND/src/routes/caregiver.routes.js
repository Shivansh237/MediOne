import { Router } from 'express';
import { query } from '../lib/db.js';
import { z } from 'zod';
import { getDashboard } from '../services/dose-service.js';
import { acceptInvite, unlink } from '../services/family-service.js';
import { validate } from '../middleware/validate.js';
import { linkLimiter } from '../middleware/rate-limits.js';

const router = Router();

// Summary of every elder linked to this caregiver: today's progress, missed
// doses and refill alerts. Only elders who are linked show up here.
router.get('/elders', async (req, res) => {
  const { rows } = await query(
    `SELECT u.id, u.display_name, u.timezone, u.routine, u.settings,
            u.phone, u.emergency_contact_name, u.emergency_contact_phone
     FROM care_relationships r JOIN users u ON u.id = r.elder_id
     WHERE r.caregiver_id = $1 AND r.active AND u.active
     ORDER BY u.display_name`,
    [req.user.id]
  );

  const elders = await Promise.all(
    rows.map(async (row) => {
      const elder = {
        id: row.id,
        displayName: row.display_name,
        timezone: row.timezone,
        routine: row.routine,
        settings: row.settings,
      };
      const today = await getDashboard(elder);
      return {
        id: row.id,
        displayName: row.display_name,
        phone: row.phone,
        today: {
          date: today.date,
          progress: today.progress,
          nextDose: today.nextDose,
          missed: today.doses.filter((d) => d.status === 'MISSED'),
          doses: today.doses,
        },
        refillAlerts: today.refillAlerts,
        adherence: today.adherence,
      };
    })
  );

  res.json(elders);
});

// Link to an elder with the code they shared.
router.post('/link', linkLimiter, validate(z.object({ code: z.string().trim().min(1).max(20) })), async (req, res) => {
  res.status(201).json(await acceptInvite(req.user.id, req.valid.body.code));
});

router.delete('/elders/:elderId', async (req, res) => {
  const elderId = z.string().uuid().parse(req.params.elderId);
  await unlink({ caregiverId: req.user.id, elderId, actorId: req.user.id });
  res.json({ ok: true });
});

export default router;
