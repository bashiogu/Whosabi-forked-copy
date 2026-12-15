
const mongoose = require("mongoose");

// Keep generated service copy linked to its existing service until approval.
const serviceDescriptionDraftSchema = new mongoose.Schema(
  {
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Service",
      required: true,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 2000,
      required: true,
    },
  },
  {
    _id: false,
  }
);

// Keep each generated portfolio caption linked to its uploaded work sample.
const portfolioCaptionDraftSchema = new mongoose.Schema(
  {
    portfolioItemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Portfolio",
      required: true,
    },

    caption: {
      type: String,
      trim: true,
      maxlength: 1000,
      required: true,
    },
  },
  {
    _id: false,
  }
);

// Keep all generated copy separate from live fields until provider approval.
const aiProfileDraftSchema = new mongoose.Schema(
  {
    bio: {
      type: String,
      trim: true,
      maxlength: 1000,
      required: true,
    },

    serviceDescriptions: {
      type: [serviceDescriptionDraftSchema],
      default: [],
    },

    portfolioCaptions: {
      type: [portfolioCaptionDraftSchema],
      default: [],
    },

    generatedAt: {
      type: Date,
      required: true,
    },
  },
  {
    _id: false,
  }
);

const providerSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    businessName: {
      type: String,
      trim: true,
      required: true,
    },

    bio: {
      type: String,
      trim: true,
      maxlength: 1000,
      required: true,
    },

    // Hide unapproved AI copy from ordinary provider queries and public responses.
    aiProfileDraft: {
      type: aiProfileDraftSchema,
      default: undefined,
      select: false,
    },

    location: {
      country: {
        type: String,
        default: "Nigeria",
      },

      state: {
        type: String,
        required: true,
      },

      city: {
        type: String,
        required: true,
      },

      area: {
        type: String,
        trim: true,
      },
    },

    experience: {
      type: Number,
      min: 0,
      required: true,
    },

    skills: {
      type: [String],
      default: [],
    },

    categories: {
      type: [String],
      default: [],
    },

    providerCategory: {
      type: String,
      enum: ["artisan", "digital_freelancer"],
      required: true,
      lowercase: true,
      trim: true,
    },

    verificationStatus: {
      type: String,
      enum: ["draft", "pending", "approved", "rejected", "suspended"],
      default: "draft",
    },

    identityVerificationStatus: {
      type: String,
      enum: ["not_submitted", "pending", "approved", "rejected"],
      default: "not_submitted",
    },

    verificationReason: {
      type: String,
      default: "",
    },

    isAvailable: {
      type: Boolean,
      default: true,
    },

    averageRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },

    totalReviews: {
      type: Number,
      default: 0,
      min: 0,
    },

    payoutAccount: {
      bankCode: {
        type: String,
        default: null,
        select: false,
      },
      accountNumber: {
        type: String,
        default: null,
        select: false,
      },
      accountName: {
        type: String,
        trim: true,
        default: null,
        select: false,
      },
      recipientCode: {
        type: String,
        default: null,
        select: false,
      },
      status: {
        type: String,
        enum: ["not_setup", "pending", "verified", "failed"],
        default: "not_setup",
      },
    },
  },
  {
    timestamps: true,
  }
);

// Index for provider discovery
providerSchema.index({
  "location.state": 1,
  "location.city": 1,
});

providerSchema.index({
  verificationStatus: 1,
});

const Provider = mongoose.model("Provider", providerSchema);

module.exports = Provider;
