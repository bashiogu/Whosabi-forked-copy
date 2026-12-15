const mongoose = require("mongoose");

const aiLogSchema = new mongoose.Schema(
  {
    // Associate this chat record with the user who made the request.
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Keep the original request, with a size limit for safe, predictable storage.
    prompt: {
      type: String,
      required: true,
      trim: true,
      maxLength: 2000,
    },

    // Save the assistant's final reply rather than any hidden model reasoning.
    response: {
      type: String,
      required: true,
      maxLength: 4000,
    },

    // Store provider records actually returned by the grounded database search.
    provider_ids_returned: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Provider",
        },
      ],
      default: [],
    },
  },
  {
    // Automatically record when this chat log was created or last updated.
    timestamps: true,
    // Use the PRD's exact collection name instead of Mongoose's inferred name.
    collection: "ai_logs",
  }
);

// Register the schema as the reusable AiLog model.
const AiLog = mongoose.model("AiLog", aiLogSchema);

module.exports = AiLog;
