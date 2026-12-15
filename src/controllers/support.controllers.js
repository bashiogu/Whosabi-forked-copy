const mongoose = require("mongoose");
const SupportTicket = require("../models/supportTicket.models");

const ticketStatuses = ["open", "in_progress", "resolved", "closed"];

const createSupportTicket = async (req, res) => {
  try {
    // Bind ownership to the authenticated user; never accept a user ID from the request body.
    const ticket = await SupportTicket.create({
      user: req.user._id,
      subject: req.body.subject.trim(),
      message: req.body.message.trim(),
      category: req.body.category || "other",
    });

    return res.status(201).json({
      success: true,
      message: "Support ticket created.",
      data: { ticket },
    });
  } catch (error) {
    console.error("Create support ticket error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to create the support ticket.",
    });
  }
};

const getMySupportTickets = async (req, res) => {
  try {
    // Return only customer-visible fields so internal admin notes stay private.
    const tickets = await SupportTicket.find({ user: req.user._id })
      .select("subject message category status createdAt updatedAt")
      .sort({ createdAt: -1 })
      .limit(100);

    return res.status(200).json({
      success: true,
      data: { tickets },
    });
  } catch (error) {
    console.error("Get user support tickets error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve your support tickets.",
    });
  }
};

const getSupportTicketQueue = async (req, res) => {
  try {
    const filter = {};
    if (req.query.status !== undefined) {
      if (!ticketStatuses.includes(req.query.status)) {
        return res.status(400).json({
          success: false,
          message: "Ticket status filter is invalid.",
        });
      }
      filter.status = req.query.status;
    }

    const tickets = await SupportTicket.find(filter)
      .populate("user", "firstName lastName email")
      .sort({ createdAt: -1 })
      .limit(100);

    return res.status(200).json({
      success: true,
      data: { tickets },
    });
  } catch (error) {
    console.error("Get support ticket queue error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve the support ticket queue.",
    });
  }
};

const updateSupportTicket = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.ticketId)) {
      return res.status(400).json({
        success: false,
        message: "Support ticket ID is invalid.",
      });
    }

    const allowedFields = new Set(["status", "adminNotes"]);
    const fields = Object.keys(req.body);
    if (
      fields.length === 0 ||
      fields.some((field) => !allowedFields.has(field)) ||
      (req.body.status === undefined && req.body.adminNotes === undefined)
    ) {
      return res.status(400).json({
        success: false,
        message: "Provide a valid ticket status or admin note.",
      });
    }

    if (
      req.body.status !== undefined &&
      !ticketStatuses.includes(req.body.status)
    ) {
      return res.status(400).json({
        success: false,
        message: "Ticket status is invalid.",
      });
    }

    const ticket = await SupportTicket.findById(req.params.ticketId);
    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Support ticket not found.",
      });
    }

    if (req.body.status !== undefined) {
      ticket.status = req.body.status;
      // Record who completed the ticket and clear completion metadata if it is reopened.
      const isComplete = ["resolved", "closed"].includes(req.body.status);
      ticket.reviewedBy = isComplete ? req.user._id : null;
      ticket.reviewedAt = isComplete ? new Date() : null;
    }
    if (req.body.adminNotes !== undefined) {
      ticket.adminNotes = req.body.adminNotes.trim();
    }

    await ticket.save();

    return res.status(200).json({
      success: true,
      message: "Support ticket updated.",
      data: { ticket },
    });
  } catch (error) {
    console.error("Update support ticket error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to update the support ticket.",
    });
  }
};

module.exports = {
  createSupportTicket,
  getMySupportTickets,
  getSupportTicketQueue,
  updateSupportTicket,
};
