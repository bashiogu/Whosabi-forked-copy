const mongoose = require("mongoose");
const Provider = require("../models/provider.models");
const Service = require("../models/service.models");
const Portfolio = require("../models/portfolio.models");
const {
  client: paystack,
  isTestModeConfigured,
} = require("../configs/paystack");

// Create provider profile
const createProviderProfile = async (req, res) => {
  try {
    const {
      businessName,
      bio,
      location,
      experience,
      skills,
      categories,
      providerCategory,
    } = req.body;

    if (!["artisan", "digital_freelancer"].includes(providerCategory)) {
      return res.status(400).json({
        success: false,
        message: "Please select either artisan or digital_freelancer.",
      });
    }


    // Check if the user already has a provider profile
    const existingProvider = await Provider.findOne({
      user: req.user._id,
    });

    if (existingProvider) {
      return res.status(409).json({
        success: false,
        message: "You already have a provider profile.",
      });
    }

    const provider = await Provider.create({
      user: req.user._id,
      businessName,
      bio,
      location,
      experience,
      skills,
      categories,
      providerCategory,
      verificationStatus: "draft",
    });

    return res.status(201).json({
      success: true,
      message: "Provider profile created successfully.",
      data: { provider },
    });
  } catch (error) {
    console.error("Create provider profile error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create provider profile.",
    });
  }
};

const getMyProviderProfile = async (req, res) => {
  try {
    const provider = await Provider.findOne({
      user: req.user._id,
    }).select("+aiProfileDraft");

    if (!provider) {
      return res.status(404).json({
        success: false,
        message: "Provider profile not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Provider profile retrieved successfully.",
      data: { provider },
    });
  } catch (error) {
    console.error("Get provider profile error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve provider profile.",
    });
  }
};

const getPublicProviderProfile = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.providerId)) {
      return res.status(400).json({
        success: false,
        message: "Provider ID is invalid.",
      });
    }

    // Expose only approved provider records and explicitly selected public fields.
    const provider = await Provider.findOne({
      _id: req.params.providerId,
      verificationStatus: "approved",
    }).select(
      "_id businessName bio location experience skills categories providerCategory verificationStatus isAvailable averageRating totalReviews",
    );

    if (!provider) {
      return res.status(404).json({
        success: false,
        message: "Approved provider profile not found.",
      });
    }

    const [services, portfolioItems] = await Promise.all([
      Service.find({ provider: provider._id, isActive: true })
        .select("_id title description category price pricingType estimatedDuration")
        .sort({ createdAt: -1 }),
      Portfolio.find({ provider: provider._id })
        .select("_id title description imageUrl category createdAt")
        .sort({ createdAt: -1 }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        provider: {
          id: provider._id,
          businessName: provider.businessName,
          bio: provider.bio,
          location: provider.location,
          experience: provider.experience,
          skills: provider.skills,
          categories: provider.categories,
          providerCategory: provider.providerCategory,
          verificationStatus: provider.verificationStatus,
          availability:
            typeof provider.isAvailable === "boolean"
              ? provider.isAvailable
              : null,
          rating: provider.totalReviews > 0 ? provider.averageRating : null,
          ratingCount: provider.totalReviews,
        },
        services,
        portfolioItems,
      },
    });
  } catch (error) {
    console.error("Get public provider profile error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve the provider profile.",
    });
  }
};


const updateMyProviderProfile = async (req, res) => {
  try {
    const {
      businessName,
      bio,
      location,
      experience,
      skills,
      categories,
      providerCategory,
      isAvailable,
    } = req.body;

    const provider = await Provider.findOne({
      user: req.user._id,
    });

    if (!provider) {
      return res.status(404).json({
        success: false,
        message: "Provider profile not found.",
      });
    }

    if (
      req.body.providerCategory !== undefined &&
      !["artisan", "digital_freelancer"].includes(req.body.providerCategory)
    ) {
      return res.status(400).json({
        success: false,
        message: "Provider category must be artisan or digital_freelancer.",
      });
    }

    if (businessName !== undefined) {
      provider.businessName = businessName;
    }

    if (bio !== undefined) {
      provider.bio = bio;
    }

    if (location !== undefined) {
      provider.location = {
        ...provider.location.toObject(),
        ...location,
      };
    }

    if (experience !== undefined) {
      provider.experience = experience;
    }

    if (skills !== undefined) {
      provider.skills = skills;
    }

    if (categories !== undefined) {
      provider.categories = categories;
    }

    if (providerCategory !== undefined) {
      provider.providerCategory = providerCategory;
    }

    if (isAvailable !== undefined) {
      provider.isAvailable = isAvailable;
    }

    await provider.save();

    return res.status(200).json({
      success: true,
      message: "Provider profile updated successfully.",
      data: { provider },
    });
  } catch (error) {
    console.error("Update provider profile error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update provider profile.",
    });
  }
};

