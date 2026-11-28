import {
  getGeminiClient,
  GEMINI_MODEL,
} from "../config/gemini.js";

import {
  MEDICINE_COMPANION_PROMPT,
} from "../utils/prompts.js";


const MAX_HISTORY_MESSAGES = 10;
const MAX_MESSAGE_LENGTH = 3000;


// Convert frontend conversation history into Gemini format.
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


// Main Gemini service.
export const generateAssistantReply = async ({
  message,
  history = [],
  file = null,
}) => {

  const userMessage = String(message || "").trim();

  // Ensure that the user has provided some input.
  if (!userMessage && !file) {
    throw new Error("Please enter a message or upload a prescription.");
  }

  const ai = getGeminiClient();

  const currentMessageParts = [];


  // Attach prescription image if provided.
  if (file) {
    currentMessageParts.push({
      inlineData: {
        mimeType: file.mimetype,
        data: file.buffer.toString("base64"),
      },
    });
  }


  // Add user's text.
  currentMessageParts.push({
    text:
      userMessage ||
      "Please carefully read this prescription and explain the information that is clearly visible.",
  });


  // Combine previous conversation and current message.
  const contents = [
    ...prepareHistory(history),

    {
      role: "user",
      parts: currentMessageParts,
    },
  ];


  // Send request to Gemini.
  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,

    contents,

    config: {
      systemInstruction: MEDICINE_COMPANION_PROMPT,
      maxOutputTokens: 1200,
    },
  });


  const reply = response.text?.trim();

  if (!reply) {
    throw new Error("The AI assistant returned an empty response.");
  }

  return reply;
};