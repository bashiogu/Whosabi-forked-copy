const express = require("express");
const router = express.Router();

const { chat, buildProfile } = require("../controllers/ai.controllers");
const { protect } = require("../middlewares/auth");
const {
  chatValidator,
  profileBuilderValidator,
} = require("../validators/ai.validators");
const validate = require("../middlewares/validate");

// Require login and validate the prompt before invoking the chat controller.
router.post("/chat", protect, chatValidator, validate, chat);
router.post(
  "/profile-builder",
  protect,
  profileBuilderValidator,
  validate,
  buildProfile,
);

module.exports = router;