const updateProviderProfileDraft = async (req, res) => {
  try {
    const provider = await Provider.findOne({
      user: req.user._id,
    }).select("+aiProfileDraft");

    if (!provider) {
      return res.status(404).json({
        success: false,
        message: "Provider profile not found.",
      });
    }

    const draft = provider.aiProfileDraft;
    if (!draft) {
      return res.status(409).json({
        success: false,
        message: "There is no AI profile draft to edit.",
      });
    }

    const allowedFields = new Set([
      "bio",
      "serviceDescriptions",
      "portfolioCaptions",
    ]);
    const suppliedFields = Object.keys(req.body);

    if (
      suppliedFields.length === 0 ||
      suppliedFields.some((field) => !allowedFields.has(field))
    ) {
      return res.status(400).json({
        success: false,
        message: "Provide draft bio, service description, or portfolio caption edits.",
      });
    }

    const serviceEdits = [];
    if (req.body.serviceDescriptions !== undefined) {
      const edits = req.body.serviceDescriptions;
      const ids = edits.map((edit) => String(edit.serviceId));
      if (new Set(ids).size !== ids.length) {
        return res.status(400).json({
          success: false,
          message: "Do not include duplicate service IDs.",
        });
      }

      for (const edit of edits) {
        const draftItem = draft.serviceDescriptions.find(
          (item) => item.serviceId.toString() === String(edit.serviceId),
        );
        if (!draftItem) {
          return res.status(400).json({
            success: false,
            message: "Service description edits must target generated draft items.",
          });
        }
        serviceEdits.push({ draftItem, description: edit.description.trim() });
      }
    }

    const portfolioEdits = [];
    if (req.body.portfolioCaptions !== undefined) {
      const edits = req.body.portfolioCaptions;
      const ids = edits.map((edit) => String(edit.portfolioItemId));
      if (new Set(ids).size !== ids.length) {
        return res.status(400).json({
          success: false,
          message: "Do not include duplicate portfolio item IDs.",
        });
      }

      for (const edit of edits) {
        const draftItem = draft.portfolioCaptions.find(
          (item) =>
            item.portfolioItemId.toString() === String(edit.portfolioItemId),
        );
        if (!draftItem) {
          return res.status(400).json({
            success: false,
            message: "Portfolio caption edits must target generated draft items.",
          });
        }
        portfolioEdits.push({ draftItem, caption: edit.caption.trim() });
      }
    }

    if (req.body.bio !== undefined) {
      draft.bio = req.body.bio.trim();
    }
    serviceEdits.forEach(({ draftItem, description }) => {
      draftItem.description = description;
    });
    portfolioEdits.forEach(({ draftItem, caption }) => {
      draftItem.caption = caption;
    });

    await provider.save();

    return res.status(200).json({
      success: true,
      message: "Profile draft updated. Review it before approval.",
      data: { draft },
    });
  } catch (error) {
    console.error("Update provider profile draft error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update the profile draft.",
    });
  }
};

