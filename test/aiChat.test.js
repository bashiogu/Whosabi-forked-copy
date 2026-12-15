const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");
const mongoose = require("mongoose");

process.env.OPENAI_MODEL = process.env.OPENAI_MODEL || "test-model";

const AiLog = require("../src/models/aiLog.models");
const Provider = require("../src/models/provider.models");
const Service = require("../src/models/service.models");
const { client } = require("../src/configs/openai");
const { chat } = require("../src/controllers/ai.controllers");

const originalMethods = {
  aiLogCreate: AiLog.create,
  providerFind: Provider.find,
  serviceFind: Service.find,
  clientPost: client.post,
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

const mockIntent = (intent) => {
  client.post = async () => ({
    data: {
      choices: [{ message: { content: JSON.stringify(intent) } }],
    },
  });
};

afterEach(() => {
  AiLog.create = originalMethods.aiLogCreate;
  Provider.find = originalMethods.providerFind;
  Service.find = originalMethods.serviceFind;
  client.post = originalMethods.clientPost;
});

test("returns only database-backed provider facts and profile links", async () => {
  const providerId = new mongoose.Types.ObjectId();
  const serviceId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const serviceListing = {
    _id: serviceId,
    title: "Pipe repair",
    category: "plumber",
    price: 18000,
    pricingType: "fixed",
    provider: {
      _id: providerId,
      businessName: "Lekki Plumbing",
      totalReviews: 0,
      averageRating: 0,
      isAvailable: true,
      location: { city: "Lekki", state: "Lagos" },
      providerCategory: "artisan",
    },
  };
  let log;

  mockIntent({
    requestType: "service_search",
    service: "pipe repair",
    category: "plumber",
    providerCategory: "artisan",
    location: "Lekki",
    budget: 20000,
    minRating: null,
    availability: true,
    helpTopic: null,
  });
  AiLog.create = async (data) => {
    log = data;
  };
  Provider.find = () => ({ select: async () => [{ _id: providerId }] });
  Service.find = () => ({
    populate() {
      return { sort: async () => [serviceListing] };
    },
  });

  const response = makeResponse();
  await chat(
    {
      body: { prompt: "Find an available plumber in Lekki under 20k" },
      user: { _id: userId },
    },
    response,
  );

  const card = response.body.data.providers[0];
  assert.equal(response.statusCode, 200);
  assert.equal(card.businessName, "Lekki Plumbing");
  assert.equal(card.price, 18000);
  assert.equal(card.rating, null);
  assert.equal(card.ratingCount, 0);
  assert.equal(card.availability, true);
  assert.equal(card.link, `/api/v1/providers/${providerId}`);
  assert.equal(card.serviceLink, `/api/v1/services/${serviceId}`);
  assert.deepEqual(log.provider_ids_returned, [providerId]);
});

test("asks for missing search information instead of claiming no match", async () => {
  const userId = new mongoose.Types.ObjectId();
  let log;
  mockIntent({
    requestType: "service_search",
    service: null,
    category: "plumber",
    providerCategory: null,
    location: null,
    budget: null,
    minRating: null,
    availability: null,
    helpTopic: null,
  });
  AiLog.create = async (data) => {
    log = data;
  };
  Provider.find = () => {
    throw new Error("Search should not run before location is supplied");
  };

  const response = makeResponse();
  await chat(
    { body: { prompt: "I need a plumber" }, user: { _id: userId } },
    response,
  );

  assert.equal(response.statusCode, 200);
  assert.match(response.body.data.reply, /city or area/);
  assert.deepEqual(response.body.data.providers, []);
  assert.equal(log.provider_ids_returned.length, 0);
});
