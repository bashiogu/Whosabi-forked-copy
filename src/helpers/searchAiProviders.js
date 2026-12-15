const Service = require("../models/service.models");
const Provider = require("../models/provider.models");
const escapeRegex = require("./escapeRegex");

const searchAiProviders = async ({
  category,
  service,
  providerCategory,
  location,
  budget,
  minRating,
  availability,
}) => {
  // Require a useful service term so broad prompts cannot trigger an unbounded query.
  if (
    ![category, service].some(
      (value) => typeof value === "string" && value.trim(),
    )
  ) {
    throw new TypeError("A service name or category is required for provider search.");
  }

  if (
    location !== undefined &&
    location !== null &&
    typeof location !== "string"
  ) {
    throw new TypeError("Search location must be text.");
  }

  if (
    budget !== undefined &&
    budget !== null &&
    (typeof budget !== "number" || !Number.isFinite(budget) || budget < 0)
  ) {
    throw new TypeError("Search budget must be a non-negative number.");
  }

  if (
    providerCategory !== undefined &&
    providerCategory !== null &&
    !["artisan", "digital_freelancer"].includes(providerCategory)
  ) {
    throw new TypeError("Provider category is not supported.");
  }

  if (
    minRating !== undefined &&
    minRating !== null &&
    (typeof minRating !== "number" ||
      !Number.isFinite(minRating) ||
      minRating < 0 ||
      minRating > 5)
  ) {
    throw new TypeError("Minimum rating must be a number from 0 to 5.");
  }

  if (
    availability !== undefined &&
    availability !== null &&
    typeof availability !== "boolean"
  ) {
    throw new TypeError("Availability filter must be a boolean.");
  }

  // Search only providers whose verification has already been approved.
  const providerFilter = { verificationStatus: "approved" };

  if (providerCategory) {
    providerFilter.providerCategory = providerCategory;
  }

  // Match a location against the provider's city, state, or area fields.
  if (location && location.trim()) {
    const locationPattern = new RegExp(escapeRegex(location.trim()), "i");
    providerFilter.$or = [
      { "location.city": locationPattern },
      { "location.state": locationPattern },
      { "location.area": locationPattern },
    ];
  }

  if (minRating !== undefined && minRating !== null) {
    // Providers with the schema's default zero rating are not treated as reviewed.
    providerFilter.averageRating = { $gte: minRating };
    providerFilter.totalReviews = { $gt: 0 };
  }

  // Availability is filtered only when the user explicitly states a preference.
  if (availability !== undefined && availability !== null) {
    providerFilter.isAvailable = availability;
  }

  const providers = await Provider.find(providerFilter).select("_id");
  const providerIds = providers.map((provider) => provider._id);

  // Stop before querying services when no approved provider matches the filters.
  if (providerIds.length === 0) {
    return [];
  }

  // Use only active services and apply literal, escaped user-requested terms.
  const serviceFilter = {
    provider: { $in: providerIds },
    isActive: true,
  };

  if (category && category.trim()) {
    serviceFilter.category = new RegExp(
      `^${escapeRegex(category.trim())}$`,
      "i",
    );
  }

  if (service && service.trim()) {
    const servicePattern = new RegExp(escapeRegex(service.trim()), "i");
    serviceFilter.$or = [
      { title: servicePattern },
      { description: servicePattern },
      { category: servicePattern },
    ];
  }

  // Treat the stated budget as a maximum service price.
  if (budget !== undefined && budget !== null) {
    serviceFilter.price = { $lte: budget };
  }

  // Populate current DB fields so links and availability are grounded in provider records.
  const services = await Service.find(serviceFilter)
    .populate({
      path: "provider",
      match: { verificationStatus: "approved" },
      select:
        "businessName location providerCategory averageRating totalReviews isAvailable",
    })
    .sort({ price: 1 });

  // A provider can change status between the provider and service queries.
  return services.filter((serviceListing) => serviceListing.provider);
};

module.exports = searchAiProviders;
