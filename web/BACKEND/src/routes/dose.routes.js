import { Router } from 'express';
import { requireAuth } from '../middleware/require-auth.js';
import {
  getTodayDoses,
  updateDoseStatus,
  getAdherenceSummary,
} from '../controllers/dose.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/today', getTodayDoses);
router.patch('/:id/status', updateDoseStatus);
router.get('/adherence/summary', getAdherenceSummary);

export default router;
