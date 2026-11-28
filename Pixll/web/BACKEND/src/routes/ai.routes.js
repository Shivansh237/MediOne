import express from "express";

import {
  uploadPrescription,
  validatePrescriptionImage,
} from "../middleware/upload.middleware.js";

import {
  chatWithAssistant,
} from "../controllers/ai.controller.js";

const router = express.Router();

router.post(
  "/chat",
  uploadPrescription,
  validatePrescriptionImage,
  chatWithAssistant
);

export default router;