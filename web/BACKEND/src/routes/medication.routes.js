import { Router } from 'express';
import { requireAuth } from '../middleware/require-auth.js';
import {
  listMedications,
  createMedication,
  updateMedication,
  deleteMedication,
} from '../controllers/medication.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/', listMedications);
router.post('/', createMedication);
router.patch('/:id', updateMedication);
router.delete('/:id', deleteMedication);

export default router;
