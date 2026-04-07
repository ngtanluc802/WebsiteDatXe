// backend/models/BookingHold.js
const mongoose = require("mongoose");

const BookingHoldSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },

  //  nên để ObjectId để liên kết Trip cho chuẩn
  tripId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Trip",
    required: true,
  },

  // Danh sách ghế tạm giữ, ví dụ ["01","02"]
  seats: [
    {
      type: String,
      required: true,
    },
  ],

  // Thông tin khách
  customer: {
    fullName: String,
    email: String,
    phone: String, // 🔥 thêm phone để createBooking dùng hold.customer.phone
  },

  // Tổng tiền của đơn giữ chỗ
  total: {
    type: Number,
    required: true,
  },

  expiredAt: { type: Date, required: true },

  status: { type: String, default: "HOLD" }, // HOLD | COMPLETED | EXPIRED ...
});

module.exports = mongoose.model("BookingHold", BookingHoldSchema);
