const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");

process.env.OPENAI_MODEL = process.env.OPENAI_MODEL || "test-model";

const { client } = require("../src/configs/openai");
const extractSearchIntent = require("../src/helpers/extractSearchIntent");
const originalPost = client.post;

afterEach(() => {
  client.post = originalPost;
});

test("extracts supported search filters and normalizes text", async () => {
  client.post = async (_path, request) => {
    assert.equal(request.messages[1].content, "Plumber in Lekki under 20k");
    return {
      data: {
        choices: [
          {
            message: {
              content: JSON.stringify({
                requestType: "service_search",
                service: "pipe repair",
                category: "plumber",
                providerCategory: "artisan",
                location: " Lekki ",
                budget: 20000,
                minRating: 4.5,
                availability: true,
                helpTopic: null,
              }),
            },
          },
        ],
      },
    };
  };

  const intent = await extractSearchIntent(" Plumber in Lekki under 20k ");
  assert.deepEqual(intent, {
    requestType: "service_search",
    service: "pipe repair",
    category: "plumber",
    providerCategory: "artisan",
    location: "Lekki",
    budget: 20000,
    minRating: 4.5,
    availability: true,
    helpTopic: null,
  });
});

test("rejects model output containing provider facts or invalid filters", async () => {
  client.post = async () => ({
    data: {
      choices: [
        {
          message: {
            content: JSON.stringify({
              requestType: "service_search",
              service: null,
              category: "plumber",
              providerCategory: null,
              location: "Lekki",
              budget: -100,
              minRating: null,
              availability: null,
              helpTopic: null,
              providerName: "Invented Provider",
            }),
          },
        },
      ],
    },
  });

  await assert.rejects(
    extractSearchIntent("Find a plumber in Lekki"),
    /invalid search-intent response/,
  );
});
