const { body } = require("express-validator");

const supportTicketValidator = [
  body("subject")
    .isString()
    .withMessage("Ticket subject must be text.")
    .bail()
    .trim()
    .isLength({ min: 5, max: 120 })
    .withMessage("Ticket subject must be between 5 and 120 characters."),

  body("message")
    .isString()
    .withMessage("Ticket message must be text.")
    .bail()
    .trim()
    .isLength({ min: 10, max: 2000 })
    .withMessage("Ticket message must be between 10 and 2000 characters."),

  body("category")
    .optional()
    .isIn(["account", "booking", "payment", "verification", "technical", "other"])
    .withMessage("Ticket category is invalid."),
];

const updateSupportTicketValidator = [
  body("status")
    .optional()
    .isIn(["open", "in_progress", "resolved", "closed"])
    .withMessage("Ticket status is invalid."),

  body("adminNotes")
    .optional()
    .isString()
    .withMessage("Admin notes must be text.")
    .bail()
    .trim()
    .isLength({ max: 2000 })
    .withMessage("Admin notes cannot exceed 2000 characters."),
];

module.exports = {
  supportTicketValidator,
  updateSupportTicketValidator,
};
