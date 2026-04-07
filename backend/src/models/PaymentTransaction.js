// backend/src/models/PaymentTransaction.js
const mongoose = require("mongoose");
const { Schema } = mongoose;

const PaymentTransactionSchema = new Schema(
  {
    // User sở hữu giao dịch
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },

    // Giữ link tới Hold để tạo Booking + Invoice
    holdId: { type: String }, // nếu sau này đổi sang ObjectId thì sửa lại type

    // Số tiền thanh toán (có thể = 0 với mock internal)
    amount: { type: Number, default: 0 },

    // Phương thức hiển thị cho user: FUTAPay, VNPAY, MoMo...
    method: { type: String, default: "FUTAPay" },

    status: {
      type: String,
      enum: ["PENDING", "SUCCESS", "FAILED"],
      default: "PENDING",
    },

    // ================== Gateway thật (VNPAY...) ==================
    gateway: { type: String, default: "INTERNAL" }, // INTERNAL | VNPAY | MOMO...

    vnpTxnRef: String,
    vnpResponseCode: String,
    vnpPayDate: String,
    rawParams: Schema.Types.Mixed,

    // ================== Link sang Booking / Invoice ==================
    bookingCreated: { type: Boolean, default: false },
    bookingIds: [{ type: Schema.Types.ObjectId, ref: "Booking" }],
    invoiceId: { type: Schema.Types.ObjectId, ref: "Invoice" },
  },
  {
    timestamps: true, // tự có createdAt, updatedAt
  }
);

module.exports = mongoose.model("PaymentTransaction", PaymentTransactionSchema);
