const express = require("express");
const router = express.Router();

const {
  createProviderProfile,
  getMyProviderProfile,
  getPublicProviderProfile,
  updateMyProviderProfile,
  updateProviderProfileDraft,
  approveProviderProfileDraft,
  getPaystackBanks,
  setupPayoutAccount,
} = require("../controllers/provider.controllers");

const { protect } = require("../middlewares/auth");
const { profileDraftUpdateValidator } = require("../validators/ai.validators");
const validate = require("../middlewares/validate");

router.post("/profile", protect, createProviderProfile);
router.get("/profile", protect, getMyProviderProfile);
router.patch("/profile", protect, updateMyProviderProfile);
router.patch(
  "/profile/draft",
  protect,
  profileDraftUpdateValidator,
  validate,
  updateProviderProfileDraft,
);
router.post("/profile/approve", protect, approveProviderProfileDraft);
router.get("/payout/banks", protect, getPaystackBanks);
router.post("/payout/account", protect, setupPayoutAccount);
router.get("/:providerId", getPublicProviderProfile);

module.exports = router;