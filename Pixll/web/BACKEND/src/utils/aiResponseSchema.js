
export const AI_RESPONSE_SCHEMA = {
  type: "object",

  properties: {
    reply: {
      type: "string",
      description: "A simple, friendly response to the user's latest message."
    },

    intent: {
      type: "string",
      enum: [
        "general_chat",
        "prescription_extraction",
        "schedule_request",
        "interaction_question",
        "other"
      ]
    },

    medicines: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          strength: { type: "string" },
          dosage: { type: "string" },
          frequency: { type: "string" },
          timing: { type: "string" },
          duration: { type: "string" },
          instructions: { type: "string" },
          sourceEvidence: {
            type: "string",
            description: "Exact supporting text from the prescription or user message."
          },
          confidence: {
            type: "string",
            enum: ["clear", "uncertain", "unreadable", "not_available"]
          }
        },
        required: [
          "name",
          "strength",
          "dosage",
          "frequency",
          "timing",
          "duration",
          "instructions",
          "sourceEvidence",
          "confidence"
        ],
        additionalProperties: false
      }
    },

    scheduleDraft: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: ["not_requested", "incomplete", "proposed"]
        },

        entries: {
          type: "array",
          items: {
            type: "object",
            properties: {
              medicineName: { type: "string" },
              dosage: { type: "string" },
              frequency: { type: "string" },
              timing: { type: "string" },
              duration: { type: "string" },
              sourceEvidence: { type: "string" }
            },
            required: [
              "medicineName",
              "dosage",
              "frequency",
              "timing",
              "duration",
              "sourceEvidence"
            ],
            additionalProperties: false
          }
        },

        missingInformation: {
          type: "array",
          items: { type: "string" }
        },

        userApprovalRequired: {
          type: "boolean"
        }
      },
      required: [
        "status",
        "entries",
        "missingInformation",
        "userApprovalRequired"
      ],
      additionalProperties: false
    },

    warnings: {
      type: "array",
      items: {
        type: "object",
        properties: {
          category: {
            type: "string",
            enum: [
              "potential_interaction_review",
              "prescription_uncertainty",
              "general_precaution",
              "urgent_symptom",
              "other"
            ]
          },
          message: { type: "string" },
          recommendedAction: { type: "string" }
        },
        required: [
          "category",
          "message",
          "recommendedAction"
        ],
        additionalProperties: false
      }
    },

    missingInformation: {
      type: "array",
      items: { type: "string" }
    },

    requiresProfessionalReview: {
      type: "boolean"
    }
  },

  required: [
    "reply",
    "intent",
    "medicines",
    "scheduleDraft",
    "warnings",
    "missingInformation",
    "requiresProfessionalReview"
  ],

  additionalProperties: false
};
