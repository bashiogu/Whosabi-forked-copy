const assert = require("node:assert/strict");
const { test } = require("node:test");
const mongoose = require("mongoose");

process.env.OPENAI_MODEL = process.env.OPENAI_MODEL || "test-model";

const Provider = require("../src/models/provider.models");
const Service = require("../src/models/service.models");
const Portfolio = require("../src/models/portfolio.models");
const { client } = require("../src/configs/openai");
const { buildProfile } = require("../src/controllers/ai.controllers");
const {
  updateProviderProfileDraft,
  approveProviderProfileDraft,
} = require("../src/controllers/provider.controllers");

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

test("keeps generated copy as a draft until provider approval", async () => {
  const originalMethods = {
    providerFindOne: Provider.findOne,
    serviceFind: Service.find,
    portfolioFind: Portfolio.find,
    clientPost: client.post,
    startSession: mongoose.startSession,
  };
  const userId = new mongoose.Types.ObjectId();
  const serviceId = new mongoose.Types.ObjectId();
  const portfolioItemId = new mongoose.Types.ObjectId();
  const service = {
    _id: serviceId,
    description: "Live service description",
    save: async function () {
      return this;
    },
  };
  const portfolioItem = {
    _id: portfolioItemId,
    description: "Live portfolio description",
    save: async function () {
      return this;
    },
  };
  const provider = {
    _id: new mongoose.Types.ObjectId(),
    user: userId,
    bio: "Live bio",
    verificationStatus: "pending",
    aiProfileDraft: undefined,
    save: async function () {
      return this;
    },
  };

  try {
    Provider.findOne = () => ({ select: async () => provider });
    Service.find = (filter) => ({
      select: async () =>
        filter._id
          ? [{ _id: serviceId, title: "Door repair", category: "carpentry" }]
          : [service],
    });
    Portfolio.find = () => ({
      select: async () => [
        {
          _id: portfolioItemId,
          title: "Door project",
          description: "Provider-supplied project note",
          category: "carpentry",
          imageUrl: "https://example.invalid/never-sent-to-model",
        },
      ],
    });
    client.post = async (_path, request) => {
      const source = JSON.parse(request.messages[1].content);
      assert.equal(source.portfolioItems[0].imageUrl, undefined);
      return {
        data: {
          choices: [
            {
              message: {
                content: JSON.stringify({
                  bio: "Draft bio",
                  serviceDescriptions: [
                    {
                      serviceId: serviceId.toString(),
                      description: "Draft service description",
                    },
                  ],
                  portfolioCaptions: [
                    {
                      portfolioItemId: portfolioItemId.toString(),
                      caption: "Draft portfolio caption",
                    },
                  ],
                }),
              },
            },
          ],
        },
      };
    };

    let response = makeResponse();
    await buildProfile(
      {
        body: {
          notes: "Provider supplies repairs",
          serviceIds: [serviceId.toString()],
          portfolioItemIds: [portfolioItemId.toString()],
        },
        user: { _id: userId },
      },
      response,
    );

    assert.equal(response.statusCode, 200);
    assert.equal(provider.bio, "Live bio");
    assert.equal(
      provider.aiProfileDraft.serviceDescriptions[0].description,
      "Draft service description",
    );

    response = makeResponse();
    await updateProviderProfileDraft(
      {
        body: {
          bio: "Edited bio",
          serviceDescriptions: [
            {
              serviceId: serviceId.toString(),
              description: "Edited service copy",
            },
          ],
        },
        user: { _id: userId },
      },
      response,
    );
    assert.equal(response.statusCode, 200);

    mongoose.startSession = async () => ({
      withTransaction: async (callback) => callback(),
      endSession: async () => {},
    });
    Provider.findOne = () => ({
      select: () => ({ session: async () => provider }),
    });
    Service.find = () => ({ session: async () => [service] });
    Portfolio.find = () => ({ session: async () => [portfolioItem] });

    response = makeResponse();
    await approveProviderProfileDraft({ user: { _id: userId } }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(provider.bio, "Edited bio");
    assert.equal(service.description, "Edited service copy");
    assert.equal(portfolioItem.description, "Draft portfolio caption");
    assert.equal(provider.aiProfileDraft, undefined);
    assert.equal(provider.verificationStatus, "pending");
  } finally {
    Provider.findOne = originalMethods.providerFindOne;
    Service.find = originalMethods.serviceFind;
    Portfolio.find = originalMethods.portfolioFind;
    client.post = originalMethods.clientPost;
    mongoose.startSession = originalMethods.startSession;
  }
});
