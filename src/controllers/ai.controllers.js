const AiLog = require("../models/aiLog.models");
const Provider = require("../models/provider.models");
const Service = require("../models/service.models");
const Portfolio = require("../models/portfolio.models");
const extractSearchIntent = require("../helpers/extractSearchIntent");
const searchAiProviders = require("../helpers/searchAiProviders");
const draftProviderProfile = require("../helpers/draftProviderProfile");

const saveChatLog = async (userId, prompt, response, providerIdsReturned = []) => {
  await AiLog.create({
    user_id: userId,
    prompt,
    response,
    provider_ids_returned: providerIdsReturned,
  });
};

const supportTicketAction = {
  label: "Create a support ticket",
  method: "POST",
  url: "/api/v1/support/tickets",
};

const platformHelpReplies = {
  discovery:
    "Describe the service and your city or area. You can also include a maximum budget, provider type, minimum rating, or availability preference. Results come from approved providers and active service listings.",
  profile_builder:
    "Providers can generate a draft from their notes and selected service or portfolio text, edit it with PATCH /api/v1/providers/profile/draft, then publish it with POST /api/v1/providers/profile/approve. Approval publishes profile copy only; it does not approve identity verification.",
  verification:
    "Identity verification is a separate review process and can only be approved by an administrator. The AI assistant cannot approve verification. For an account-specific verification issue, create a support ticket.",
  service_requests:
    "You can review a provider's active services from their public profile. This assistant only finds listings; it does not create a service request or booking for you.",
  payments:
    "The AI assistant cannot release escrow, approve refunds, or initiate payouts. Check the payment status in WhoSabi, and create a support ticket if you need help with a transaction.",
  reviews:
    "Ratings shown in search come from provider review records. The AI assistant cannot create or change a rating; create a support ticket if a review needs attention.",
  other:
    "I don't have a verified answer for that platform question. Please create a support ticket so the team can help.",
};

// Keep failed but valid chat requests in the required audit collection too.
const respondWithLoggedFailure = async (req, res, status, message) => {
  try {
    await saveChatLog(req.user._id, req.body.prompt.trim(), message);
  } catch (error) {
    console.error("AI chat log error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to save this chat right now.",
    });
  }

  return res.status(status).json({
    success: false,
    message,
  });
};

// Log every assistant outcome, including clarification and support responses.
const respondWithLoggedReply = async (
  req,
  res,
  reply,
  providers = [],
  action = null,
) => {
  const providerIdsReturned = Array.from(
    new Map(
      providers.map((provider) => [
        provider.providerId.toString(),
        provider.providerId,
      ]),
    ).values(),
  );

  try {
    await saveChatLog(
      req.user._id,
      req.body.prompt.trim(),
      reply,
      providerIdsReturned,
    );
  } catch (error) {
    console.error("AI chat log error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to save this chat right now.",
    });
  }

  return res.status(200).json({
    success: true,
    data: { reply, providers, action },
  });
};

