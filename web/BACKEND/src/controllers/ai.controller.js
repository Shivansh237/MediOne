import { generateAssistantReply } from "../services/ai.service.js";

export const chatWithAssistant = async (req, res, next) => {
  try {
    const message =
      typeof req.body.message === "string"
        ? req.body.message.trim()
        : "";

    // Parse conversation history sent through FormData.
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
        message: "Message is too long. Please keep it under 3000 characters.",
      });
    }

    // A text message or an uploaded prescription is required.
    if (!message && !req.file) {
      return res.status(400).json({
        message: "Please enter a message or upload a prescription.",
      });
    }

    // Delegate the actual Gemini processing to the service.
    const reply = await generateAssistantReply({
      message,
      history,
      file: req.file || null,
    });

    return res.status(200).json({
      reply,
    });

  } catch (error) {
    next(error);
  }
};