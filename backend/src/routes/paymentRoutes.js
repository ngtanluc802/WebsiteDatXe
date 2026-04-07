// backend/routes/paymentRoutes.js
const express = require("express");
const router = express.Router();

const auth = require("../middleware/auth.js");
const BookingHold = require("../models/BookingHold");
const PaymentTransaction = require("../models/PaymentTransaction");
const Trip = require("../models/Trip");
const Booking = require("../models/Booking");
const { broadcastSeats } = require("../controllers/tripController");

// ----------------------
// U5.1 KHỞI TẠO THANH TOÁN
// ----------------------
router.post("/init", auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { holdId, method } = req.body;

    const hold = await BookingHold.findById(holdId);
    if (!hold) return res.status(404).json({ error: "Hold không tồn tại" });

    if (hold.status !== "HOLD")
      return res.status(400).json({ error: "Hold không hợp lệ" });

    const pay = await PaymentTransaction.create({
      userId,
      holdId,
      amount: hold.total,
      method,
      status: "PENDING",
    });

    return res.json({
      ok: true,
      transactionId: pay._id,
      qrUrl: "https://img.vietqr.io/image/970415-123456789-qr_only.png",
    });
  } catch (err) {
    console.error("PAYMENT INIT ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
});

// ----------------------
// U5.2 XÁC NHẬN THANH TOÁN
// ----------------------
router.post("/status", async (req, res) => {
  try {
    const { transactionId, status } = req.body;

    const pay = await PaymentTransaction.findById(transactionId);
    if (!pay)
      return res.status(404).json({ error: "Transaction không tồn tại" });

    // cập nhật trạng thái transaction
    pay.status = status;
    await pay.save();

    if (status === "SUCCESS") {
      // 1) lấy hold tương ứng
      const hold = await BookingHold.findById(pay.holdId);
      if (!hold) {
        return res.status(404).json({ error: "Hold không tồn tại" });
      }

      // 2) cập nhật trạng thái hold
      hold.status = "COMPLETED"; // hoặc "PAID" tuỳ mày quy ước
      await hold.save();

      // 3) update ghế trong Trip: BOOKED + bỏ HELD
      const trip = await Trip.findById(hold.tripId);
      if (trip) {
        trip.seats = trip.seats.map((s) =>
          hold.seats.includes(String(s.number))
            ? { ...s.toObject?.() ?? s, isBooked: true, isHeld: false }
            : s
        );
        await trip.save();
      }

      // 4) TẠO BOOKING THẬT CHO TỪNG GHẾ
      const seatCodes = hold.seats.map((s) => String(s).padStart(2, "0"));

      const bookings = [];
      for (const code of seatCodes) {
        const booking = await Booking.create({
          tripId: hold.tripId,
          userId: hold.userId,                // 🔥 rất quan trọng
          name: hold.customer.fullName,
          phone: hold.customer.phone,
          seatNumber: code,
        });
        bookings.push(booking);
      }

      // 5) bắn realtime để update seatmap cho FE
      await broadcastSeats(hold.tripId);
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error("PAYMENT STATUS ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
});

module.exports = router;
