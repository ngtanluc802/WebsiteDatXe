// backend/routes/bookingRoutes.js
const express = require("express");
const router = express.Router();

const BookingHold = require("../models/BookingHold");
const Trip = require("../models/Trip");
const auth = require("../middleware/auth.js");
const bookingController = require("../controllers/bookingController");

// ==== TẠO ĐƠN GIỮ CHỖ (HOLD BOOKING) ====
router.post("/hold", auth, async (req, res) => {
  try {
    const { tripId, seats, customer, total } = req.body;

    if (!tripId || !seats?.length) {
      return res.status(400).json({ error: "Thiếu thông tin ghế hoặc tripId" });
    }

    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Thiếu token hoặc userId" });
    }

    const holdSeats = seats.map((x) => String(x).replace(/^0+/, ""));

    const trip = await Trip.findById(tripId);
    if (!trip) return res.status(404).json({ error: "Trip không tồn tại" });

    const alreadyTaken = trip.seats.filter(
      (s) =>
        holdSeats.includes(String(s.number)) &&
        (s.isBooked || s.isHeld)
    );

    if (alreadyTaken.length > 0) {
      return res.status(409).json({
        error: "Một số ghế đã bị giữ hoặc bán",
        seats: alreadyTaken.map((s) => s.number),
      });
    }

    trip.seats = trip.seats.map((s) =>
      holdSeats.includes(String(s.number))
        ? { ...s, isHeld: true, holdExpires: Date.now() + 3 * 60 * 1000 }
        : s
    );

    await trip.save();

    const hold = await BookingHold.create({
      userId,
      tripId,
      seats: holdSeats,
      customer,
      total,
      expiredAt: Date.now() + 3 * 60 * 1000,
      status: "HOLD",
    });

    return res.json({
      ok: true,
      holdId: hold._id,
      expiresIn: 180,
    });
  } catch (error) {
    console.error("HOLD BOOKING ERROR:", error);
    res.status(500).json({ error: "Server error" });
  }
});

// ==== TẠO BOOKING + HÓA ĐƠN ====
router.post("/", auth, bookingController.createBooking);

// ==== LỊCH SỬ MUA VÉ ====
router.get("/me", auth, bookingController.getMyBookings);

// ==== TRA CỨU VÉ ====
router.get("/lookup", auth, bookingController.lookupMyBooking);

module.exports = router;
