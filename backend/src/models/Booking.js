// backend/models/Booking.js
const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema(
  {
    tripId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Trip",
      required: true,
    },

    // 🔥 rất quan trọng để lọc lịch sử theo user
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Mã vé để user tra cứu (VD: FB12ABCD)
    bookingCode: {
      type: String,
      index: true, // cho phép search nhanh
    },

    name: String,
    phone: String,
    seatNumber: String,
  },
  {
    timestamps: true, // tự tạo createdAt / updatedAt
  }
);

module.exports = mongoose.model("Booking", bookingSchema);
