
import {
  generateAssistantReply,
} from "../services/ai.service.js";


export const chatWithAssistant = async (req, res, next) => {
  try {
    const message =
      typeof req.body.message === "string"
        ? req.body.message.trim()
        : "";

    // Parse frontend conversation history.
    let history = [];

    if (req.body.history) {
      try {
        history = JSON.parse(req.body.history);
      } catch {
        return res.status(400).json({
          message: "Invalid conversation history.",
        });
      }
    }

    if (!Array.isArray(history)) {
      return res.status(400).json({
        message: "Conversation history must be an array.",
      });
    }

    if (message.length > 3000) {
      return res.status(400).json({
        message: "Message is too long. Keep it under 3000 characters.",
      });
    }

    if (!message && !req.file) {
      return res.status(400).json({
        message: "Please enter a message or upload a prescription.",
      });
    }

    // Call AI service.
    const result = await generateAssistantReply({
      message,
      history,
      file: req.file || null,
    });

    // Return structured response.
    // Existing frontend can continue reading result.reply.
    return res.status(200).json(result);

  } catch (error) {
    next(error);
  }
};
