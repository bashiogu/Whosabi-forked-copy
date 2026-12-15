const { body } = require("express-validator");

// Validate the prompt before it is sent to OpenAI or stored in an AI log.
const chatValidator = [
  body("prompt")
    .isString()
    .withMessage("Prompt must be text.")
    .bail()
    .trim()
    .notEmpty()
    .withMessage("Prompt is required.")
    .isLength({ max: 2000 })
    .withMessage("Prompt cannot exceed 2000 characters."),
];

// Limit provider notes before using them to generate profile copy.
const profileBuilderValidator = [
  body("notes")
    .isString()
    .withMessage("Provider notes must be text.")
    .bail()
    .trim()
    .notEmpty()
    .withMessage("Provider notes are required.")
    .isLength({ max: 5000 })
    .withMessage("Provider notes cannot exceed 5000 characters."),

  body("serviceIds")
    .optional()
    .isArray({ max: 10 })
    .withMessage("Select no more than 10 services."),

  body("serviceIds.*")
    .isMongoId()
    .withMessage("Each service ID must be valid."),

  body("portfolioItemIds")
    .optional()
    .isArray({ max: 10 })
    .withMessage("Select no more than 10 portfolio items."),

  body("portfolioItemIds.*")
    .isMongoId()
    .withMessage("Each portfolio item ID must be valid."),
];

// Validate edits to existing generated draft fields before saving them.
const profileDraftUpdateValidator = [
  body("bio")
    .optional()
    .isString()
    .withMessage("Bio must be text.")
    .bail()
    .trim()
    .notEmpty()
    .withMessage("Bio cannot be empty.")
    .isLength({ max: 1000 })
    .withMessage("Bio cannot exceed 1000 characters."),

  body("serviceDescriptions")
    .optional()
    .isArray({ min: 1, max: 10 })
    .withMessage("Service description edits must be a non-empty array of at most 10 items."),

  body("serviceDescriptions.*.serviceId")
    .isMongoId()
    .withMessage("Each service ID must be valid."),

  body("serviceDescriptions.*.description")
    .isString()
    .withMessage("Service descriptions must be text.")
    .bail()
    .trim()
    .notEmpty()
    .withMessage("Service descriptions cannot be empty.")
    .isLength({ max: 2000 })
    .withMessage("Service descriptions cannot exceed 2000 characters."),

  body("portfolioCaptions")
    .optional()
    .isArray({ min: 1, max: 10 })
    .withMessage("Portfolio caption edits must be a non-empty array of at most 10 items."),

  body("portfolioCaptions.*.portfolioItemId")
    .isMongoId()
    .withMessage("Each portfolio item ID must be valid."),

  body("portfolioCaptions.*.caption")
    .isString()
    .withMessage("Portfolio captions must be text.")
    .bail()
    .trim()
    .notEmpty()
    .withMessage("Portfolio captions cannot be empty.")
    .isLength({ max: 1000 })
    .withMessage("Portfolio captions cannot exceed 1000 characters."),
];

module.exports = {
  chatValidator,
  profileBuilderValidator,
  profileDraftUpdateValidator,
};