const chat = async (req, res) => {
  const prompt = req.body.prompt.trim();
  let intent;

  // OpenAI extracts filters or classifies help; it never chooses a provider or writes the reply.
  try {
    intent = await extractSearchIntent(prompt);
  } catch (error) {
    console.error("AI chat intent extraction error:", error);
    return respondWithLoggedFailure(
      req,
      res,
      502,
      "Unable to process your request right now.",
    );
  }

  if (intent.requestType === "support") {
    return respondWithLoggedReply(
      req,
      res,
      "I can help you reach the WhoSabi support team. Please create a support ticket and include the details of your issue.",
      [],
      supportTicketAction,
    );
  }

  if (intent.requestType === "platform_help") {
    const reply =
      platformHelpReplies[intent.helpTopic] || platformHelpReplies.other;
    const action =
      ["other", "verification", "payments"].includes(intent.helpTopic)
        ? supportTicketAction
        : null;
    return respondWithLoggedReply(req, res, reply, [], action);
  }

  const missingSearchDetails = [];
  if (!intent.service && !intent.category) {
    missingSearchDetails.push("the service you need");
  }
  if (!intent.location) {
    missingSearchDetails.push("your city or area");
  }
  if (missingSearchDetails.length > 0) {
    return respondWithLoggedReply(
      req,
      res,
      `Which ${missingSearchDetails.join(" and ")} should I use to search?`,
    );
  }

  let services;
  try {
    services = await searchAiProviders(intent);
  } catch (error) {
    console.error("AI chat provider search error:", error);
    return respondWithLoggedFailure(
      req,
      res,
      500,
      "Unable to search service providers right now.",
    );
  }

  // Build response cards from database records; the model supplies none of these facts.
  const providers = services.map((service) => ({
    providerId: service.provider._id,
    serviceId: service._id,
    businessName: service.provider.businessName,
    serviceTitle: service.title,
    category: service.category,
    price: service.price,
    pricingType: service.pricingType,
    rating:
      service.provider.totalReviews > 0
        ? service.provider.averageRating
        : null,
    ratingCount: service.provider.totalReviews,
    availability:
      typeof service.provider.isAvailable === "boolean"
        ? service.provider.isAvailable
        : null,
    location: service.provider.location,
    providerCategory: service.provider.providerCategory,
    link: `/api/v1/providers/${service.provider._id}`,
    serviceLink: `/api/v1/services/${service._id}`,
  }));

  // Mention only refinements that apply to the user's actual search filters.
  const refinements = [];
  if (intent.location) {
    refinements.push("searching a nearby location");
  }
  if (intent.budget !== null) {
    refinements.push("increasing or removing your maximum budget");
  }
  if (intent.minRating !== null) {
    refinements.push("lowering your minimum rating");
  }
  if (intent.availability !== null) {
    refinements.push("changing your availability preference");
  }
  refinements.push("trying a related service term");

  // Use fixed wording so the reply cannot invent a provider name, price, or rating.
  const reply =
    providers.length > 0
      ? "I found matching service listings. Review the provider profiles and service details below."
      : `No match found. Try ${refinements.join(", or ")}.`;

  return respondWithLoggedReply(req, res, reply, providers);
};

const buildProfile = async (req, res) => {
  let provider;

  // Only providers with their own profile may generate profile copy.
  try {
    provider = await Provider.findOne({ user: req.user._id }).select(
      "+aiProfileDraft",
    );
  } catch (error) {
    console.error("AI profile provider lookup error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve your provider profile.",
    });
  }

  if (!provider) {
    return res.status(404).json({
      success: false,
      message: "Provider profile not found.",
    });
  }

  const serviceIds = req.body.serviceIds || [];
  const portfolioItemIds = req.body.portfolioItemIds || [];

  if (
    new Set(serviceIds).size !== serviceIds.length ||
    new Set(portfolioItemIds).size !== portfolioItemIds.length
  ) {
    return res.status(400).json({
      success: false,
      message: "Do not include duplicate service or portfolio item IDs.",
    });
  }

  let services;
  let portfolioItems;
  try {
    // Restrict draft sources to catalog records owned by this provider.
    [services, portfolioItems] = await Promise.all([
      serviceIds.length
        ? Service.find({
            _id: { $in: serviceIds },
            provider: provider._id,
          }).select("_id title category description")
        : [],
      portfolioItemIds.length
        ? Portfolio.find({
            _id: { $in: portfolioItemIds },
            provider: provider._id,
          }).select("_id title description category")
        : [],
    ]);
  } catch (error) {
    console.error("AI profile source lookup error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve your services and portfolio items.",
    });
  }

  if (
    services.length !== serviceIds.length ||
    portfolioItems.length !== portfolioItemIds.length
  ) {
    return res.status(400).json({
      success: false,
      message: "Select only services and portfolio items from your own profile.",
    });
  }

  let draft;
  try {
    draft = await draftProviderProfile({
      notes: req.body.notes.trim(),
      services,
      portfolioItems,
    });
  } catch (error) {
    console.error("AI profile draft generation error:", error);
    return res.status(502).json({
      success: false,
      message: "Unable to generate a profile draft right now.",
    });
  }

  // Replace only the draft; live copy remains unchanged until provider approval.
  provider.aiProfileDraft = {
    ...draft,
    generatedAt: new Date(),
  };

  try {
    await provider.save();
  } catch (error) {
    console.error("AI profile draft save error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to save the profile draft.",
    });
  }

  return res.status(200).json({
    success: true,
    message: "Profile draft created. Review and approve it before publishing.",
    data: {
      draft: {
        bio: provider.aiProfileDraft.bio,
        serviceDescriptions: provider.aiProfileDraft.serviceDescriptions,
        portfolioCaptions: provider.aiProfileDraft.portfolioCaptions,
        generatedAt: provider.aiProfileDraft.generatedAt,
      },
    },
  });
};

module.exports = { chat, buildProfile };
