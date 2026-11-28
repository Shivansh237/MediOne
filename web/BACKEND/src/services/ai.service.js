
import {
  getGeminiClient,
  GEMINI_MODEL,
} from "../config/gemini.js";

import {
  MEDICINE_COMPANION_PROMPT,
} from "../utils/prompts.js";

import {
  AI_RESPONSE_SCHEMA,
} from "../utils/aiResponseSchema.js";


const MAX_HISTORY_MESSAGES = 10;
const MAX_MESSAGE_LENGTH = 3000;


// Prepare conversation history for Gemini.
const prepareHistory = (history = []) => {
  if (!Array.isArray(history)) {
    return [];
  }

  return history
    .filter((item) => {
      return (
        ["user", "assistant"].includes(item.role) &&
        typeof item.content === "string" &&
        item.content.trim().length > 0
      );
    })
    .slice(-MAX_HISTORY_MESSAGES)
    .map((item) => ({
      role: item.role === "assistant" ? "model" : "user",
      parts: [
        {
          text: item.content.slice(0, MAX_MESSAGE_LENGTH),
        },
      ],
    }));
};


// Validate the parsed model response.
const validateAIResponse = (data) => {
  if (
    !data ||
    typeof data !== "object" ||
    typeof data.reply !== "string" ||
    !Array.isArray(data.medicines) ||
    !data.scheduleDraft ||
    !Array.isArray(data.warnings)
  ) {
    const error = new Error(
      "The AI returned an invalid response format."
    );

    error.status = 502;
    throw error;
  }

  // Never let an AI-generated schedule bypass user approval.
  const requiresApproval =
    data.scheduleDraft.status !== "not_requested";

  return {
    ...data,

    scheduleDraft: {
      ...data.scheduleDraft,
      userApprovalRequired: requiresApproval,
    },
  };
};


// Main AI service.
export const generateAssistantReply = async ({
  message,
  history = [],
  file = null,
}) => {
  const userMessage = String(message || "").trim();

  if (userMessage.length > MAX_MESSAGE_LENGTH) {
    const error = new Error("Message is too long.");
    error.status = 400;
    throw error;
  }

  if (!userMessage && !file) {
    const error = new Error(
      "Please enter a message or upload a prescription."
    );

    error.status = 400;
    throw error;
  }

  const ai = getGeminiClient();

  const currentMessageParts = [];


  // Attach prescription image when provided.
  if (file) {
    currentMessageParts.push({
      inlineData: {
        mimeType: file.mimetype,
        data: file.buffer.toString("base64"),
      },
    });
  }


  // Add current text message.
  currentMessageParts.push({
    text:
      userMessage ||
      "Please carefully read this prescription. Extract only information that is clearly visible. Identify uncertain and unreadable fields.",
  });


  // Combine history and current input.
  const contents = [
    ...prepareHistory(history),

    {
      role: "user",
      parts: currentMessageParts,
    },
  ];


  // Generate structured AI response.
  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,

    contents,

    config: {
      systemInstruction: MEDICINE_COMPANION_PROMPT,

      responseMimeType: "application/json",
      responseJsonSchema: AI_RESPONSE_SCHEMA,

      maxOutputTokens: 1800,
    },
  });


  const rawText = response.text?.trim();

  if (!rawText) {
    const error = new Error(
      "The AI assistant returned an empty response."
    );

    error.status = 502;
    throw error;
  }


  // Parse Gemini's JSON output.
  let parsedResponse;

  try {
    parsedResponse = JSON.parse(rawText);
  } catch {
    const error = new Error(
      "The AI assistant returned an unreadable response."
    );

    error.status = 502;
    throw error;
  }


  return validateAIResponse(parsedResponse);
};