const approveProviderProfileDraft = async (req, res) => {
  let session;
  let publishedProfile;

  try {
    // Keep all published copy atomic; this transaction requires a replica-set-capable MongoDB.
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      const provider = await Provider.findOne({
        user: req.user._id,
      })
        .select("+aiProfileDraft")
        .session(session);

      if (!provider) {
        const error = new Error("Provider profile not found.");
        error.status = 404;
        throw error;
      }

      const draft = provider.aiProfileDraft;
      if (!draft || !draft.bio) {
        const error = new Error("There is no complete AI profile draft to approve.");
        error.status = 409;
        throw error;
      }

      const serviceDrafts = draft.serviceDescriptions || [];
      const portfolioDrafts = draft.portfolioCaptions || [];
      const services = serviceDrafts.length
        ? await Service.find({
            _id: { $in: serviceDrafts.map((item) => item.serviceId) },
            provider: provider._id,
          }).session(session)
        : [];
      const portfolioItems = portfolioDrafts.length
        ? await Portfolio.find({
            _id: { $in: portfolioDrafts.map((item) => item.portfolioItemId) },
            provider: provider._id,
          }).session(session)
        : [];

      if (
        services.length !== serviceDrafts.length ||
        portfolioItems.length !== portfolioDrafts.length
      ) {
        const error = new Error(
          "A service or portfolio item in this draft no longer belongs to your profile.",
        );
        error.status = 409;
        throw error;
      }

      const servicesById = new Map(
        services.map((service) => [service._id.toString(), service]),
      );
      for (const item of serviceDrafts) {
        const service = servicesById.get(item.serviceId.toString());
        service.description = item.description;
        await service.save({ session });
      }

      const portfolioById = new Map(
        portfolioItems.map((item) => [item._id.toString(), item]),
      );
      for (const item of portfolioDrafts) {
        const portfolioItem = portfolioById.get(
          item.portfolioItemId.toString(),
        );
        portfolioItem.description = item.caption;
        await portfolioItem.save({ session });
      }

      // Publishing profile text does not change the separate admin verification decision.
      provider.bio = draft.bio;
      provider.aiProfileDraft = undefined;
      await provider.save({ session });

      publishedProfile = {
        bio: provider.bio,
        serviceDescriptions: serviceDrafts,
        portfolioCaptions: portfolioDrafts,
      };
    });
  } catch (error) {
    console.error("Approve provider profile draft error:", error);
    return res.status(error.status || 500).json({
      success: false,
      message:
        error.status === 404 || error.status === 409
          ? error.message
          : "Unable to approve the profile draft.",
    });
  } finally {
    if (session) {
      await session.endSession();
    }
  }

  return res.status(200).json({
    success: true,
    message: "Profile draft approved and published.",
    data: publishedProfile,
  });
};

const getPaystackBanks = async (req, res) => {
  try {
    if (!isTestModeConfigured()) {
      return res.status(503).json({
        success: false,
        message: "Paystack test mode is not configured.",
      });
    }

    const response = await paystack.get("/bank", {
      params: { country: "nigeria", currency: "NGN" },
    });

    return res.status(200).json({
      success: true,
      data: {
        banks: response.data.data,
      },
    });
  } catch (error) {
    console.error("Get Paystack banks error:", error);
    return res.status(502).json({
      success: false,
      message: "Unable to retrieve the bank list.",
    });
  }
};

const setupPayoutAccount = async (req, res) => {
  try {
    if (!isTestModeConfigured()) {
      return res.status(503).json({
        success: false,
        message: "Paystack test mode is not configured.",
      });
    }

    const { bankCode, accountNumber } = req.body;

    if (
      typeof bankCode !== "string" ||
      !bankCode.trim() ||
      typeof accountNumber !== "string" ||
      !/^\d{10}$/.test(accountNumber)
    ) {
      return res.status(400).json({
        success: false,
        message: "Select a bank and enter a valid 10-digit account number.",
      });
    }

    const provider = await Provider.findOne({ user: req.user._id });

    if (!provider) {
      return res.status(404).json({
        success: false,
        message: "Provider profile not found.",
      });
    }

    const resolved = await paystack.get("/bank/resolve", {
      params: {
        account_number: accountNumber,
        bank_code: bankCode,
      },
    });

    const accountName = resolved.data?.data?.account_name;

    if (!resolved.data.status || !accountName) {
      return res.status(400).json({
        success: false,
        message: "Paystack could not resolve this bank account.",
      });
    }

    const recipientResponse = await paystack.post("/transferrecipient", {
      type: "nuban",
      name: accountName,
      account_number: accountNumber,
      bank_code: bankCode,
      currency: "NGN",
    });

    const recipientCode = recipientResponse.data?.data?.recipient_code;

    if (!recipientResponse.data.status || !recipientCode) {
      return res.status(502).json({
        success: false,
        message: "Unable to create a Paystack payout recipient.",
      });
    }

    provider.payoutAccount = {
      bankCode,
      accountNumber,
      accountName,
      recipientCode,
      status: "verified",
    };

    await provider.save();

    return res.status(200).json({
      success: true,
      message: "Payout account verified and saved.",
      data: {
        payoutAccount: {
          accountName,
          bankCode,
          accountNumberLastFour: accountNumber.slice(-4),
          status: "verified",
        },
      },
      notice:
        "Paystack test mode only. This recipient cannot receive real payouts.",
    });
  } catch (error) {
    console.error("Setup payout account error:", error);
    return res.status(502).json({
      success: false,
      message: "Unable to verify the payout account.",
    });
  }
};


module.exports = {
  createProviderProfile,
  getMyProviderProfile,
  getPublicProviderProfile,
  updateMyProviderProfile,
  updateProviderProfileDraft,
  approveProviderProfileDraft,
  getPaystackBanks,
  setupPayoutAccount,
};
