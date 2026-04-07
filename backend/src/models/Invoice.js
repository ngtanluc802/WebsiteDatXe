// backend/src/models/Invoice.js
const mongoose = require("mongoose");

const invoiceSchema = new mongoose.Schema(
  {
    // Liên kết đến User (người đặt vé)
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Liên kết đến Lịch trình (hệ thống ADMIN cũ) - KHÔNG bắt buộc nữa
    schedule: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Schedule",
      required: false,
    },

    // Liên kết đến Trip (hệ thống đặt vé mới)
    tripId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Trip",
      required: false, // có thể để true nếu muốn bắt buộc
    },

    // Các ghế đã đặt (ví dụ: ["03", "04"])
    seats: [
      {
        type: String,
        required: true,
      },
    ],

    // Tổng tiền
    totalPrice: {
      type: Number,
      required: true,
    },

    // Trạng thái thanh toán
    status: {
      type: String,
      enum: ["Chờ thanh toán", "Đã thanh toán", "Đã hủy"],
      default: "Chờ thanh toán",
    },
  },
  { timestamps: true } // Tự động thêm createdAt / updatedAt
);

// Index để lấy lịch sử theo user nhanh hơn
invoiceSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("Invoice", invoiceSchema);
