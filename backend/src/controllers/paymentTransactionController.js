// backend/src/controllers/paymentTransactionController.js
const PaymentTransaction = require("../models/PaymentTransaction");
const { createBookingFromHold } = require("./bookingController");

/**
 * 🔥 Khởi tạo giao dịch thanh toán (mock nội bộ)
 * FE: POST /api/payments/init
 * body: { holdId, method }
 */
exports.initPayment = async (req, res) => {
  try {
    const userId = req.user.id;
    const { holdId, method } = req.body;

    if (!holdId || !method) {
      return res
        .status(400)
        .json({ ok: false, message: "Thiếu holdId hoặc method" });
    }

    const tx = await PaymentTransaction.create({
      userId,
      holdId,
      method,
      gateway: "INTERNAL",
      status: "PENDING",
    });

    return res.json({
      ok: true,
      transactionId: tx._id,
    });
  } catch (err) {
    console.error("initPayment error:", err);
    res
      .status(500)
      .json({ ok: false, message: "Lỗi server khi tạo giao dịch" });
  }
};

/**
 *  Cập nhật trạng thái thanh toán (mock nội bộ)
 * FE: POST /api/payments/status
 * body: { transactionId, status }  // status = "SUCCESS" | "FAILED" ...
 * Nếu SUCCESS lần đầu -> tạo Booking + Invoice
 */
exports.updatePaymentStatus = async (req, res) => {
  try {
    const userId = req.user.id;
    const { transactionId, status } = req.body;

    if (!transactionId || !status) {
      return res
        .status(400)
        .json({ ok: false, message: "Thiếu transactionId hoặc status" });
    }

    const tx = await PaymentTransaction.findOne({
      _id: transactionId,
      userId,
    });

    if (!tx) {
      return res
        .status(404)
        .json({ ok: false, message: "Không tìm thấy giao dịch" });
    }

    // Nếu đã SUCCESS trước đó thì bỏ qua để tránh tạo trùng Booking
    const firstSuccess = status === "SUCCESS" && tx.status !== "SUCCESS";

    tx.status = status;
    await tx.save();

    if (firstSuccess && tx.holdId) {
      try {
        const bookingResult = await createBookingFromHold(tx.holdId);

        if (bookingResult) {
          tx.bookingCreated = true;
          tx.bookingIds = (bookingResult.bookings || []).map((b) => b._id);
          tx.invoiceId = bookingResult.invoice?._id || null;
          await tx.save();
        }
      } catch (err) {
        console.error("createBookingFromHold error:", err);
        // lỗi tạo booking không làm fail API updateStatus
      }
    }

    return res.json({
      ok: true,
      message: "Cập nhật trạng thái giao dịch thành công",
    });
  } catch (err) {
    console.error("updatePaymentStatus error:", err);
    res
      .status(500)
      .json({ ok: false, message: "Lỗi server khi cập nhật giao dịch" });
  }
};

/**
 * 🔍 Lịch sử giao dịch của user
 * GET /api/payment-transactions/me
 */
exports.getMyTransactions = async (req, res) => {
  try {
    const userId = req.user.id;

    const tx = await PaymentTransaction.find({ userId }).sort({
      createdAt: -1,
    });

    // FE đang expect trả array thẳng
    return res.json(tx);
  } catch (err) {
    console.error("Lỗi lấy giao dịch:", err);
    res
      .status(500)
      .json({ message: "Lỗi server khi lấy giao dịch" });
  }
};
