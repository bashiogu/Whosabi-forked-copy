const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");
const mongoose = require("mongoose");

const Provider = require("../src/models/provider.models");
const Service = require("../src/models/service.models");
const searchAiProviders = require("../src/helpers/searchAiProviders");

const originalProviderFind = Provider.find;
const originalServiceFind = Service.find;

afterEach(() => {
  Provider.find = originalProviderFind;
  Service.find = originalServiceFind;
});

test("applies service, provider, location, budget, rating, and availability filters", async () => {
  const providerId = new mongoose.Types.ObjectId();
  const serviceListing = { provider: { _id: providerId } };
  let providerFilter;
  let serviceFilter;
  let populateOptions;

  Provider.find = (filter) => {
    providerFilter = filter;
    return { select: async () => [{ _id: providerId }] };
  };
  Service.find = (filter) => {
    serviceFilter = filter;
    return {
      populate(options) {
        populateOptions = options;
        return { sort: async () => [serviceListing] };
      },
    };
  };

  const result = await searchAiProviders({
    category: "plumber",
    service: "pipe repair",
    providerCategory: "artisan",
    location: "Lekki",
    budget: 20000,
    minRating: 4,
    availability: true,
  });

  assert.deepEqual(result, [serviceListing]);
  assert.equal(providerFilter.verificationStatus, "approved");
  assert.equal(providerFilter.providerCategory, "artisan");
  assert.equal(providerFilter.averageRating.$gte, 4);
  assert.equal(providerFilter.totalReviews.$gt, 0);
  assert.equal(providerFilter.isAvailable, true);
  assert.equal(providerFilter.$or[0]["location.city"].source, "Lekki");
  assert.deepEqual(serviceFilter.provider.$in, [providerId]);
  assert.equal(serviceFilter.isActive, true);
  assert.equal(serviceFilter.category.source, "^plumber$");
  assert.equal(serviceFilter.$or[0].title.source, "pipe repair");
  assert.deepEqual(serviceFilter.price, { $lte: 20000 });
  assert.match(populateOptions.select, /isAvailable/);
});

test("does not query service listings when no approved provider matches", async () => {
  let serviceQueryCount = 0;
  Provider.find = () => ({ select: async () => [] });
  Service.find = () => {
    serviceQueryCount += 1;
    throw new Error("Service query should not run");
  };

  const result = await searchAiProviders({
    category: "plumber",
    location: "Nowhere",
  });

  assert.deepEqual(result, []);
  assert.equal(serviceQueryCount, 0);
});
