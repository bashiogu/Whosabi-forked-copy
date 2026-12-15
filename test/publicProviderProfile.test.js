const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");
const mongoose = require("mongoose");

const Provider = require("../src/models/provider.models");
const Service = require("../src/models/service.models");
const Portfolio = require("../src/models/portfolio.models");
const { getPublicProviderProfile } = require("../src/controllers/provider.controllers");

const originalMethods = {
  providerFindOne: Provider.findOne,
  serviceFind: Service.find,
  portfolioFind: Portfolio.find,
};

const makeResponse = () => ({
  statusCode: null,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

afterEach(() => {
  Provider.findOne = originalMethods.providerFindOne;
  Service.find = originalMethods.serviceFind;
  Portfolio.find = originalMethods.portfolioFind;
});

test("returns only approved public profile data and does not expose a draft", async () => {
  const providerId = new mongoose.Types.ObjectId();
  const provider = {
    _id: providerId,
    businessName: "Lekki Plumbing",
    bio: "Approved provider bio",
    location: { city: "Lekki", state: "Lagos" },
    experience: 5,
    skills: ["Pipe repair"],
    categories: ["plumbing"],
    providerCategory: "artisan",
    verificationStatus: "approved",
    identityVerificationStatus: "pending",
    isAvailable: true,
    averageRating: 0,
    totalReviews: 0,
    aiProfileDraft: { bio: "Private unapproved draft" },
  };
  Provider.findOne = () => ({ select: async () => provider });
  Service.find = () => ({ select() { return { sort: async () => [] }; } });
  Portfolio.find = () => ({ select() { return { sort: async () => [] }; } });

  const response = makeResponse();
  await getPublicProviderProfile(
    { params: { providerId: providerId.toString() } },
    response,
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.data.provider.rating, null);
  assert.equal(response.body.data.provider.availability, true);
  assert.equal(response.body.data.provider.aiProfileDraft, undefined);
});

test("rejects malformed provider IDs before querying MongoDB", async () => {
  Provider.findOne = () => {
    throw new Error("Provider query should not run");
  };
  const response = makeResponse();

  await getPublicProviderProfile({ params: { providerId: "invalid" } }, response);

  assert.equal(response.statusCode, 400);
});
