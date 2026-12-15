const express = require("express");
const router = express.Router();

const {
  createSupportTicket,
  getMySupportTickets,
} = require("../controllers/support.controllers");
const { protect } = require("../middlewares/auth");
const { supportTicketValidator } = require("../validators/support.validators");
const validate = require("../middlewares/validate");

router.post(
  "/tickets",
  protect,
  supportTicketValidator,
  validate,
  createSupportTicket,
);
router.get("/tickets", protect, getMySupportTickets);

module.exports = router;
