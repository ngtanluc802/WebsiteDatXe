// backend/src/jobs/holdCleaner.js
const Trip = require("../models/Trip");
const BookingHold = require("../models/BookingHold");

async function cleanExpiredHolds() {
  try {
    const now = Date.now();

    const expiredHolds = await BookingHold.find({
      status: "HOLD",
      expiredAt: { $lte: now },
    });

    if (expiredHolds.length === 0) return;

    console.log(`🔄 Giải phóng ${expiredHolds.length} đơn HOLD hết hạn`);

    for (const hold of expiredHolds) {
      const trip = await Trip.findById(hold.tripId);
      if (!trip) continue;

      // Ép type để chắc chắn match
      const holdSeats = hold.seats.map(String);

      trip.seats = trip.seats.map((s) =>
        holdSeats.includes(String(s.number))
          ? { ...s, isHeld: false, holdExpires: null }
          : s
      );

      await trip.save();

      hold.status = "EXPIRED";
      await hold.save();
    }

    console.log("✔ Đã giải phóng xong ghế hết hạn");
  } catch (err) {
    console.error("cleanExpiredHolds ERROR:", err);
  }
}

module.exports = { cleanExpiredHolds };
