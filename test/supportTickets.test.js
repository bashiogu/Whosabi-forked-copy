const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");
const mongoose = require("mongoose");

const SupportTicket = require("../src/models/supportTicket.models");
const {
  createSupportTicket,
  updateSupportTicket,
} = require("../src/controllers/support.controllers");

const originalCreate = SupportTicket.create;
const originalFindById = SupportTicket.findById;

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
  SupportTicket.create = originalCreate;
  SupportTicket.findById = originalFindById;
});

test("creates a user-owned support ticket from validated request data", async () => {
  const userId = new mongoose.Types.ObjectId();
  let ticketData;
  SupportTicket.create = async (data) => {
    ticketData = data;
    return { ...data, status: "open" };
  };
  const response = makeResponse();

  await createSupportTicket(
    {
      user: { _id: userId },
      body: {
        subject: "Payment question",
        message: "I need help understanding my payment status.",
        category: "payment",
      },
    },
    response,
  );

  assert.equal(response.statusCode, 201);
  assert.equal(ticketData.user, userId);
  assert.equal(ticketData.category, "payment");
  assert.equal(response.body.data.ticket.status, "open");
});

test("lets an administrator update ticket status and records completion", async () => {
  const adminId = new mongoose.Types.ObjectId();
  const ticketId = new mongoose.Types.ObjectId();
  const ticket = {
    status: "open",
    save: async function () {
      return this;
    },
  };
  SupportTicket.findById = async () => ticket;
  const response = makeResponse();

  await updateSupportTicket(
    {
      params: { ticketId: ticketId.toString() },
      user: { _id: adminId },
      body: { status: "resolved", adminNotes: "Issue addressed." },
    },
    response,
  );

  assert.equal(response.statusCode, 200);
  assert.equal(ticket.status, "resolved");
  assert.equal(ticket.reviewedBy, adminId);
  assert.ok(ticket.reviewedAt instanceof Date);
  assert.equal(ticket.adminNotes, "Issue addressed.");
});
