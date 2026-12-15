const { client, getModel } = require("../configs/openai");

// Keep generated copy tied to provider notes and selected catalog records.
const SYSTEM_INSTRUCTIONS = [
  "You draft a provider profile bio, service descriptions, and portfolio image captions.",
  "Return a JSON object with exactly three keys: bio, serviceDescriptions, portfolioCaptions.",
  "Use only facts in the provider notes and the supplied service and portfolio metadata.",
  "Do not invent experience, qualifications, certifications, locations, prices, ratings, guarantees, or clients.",
  "Omit details that are not in the supplied information.",
  "For serviceDescriptions, return one object per supplied service with serviceId and description.",
  "For portfolioCaptions, return one object per supplied portfolio item with portfolioItemId and caption.",
  "Do not add or change service or portfolio IDs.",
  "Write a professional bio of at most 1000 characters, each service description at most 2000 characters, and each portfolio caption at most 1000 characters.",
].join(" ");

const isValidText = (value, maxLength) =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.trim().length <= maxLength;

const validDraftEntries = (
  entries,
  sourceIds,
  idKey,
  textKey,
  maxLength,
) => {
  if (!Array.isArray(entries) || entries.length !== sourceIds.length) {
    return false;
  }

  const expectedIds = new Set(sourceIds);
  const returnedIds = new Set();

  return entries.every((entry) => {
    if (
      !entry ||
      typeof entry !== "object" ||
      Array.isArray(entry) ||
      Object.keys(entry).length !== 2 ||
      !Object.prototype.hasOwnProperty.call(entry, idKey) ||
      !Object.prototype.hasOwnProperty.call(entry, textKey)
    ) {
      return false;
    }

    const id = String(entry[idKey]);
    if (
      !expectedIds.has(id) ||
      returnedIds.has(id) ||
      !isValidText(entry[textKey], maxLength)
    ) {
      return false;
    }

    returnedIds.add(id);
    return true;
  });
};

const draftProviderProfile = async ({ notes, services, portfolioItems }) => {
  // Keep the source notes bounded before sending them to OpenAI.
  if (
    typeof notes !== "string" ||
    !notes.trim() ||
    notes.trim().length > 5000
  ) {
    throw new TypeError("Provider notes must be non-empty text of at most 5000 characters.");
  }

  if (
    !Array.isArray(services) ||
    services.length > 10 ||
    !Array.isArray(portfolioItems) ||
    portfolioItems.length > 10
  ) {
    throw new TypeError("Select no more than 10 services and 10 portfolio items.");
  }

  // Exclude image URLs and private fields; only provider-supplied text metadata is sent.
  const serviceSources = services.map((service) => ({
    serviceId: String(service._id),
    title: service.title,
    category: service.category,
    description: service.description,
  }));
  const portfolioSources = portfolioItems.map((item) => ({
    portfolioItemId: String(item._id),
    title: item.title,
    description: item.description || "",
    category: item.category || "",
  }));

  const completion = await client.post("/chat/completions", {
    model: getModel(),
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM_INSTRUCTIONS },
      {
        role: "user",
        content: JSON.stringify({
          notes: notes.trim(),
          services: serviceSources,
          portfolioItems: portfolioSources,
        }),
      },
    ],
  });

  // Accept only structured text; image content is never sent to the model.
  const content = completion.data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("OpenAI returned an empty provider profile draft.");
  }

  const draft = JSON.parse(content);
  const hasExpectedKeys =
    draft &&
    typeof draft === "object" &&
    !Array.isArray(draft) &&
    Object.keys(draft).length === 3 &&
    Object.prototype.hasOwnProperty.call(draft, "bio") &&
    Object.prototype.hasOwnProperty.call(draft, "serviceDescriptions") &&
    Object.prototype.hasOwnProperty.call(draft, "portfolioCaptions");

  // Validate text lengths and require exactly the selected service/image targets.
  if (
    !hasExpectedKeys ||
    !isValidText(draft.bio, 1000) ||
    !validDraftEntries(
      draft.serviceDescriptions,
      serviceSources.map((service) => service.serviceId),
      "serviceId",
      "description",
      2000,
    ) ||
    !validDraftEntries(
      draft.portfolioCaptions,
      portfolioSources.map((item) => item.portfolioItemId),
      "portfolioItemId",
      "caption",
      1000,
    )
  ) {
    throw new Error("OpenAI returned an invalid provider profile draft.");
  }

  return {
    bio: draft.bio.trim(),
    serviceDescriptions: draft.serviceDescriptions.map((entry) => ({
      serviceId: entry.serviceId,
      description: entry.description.trim(),
    })),
    portfolioCaptions: draft.portfolioCaptions.map((entry) => ({
      portfolioItemId: entry.portfolioItemId,
      caption: entry.caption.trim(),
    })),
  };
};

module.exports = draftProviderProfile;
