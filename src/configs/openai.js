const axios = require("axios");

// Keep OpenAI calls on one client with the same base URL and timeout.
const client = axios.create({
  baseURL: "https://api.openai.com/v1",
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Read the key at request time so missing configuration fails explicitly.
client.interceptors.request.use((config) => {
  const apiKey = process.env.OPENAI_API_KEY;

  if (typeof apiKey !== "string" || !apiKey.trim()) {
    throw new Error("OpenAI is unavailable because OPENAI_API_KEY is not configured.");
  }

  config.headers.Authorization = `Bearer ${apiKey.trim()}`;
  return config;
});

// Require an explicit model setting instead of silently choosing a model.
const getModel = () => {
  const model = process.env.OPENAI_MODEL;

  if (typeof model !== "string" || !model.trim()) {
    throw new Error("OpenAI is unavailable because OPENAI_MODEL is not configured.");
  }

  return model.trim();
};

module.exports = { client, getModel };
